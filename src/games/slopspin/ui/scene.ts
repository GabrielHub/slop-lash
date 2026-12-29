import {
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
  type Vector4,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { arenaModel } from "@/games/core/arcade-stage";
import { OPEN_RIM_MS, ULT_DELAY_MS } from "../constants";
import { COLORS, EXTENT } from "./draw";
import { Effects } from "./scene-effects";
import { floodlights } from "./scene-lighting";
import { arenaLook } from "./scene-look";

import type { Battle, Vector } from "../battle";

export interface Arena {
  draw(
    state: Battle,
    elapsed: number,
    staging: (boolean | null)[] | null,
    seat: number,
    aim: Vector | null,
    reduced: boolean,
  ): void;
  dispose(): void;
}

// The numbered enamel cap is a bearing. The blade assembly turns around
// it, while the number stays aligned with the board for each phone.
function numberCap(seat: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const enamel = ctx.createLinearGradient(10, 0, 95, 128);
  enamel.addColorStop(0, "#ffffff");
  enamel.addColorStop(0.21, COLORS[seat]);
  enamel.addColorStop(1, COLORS[seat]);
  ctx.fillStyle = enamel;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "#14235077";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(64, 64, 63, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#ffffffb3";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 59, 3.1, 5.24);
  ctx.stroke();
  ctx.fillStyle = "#08132b";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "italic 1000 112px system-ui";
  ctx.shadowColor = "#ffffffa3";
  ctx.shadowOffsetY = 3;
  ctx.fillText(String(seat + 1), 61, 61);
  const map = new CanvasTexture(canvas);
  map.anisotropy = 4;
  map.colorSpace = SRGBColorSpace;
  const cap = new Mesh(new CircleGeometry(44, 32), new MeshBasicMaterial({ map }));
  cap.rotation.x = -Math.PI / 2;
  cap.position.y = 146;
  return cap;
}

function ease(t: number) {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
}

function charge(now: number, at: number) {
  return at ? ease((now - at) / 310) * ease((at + ULT_DELAY_MS + 320 - now) / 340) : 0;
}

// A single virtual dolly. Overlapping ultimates share the frame: widen the
// lens for their spread instead of cutting between two different subjects.
function direct(
  camera: PerspectiveCamera,
  state: Battle,
  now: number,
  contacts: Vector4[],
  follow: { x: number; z: number; zoom: number; at: number },
  staging: boolean,
) {
  let focus = 0,
    total = 0,
    x = 0,
    z = 0,
    advance = 0;
  for (let i = 0; i < state.tops.length; i++) {
    const top = state.tops[i];
    const weight = contacts[i].w;
    x += top.x * weight;
    z += top.y * weight;
    focus = Math.max(focus, weight);
    advance += weight * ease((now - top.ultAt) / ULT_DELAY_MS);
    total += weight;
  }
  let spread = 0;
  if (total) {
    x /= total;
    z /= total;
    advance /= total;
    for (const p of contacts) {
      const d = Math.hypot(p.x - x, p.y - z);
      spread = Math.max(spread, d * p.w);
    }
  }
  // Keep the action in frame even at the near lip. Ease toward the pack
  // rather than matching the instantaneous velocity of any one fighter.
  let cx = 0,
    cz = 0,
    active = 0,
    reach = 0,
    kick = 0;
  for (const top of state.tops) {
    if (!top.spin || staging) continue;
    active++;
    cx += top.x;
    cz += top.y;
    reach = Math.max(reach, Math.hypot(top.x, top.y));
    const air = (now - top.struckAt) / 180;
    if (air >= 0 && air < 1) kick = Math.max(kick, Math.sin(Math.PI * air));
  }
  const followRate = 1 - Math.exp(-Math.min(80, Math.max(0, now - follow.at)) / 220);
  follow.at = now;
  follow.x += ((active ? cx / active : 0) - follow.x) * followRate;
  follow.z += ((active ? cz / active : 0) - follow.z) * followRate;
  follow.zoom += ((active ? ease((910 - reach) / 590) : 0) - follow.zoom) * followRate;
  const fit = Math.max(1, 1.69 / camera.aspect);
  const wide = (3360 - follow.zoom * 495 - kick * 76) * fit;
  // Keep charging rivals and nearby defenders visible between the corner
  // pads. They can still act while an ultimate is winding up.
  // Rise above a cluster of casters so the near rotors don't hide the far ones.
  const overlap = Math.min(1, total - focus);
  const tight = Math.min(wide, (1670 - advance * 305 + spread * 3.2 + overlap * 260) * fit);
  const distance = wide + (tight - wide) * focus;
  const elevation =
    0.59 + 0.052 * Math.cos(now * 0.00068) - focus * 0.12 + overlap * 0.23 + kick * 0.012;
  const yaw = 0.105 * Math.sin(now * 0.00058) * (1 - focus) + (advance - 0.5) * 0.81 * focus;
  const boom = distance * Math.cos(elevation);
  const px = x * focus + follow.x * 0.33 * (1 - focus);
  const py = 123 * focus;
  const pz = z * focus + (155 + follow.z * 0.31) * (1 - focus);
  camera.position.set(
    px + boom * Math.sin(yaw),
    py + distance * Math.sin(elevation),
    pz + boom * Math.cos(yaw),
  );
  camera.lookAt(px, py, pz);
  return focus;
}

export function createArena(canvas: HTMLCanvasElement, phone: boolean, victor?: number): Arena {
  // The host replaces this canvas with its flat renderer on unsupported devices.
  const context = canvas.getContext("webgl2", { antialias: true, alpha: phone });
  if (!context) throw new Error("WebGL2 unavailable");
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.setClearColor("#0a1031", phone ? 0 : 1);
  const scene = new Scene();
  const follow = { x: 0, z: 0, zoom: 0, at: 0 };
  const camera = phone
    ? new OrthographicCamera(-EXTENT, EXTENT, EXTENT, -EXTENT, 10, 9500)
    : new PerspectiveCamera(30, 1, 10, 13000);
  if (phone) {
    camera.position.set(0, 3800, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
  }
  const resize = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, (phone ? 850 : 1820) / Math.max(w, h)),
    );
    renderer.setSize(w, h, false);
    if (camera instanceof PerspectiveCamera) {
      camera.aspect = w / h;
      if (victor !== undefined) camera.setViewOffset(w, h, 0.245 * w, 0, w, h);
      camera.updateProjectionMatrix();
    }
  };
  const observer = new ResizeObserver(resize);
  resize();
  observer.observe(canvas);

  // Keep play available immediately, even on a slow or failed asset fetch.
  const look = arenaLook(phone, victor !== undefined);
  const assembly = new Group();
  scene.add(assembly);
  if (!phone) scene.add(floodlights(look.uniforms));
  const temporary = new Mesh(new CircleGeometry(1140, 72).rotateX(-Math.PI / 2), look.basin);
  const effects = new Effects();
  scene.add(temporary, look.matte, effects.mesh);
  const rigs = COLORS.map((color, i) => {
    const rig = new Group();
    const hub = numberCap(i);
    const bearing = new CylinderGeometry(119, 39, 112, 16).translate(0, 78, 0);
    const rotor: Mesh = new Mesh(bearing, new MeshBasicMaterial({ color }));
    rotor.layers.enable(1);
    rig.add(rotor, hub);
    assembly.add(rig);
    return { rig, rotor, hub };
  });
  function flipRotors() {
    assembly.scale.y *= -1;
    for (const { rig } of rigs) {
      const p = rig.position;
      p.y += assembly.scale.y * (p.x * p.x + p.z * p.z) * 0.00016;
    }
  }

  let disposed = false;
  new GLTFLoader().load(
    arenaModel,
    (gltf) => {
      gltf.scene.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        part.material.dispose();
        if (disposed) {
          part.geometry.dispose();
          return;
        }
        if (part.name.startsWith("Rotor")) {
          const { rotor } = rigs[Number(part.name.slice(5))];
          rotor.geometry.dispose();
          if (!Array.isArray(rotor.material)) rotor.material.dispose();
          rotor.geometry = part.geometry;
          rotor.material = look.metal;
        } else {
          part.material =
            part.name === "Basin"
              ? look.basin
              : part.name === "Rim"
                ? look.rim
                : part.name === "LED"
                  ? look.led
                  : look.metal;
        }
      });
      if (disposed) return;
      temporary.removeFromParent();
      temporary.geometry.dispose();
      // Only the stationary meshes are attached here.
      scene.add(...gltf.scene.children.filter((node) => !node.name.startsWith("Rotor")));
    },
    undefined,
    () => console.warn("SlopSpin arena unavailable, using simple geometry"),
  );

  return {
    draw(state, elapsed, staging, seat, aim, reduced) {
      const t = reduced ? 0 : elapsed;
      look.matte.visible = !phone;
      look.uniforms.time.value = t;
      look.rim.color.set(state.at >= OPEN_RIM_MS ? "#ff4157" : "#52eaff");
      look.uniforms.rim.value.copy(look.rim.color);
      const strike =
        !staging &&
        !reduced &&
        state.impacts.findLast(
          (hit) =>
            elapsed - hit.at < 180 &&
            (hit.kind === "hit" || hit.kind === "counter" || hit.kind === "out"),
        );
      const lamp = look.uniforms.strike.value;
      if (strike) lamp.set(strike.x, strike.y, (1 - (elapsed - strike.at) / 180) ** 2, 0);
      else lamp.z = 0;
      rigs.forEach(({ rig, rotor, hub }, i) => {
        const top = state.tops[i];
        const out =
          top && !staging && !top.spin && !reduced
            ? state.impacts.findLast(
                (hit) => hit.seat === i && hit.kind === "out" && elapsed - hit.at < 620,
              )
            : undefined;
        rig.visible = !!top && (staging ? staging[i] !== null : top.spin > 0 || !!out);
        const contact = look.contacts[i];
        if (!top || !rig.visible) {
          contact.set(0, 0, 0, 0);
          return;
        }
        // Interrupted ultimates let go as the defeated top tumbles out.
        const hot = charge(t, top.ultAt) * (out ? ease(1 - (elapsed - out.at) / 200) : 1);
        const tumble = out ? (elapsed - out.at) / 620 : 0;
        // A struck top lifts off the bowl, rocks on its spindle and lands
        // with a smaller rebound. Never offset the phone's tap surface.
        const age = (elapsed - top.struckAt - 32) / 260;
        const recoil =
          phone || reduced || out || age < 0 || age >= 1.5
            ? 0
            : age < 1
              ? 4 * age * (1 - age)
              : 2.8 * (age - 1) * (1.5 - age);
        // Compress the spring during the last part of the wind-up, then
        // pop the collar at release without changing the authoritative XY.
        const release = elapsed - top.ultAt - ULT_DELAY_MS;
        const spring =
          reduced || phone || !top.ultAt || out
            ? 0
            : release < 0
              ? -ease(1 + release / 270)
              : release < 300
                ? Math.sin((Math.PI * release) / 300)
                : 0;
        const h = (top.x ** 2 + top.y ** 2) * 0.00008 + recoil * 108 + Math.max(0, spring) * 66;
        contact.set(top.x, top.y, 1 - tumble - recoil * 0.33, hot);
        rig.position.set(
          top.x + tumble * top.vx * 5,
          h + 1 + Math.sin(tumble * Math.PI) * 347,
          top.y + tumble * top.vy * 5,
        );
        rig.scale.setScalar(1 - ease((tumble - 0.45) / 0.55));
        rig.scale.y *= 1 + spring * 0.16;
        // Briefly arrest the struck rotor only. The clock, aim, HUD and
        // world positions continue, then the spin winds back up.
        const impactAge = Math.max(0, t - top.struckAt);
        const pause =
          reduced || phone ? 0 : Math.min(51, impactAge) * (1 - ease((impactAge - 51) / 190));
        const angle =
          i * 0.8 + (t - pause) * (staging ? (staging[i] ? 0.007 : 0.001) : 0.0105 + i * 0.0009);
        rotor.rotation.y = angle;
        hub.rotation.z = Math.sin(angle * 0.19) * 0.02;
        const lean = reduced
          ? 0
          : Math.cos(angle * 0.39) * (staging ? 0.08 : 0.065 + (100 - top.spin) * 0.0017);
        rig.rotation.z = lean + top.x * 0.00013 - recoil * Math.sin(angle) * 0.32;
        rig.rotation.x = -0.00013 * top.y + 8.2 * tumble + recoil * Math.cos(angle) * 0.35;
      });
      if (victor !== undefined) {
        const turn = 0.48 * Math.sin(t * 0.00087);
        camera.position.set(555 * Math.sin(turn), 466, 555 * Math.cos(turn));
        camera.lookAt(0, 79, 0);
        look.contacts[victor].w = 0.8;
      } else if (camera instanceof PerspectiveCamera) {
        look.uniforms.closeup.value = direct(camera, state, t, look.contacts, follow, !!staging);
      }
      // The lights and ribbons add together. Share their brightness during
      // overlapping casts, after the camera has read the original weights.
      const light = look.contacts.reduce((sum, contact) => sum + contact.w, 0);
      const gain = 1 / Math.sqrt(Math.max(1, light));
      for (const contact of look.contacts) contact.w *= gain;
      effects.mesh.material.opacity = gain;
      effects.draw(state, elapsed, staging, seat, aim, reduced);
      if (look.mirror) {
        // The slope is shallow, so use a local horizontal mirror under
        // each tip. Render just the rotors into a small TV-only target.
        flipRotors();
        camera.layers.set(1);
        renderer.setRenderTarget(look.mirror);
        renderer.setClearColor(0, 0);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.setClearColor("#0a1031", 1);
        camera.layers.set(0);
        flipRotors();
        renderer.getDrawingBufferSize(look.uniforms.size.value);
      }
      renderer.render(scene, camera);
    },
    dispose() {
      disposed = true;
      observer.disconnect();
      scene.traverse((node) => {
        if (node instanceof Mesh) {
          node.geometry.dispose();
          node.material.dispose();
        }
      });
      for (const { hub } of rigs) hub.material.map?.dispose();
      look.track.dispose();
      look.studio.dispose();
      look.mirror?.dispose();
      renderer.resetState();
      renderer.dispose();
    },
  };
}
