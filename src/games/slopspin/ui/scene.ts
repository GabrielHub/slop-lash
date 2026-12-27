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
import { assetUrl } from "@/lib/asset-url";
import { OPEN_RIM_MS, ULT_DELAY_MS } from "../constants";
import { COLORS, EXTENT } from "./draw";
import { Effects } from "./scene-effects";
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
  ctx.fillStyle = COLORS[seat];
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#08132b";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "italic 1000 112px system-ui";
  ctx.fillText(String(seat + 1), 61, 61);
  const map = new CanvasTexture(canvas);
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
function direct(camera: PerspectiveCamera, state: Battle, now: number, contacts: Vector4[]) {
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
  const fit = Math.max(1, 1.56 / camera.aspect);
  const wide = 4340 * fit;
  const tight = Math.min(wide, (1370 - advance * 380 + spread * 3.2) * fit);
  const distance = wide + (tight - wide) * focus;
  const elevation = 0.94 - focus * (0.2 + advance * 0.24);
  const yaw = (advance - 0.5) * 0.81 * focus;
  const boom = distance * Math.cos(elevation);
  const px = x * focus,
    py = 79 * focus,
    pz = z * focus + 12 * (1 - focus);
  camera.position.set(
    px + boom * Math.sin(yaw),
    py + distance * Math.sin(elevation),
    pz + boom * Math.cos(yaw),
  );
  camera.lookAt(px, py, pz);
  return focus;
}

export function createArena(canvas: HTMLCanvasElement, phone: boolean): Arena {
  // The host replaces this canvas with its flat renderer on unsupported devices.
  const context = canvas.getContext("webgl2", { antialias: true, alpha: phone });
  if (!context) throw new Error("WebGL2 unavailable");
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.setClearColor("#0a1031", phone ? 0 : 1);
  const scene = new Scene();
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
      camera.updateProjectionMatrix();
    }
  };
  const observer = new ResizeObserver(resize);
  resize();
  observer.observe(canvas);

  // Keep play available immediately, even on a slow or failed asset fetch.
  const look = arenaLook(phone);
  const temporary = new Mesh(new CircleGeometry(1140, 72).rotateX(-Math.PI / 2), look.basin);
  const effects = new Effects();
  scene.add(temporary, look.matte, effects.mesh);
  const rigs = COLORS.map((color, i) => {
    const rig = new Group();
    const hub = numberCap(i);
    const bearing = new CylinderGeometry(119, 39, 112, 16).translate(0, 78, 0);
    const rotor: Mesh = new Mesh(bearing, new MeshBasicMaterial({ color }));
    rig.add(rotor, hub);
    scene.add(rig);
    return { rig, rotor, hub };
  });

  let disposed = false;
  new GLTFLoader().load(
    assetUrl("/models/slopspin/arena.glb"),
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
        const h = (top.x ** 2 + top.y ** 2) * 0.00008;
        contact.set(top.x, top.y, 1 - tumble, hot);
        rig.position.set(
          top.x + tumble * top.vx * 5,
          h + 1 + Math.sin(tumble * Math.PI) * 347,
          top.y + tumble * top.vy * 5,
        );
        rig.scale.setScalar(1 - ease((tumble - 0.45) / 0.55));
        const angle = i * 0.8 + t * (staging ? (staging[i] ? 0.007 : 0.001) : 0.0105 + i * 0.0009);
        rotor.rotation.y = angle;
        hub.rotation.z = Math.sin(angle * 0.19) * 0.02;
        const lean = reduced
          ? 0
          : Math.cos(angle * 0.39) * (staging ? 0.08 : 0.065 + (100 - top.spin) * 0.0017);
        rig.rotation.z = lean + top.x * 0.00013;
        rig.rotation.x = -0.00013 * top.y + 8.2 * tumble;
      });
      look.uniforms.closeup.value =
        camera instanceof PerspectiveCamera ? direct(camera, state, t, look.contacts) : 0;
      effects.draw(state, elapsed, staging, seat, aim, reduced);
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
      renderer.resetState();
      renderer.dispose();
    },
  };
}
