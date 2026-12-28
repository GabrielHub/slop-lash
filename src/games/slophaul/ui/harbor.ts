import {
  MeshPhysicalMaterial,
  InstancedMesh,
  PointLight,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  Fog,
  PCFShadowMap,
  PlaneGeometry,
  RingGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
  type Object3D,
  type Material,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { tide } from "./tide";
import { beacon, contactShadow, lamps, planks, wake } from "./finish";
import { harborModel } from "@/games/core/arcade-stage";
import { CENTER_RATIO, CLEARANCE, HOIST, course, type Point, type Rig } from "../rig";

import { SETTLE_MS } from "../constants";
const xOf = (x: number) => (x - 500) / 100;
const zOf = (y: number) => (y - 280) / 80;
const tau = 2 * Math.PI;

function clearMeshes(scene: Object3D) {
  const materials = new Set<Material>();
  scene.traverse((obj) => {
    if (obj instanceof Mesh) {
      if (obj instanceof InstancedMesh) obj.dispose();
      obj.geometry.dispose();
      for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material])
        materials.add(mat);
    }
  });
  materials.forEach((mat) => mat.dispose());
}

function winchLine(anchor: Point, color: string, mine: boolean) {
  const line = new Group();
  const start = new Vector3(xOf(anchor.x), 1.36, zOf(anchor.y));
  const end = new Vector3(),
    axis = new Vector3(0, 1, 0);
  const across = new Vector3(),
    tangent = new Vector3(),
    normal = new Vector3();
  // Bend one reusable cylinder around the sagging centerline. Each cross
  // section is perpendicular to the local tangent, including the ferrule.
  const mesh = new CylinderGeometry(1, 1, 1, 8, 16, true);
  const { position, normal: normals } = mesh.attributes;
  const paint = new MeshStandardMaterial({ color, roughness: 0.44 });
  const twist = { value: 0 },
    length = { value: 0 };
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.twist = twist;
    shader.uniforms.span = length;
    shader.vertexShader =
      "varying vec2 rope;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n rope=uv;");
    shader.fragmentShader =
      "varying vec2 rope;uniform float twist; uniform float span;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float stripe=fract(rope.y*span*2.45+rope.x+twist);
        diffuseColor.rgb*=mix(.54,1.,smoothstep(.03,.20,stripe));
        diffuseColor.rgb+=vec3(.117)*(1.-smoothstep(.02,.13,abs(stripe-.26)));`,
      );
  };
  const cable = new Mesh(mesh, paint);
  cable.frustumCulled = false;
  cable.castShadow = true;
  const marker = new Mesh(
    new CylinderGeometry(0.082, 0.099, 0.21, 8),
    new MeshStandardMaterial({ color: 0x1a3045 }),
  );
  line.add(cable, marker);
  const previous = new Vector3();
  let lastPaint = 0;
  let slack = 0.55,
    last = 0;
  return {
    line,
    update(cargo: Vector3, power: number, t: number) {
      const dt = Math.max(0, t - last);
      last = t;
      slack += ((power ? 0.053 : 0.66) - slack) * (t ? Math.min(1, dt * 12) : 1);
      end.copy(cargo);
      end.y += 0.127;
      across.subVectors(end, start).cross(axis).normalize();
      length.value = start.distanceTo(end);
      twist.value = (twist.value - power * dt * 2.7) % 1;
      const sag = slack * Math.min(1, length.value / 4, (start.y + end.y) * 0.34);
      const radius = mine || power ? 0.065 : 0.049;
      const phase = Math.min(0.36, 0.88 / length.value);
      if (!power && Math.abs(slack - 0.66) < 0.004 && cargo.equals(previous) && lastPaint === power)
        return;
      previous.copy(cargo);
      lastPaint = power;
      for (let j = 0; j <= 16; j++) {
        const s = j / 16;
        const dip = 4 * s * (1 - s);
        tangent.subVectors(end, start);
        tangent.y -= 4 * (1 - 2 * s) * sag;
        tangent.normalize();
        normal.crossVectors(tangent, across);
        for (let i = 0; i <= 8; i++) {
          const u = Math.sin((i * tau) / 8),
            v = Math.cos((i * tau) / 8);
          const x = u * across.x + v * normal.x,
            y = v * normal.y,
            z = u * across.z + v * normal.z;
          const k = j * 9 + i;
          position.setXYZ(
            k,
            start.x + (end.x - start.x) * s + x * radius,
            start.y + (end.y - start.y) * s - sag * dip + y * radius,
            start.z + (end.z - start.z) * s + z * radius,
          );
          normals.setXYZ(k, x, y, z);
        }
        if (j === Math.round(phase * 16)) marker.quaternion.setFromUnitVectors(axis, tangent);
      }
      position.needsUpdate = normals.needsUpdate = true;
      marker.position.lerpVectors(start, end, phase);
      marker.position.y -= 4 * phase * (1 - phase) * sag;
      paint.emissive.set(color).multiplyScalar(power ? 0.32 : 0);
    },
  };
}

export async function harbor(
  canvas: HTMLCanvasElement,
  round: number,
  anchors: Point[],
  colors: string[],
  seat: number | undefined,
  signal: AbortSignal,
) {
  const compact = seat !== undefined;
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) return;
  const { scene: assets } = await new GLTFLoader().loadAsync(harborModel);
  if (signal.aborted) {
    clearMeshes(assets);
    return;
  }
  const renderer = new WebGLRenderer({ canvas, context: gl, antialias: true });
  renderer.shadowMap.enabled = !compact;
  const scene = new Scene();
  const evening = round === 2,
    night = round === 3;
  const width = compact ? 11.72 : 13.6;
  const height = compact ? 6.84 : 7.65;
  renderer.shadowMap.type = PCFShadowMap;
  const camera = compact
    ? new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 55)
    : new PerspectiveCamera(28.2, width / height, 0.1, 55);
  if (compact) camera.position.set(0, 16, 12);
  else {
    camera.position.set(0, 10.6, 13.4);
    scene.fog = new Fog(night ? 0x313763 : evening ? 0xffac97 : 0xb9e9f7, 18, night ? 24 : 29);
  }
  if (compact) camera.zoom = 0.89;
  camera.lookAt(0, compact ? 0.78 : 0.22, 0);
  camera.updateProjectionMatrix();
  const light = new DirectionalLight(
    night ? 0xa0b5ff : evening ? 0xffbe83 : 0xffedcc,
    night ? 1.52 : 2.14,
  );
  light.position.set(evening ? 5 : -4, evening ? 6 : 8, -3);
  light.castShadow = !compact;
  Object.assign(light.shadow.camera, {
    left: -7,
    right: 7,
    top: 6,
    bottom: -6,
    near: 0.1,
    far: 27,
  });
  light.shadow.mapSize.set(1536, 1536);
  light.shadow.normalBias = 0.015;
  light.shadow.bias = -0.00025;
  const fill = new DirectionalLight(night ? 0xdcd1ff : 0xfff3dc, night ? 1.42 : 1.17);
  fill.position.set(3, 3, 6);
  scene.add(
    fill,
    light,
    new HemisphereLight(
      night ? 0x9fcdff : 0xcdefff,
      evening ? 0xf59e73 : night ? 0xe49bff : 0xffbb8c,
      1.38,
    ),
  );
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.64 });
  const hardware = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.31,
  });
  const finish = compact
    ? material
    : new MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.38,
        clearcoat: 0.53,
        clearcoatRoughness: 0.22,
      });
  function shade(x: number, z: number, size: number, alpha: number) {
    const contact = contactShadow(size, alpha);
    contact.position.set(x, 0.015, z);
    scene.add(contact);
    return contact;
  }
  function model(name: string, x = 0, y = 0, z = 0) {
    const node = assets.getObjectByName("Prop_" + name) as Mesh;
    const mesh = new Mesh(node.geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  }
  const dock = model("Dock");
  if (!compact) dock.material = planks(night);
  else dock.material = material.clone();
  if (night) dock.material.color.set(0x807eb5);
  else if (evening) dock.material.color.set(0xf5cbb6);
  const tug = model("Launch", 6, -0.39, 0.45);
  tug.rotation.y = -0.28;
  const freight = model("Freight", -6.14, -0.27, 0.65);
  const buoys = [
    model("Float", 6.3, -0.37, -2.28),
    model("Float", -5.88, -0.37, -3.15),
    model("Float", 5.96, -0.37, 2.88),
  ];
  const props = [tug, freight, ...buoys];
  if (!compact) {
    model("Fenders").material = hardware;
    const quay = model("Quay", 0, -0.42, -7.46);
    quay.castShadow = false;
    props.push(quay);
  }
  const water = tide(compact, round, props);
  scene.add(water.sea);
  const { target, radius, bumpers } = course(round);
  const hazards = bumpers.map((b) => {
    const x = xOf(b.x),
      z = zOf(b.y);
    const pad = model("Bumper", x, 0, z);
    pad.material = finish;
    pad.scale.set(b.r / 100, 1, b.r / 80);
    if (!compact) shade(x, z, b.r * 0.033, 0.6).scale.y = 1.2;
    return pad;
  });
  const goal = new Group();
  goal.position.set(xOf(target.x), 0.041, zOf(target.y));
  goal.scale.set(radius / 100, 1, radius / 80);
  scene.add(goal);
  const flare = compact ? null : beacon();
  if (flare) goal.add(flare);
  const pad = model("Pad", goal.position.x, 0, goal.position.z);
  pad.material = hardware;
  pad.scale.copy(goal.scale);
  function disc(inner: number, outer: number, height: number, color: string) {
    const mark = new Mesh(new RingGeometry(inner, outer, 64), new MeshBasicMaterial({ color }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.y = height;
    goal.add(mark);
    return mark;
  }
  disc(0.0, 1.04, 0, "#055547");
  const landing = disc(0.0, 0.83, 0.002, "#0d9976");
  disc(0.86, 0.965, 0.003, "#84ff84");
  const sonar = disc(0.98, 1.02, 0.005, "#e1ff70");
  const progress = disc(1.02, 1.175, 0.008, "#fff9bd");
  const recovery = disc(CENTER_RATIO - 0.09, CENTER_RATIO, 0.009, "#ffda42");
  const groundMark = disc(0.41, 0.47, 0.011, "#182b3a");
  scene.add(groundMark);
  for (const [x, z, angle, w] of [
    [-0.19, 0.096, Math.PI / 4, 0.48],
    [0.135, -0.037, -Math.PI / 4, 0.851],
  ]) {
    const check = new Mesh(new PlaneGeometry(w, 0.16), new MeshBasicMaterial({ color: 0xf2ffdb }));
    check.rotation.x = -Math.PI / 2;
    check.rotation.z = -angle;
    check.position.set(x, 0.006, z);
    goal.add(check);
  }
  const lines = anchors.map((a, i) => {
    const x = xOf(a.x),
      z = zOf(a.y);
    model("Tower", x, 0, z).material = hardware;
    model("Winch", x, 1.035, z).material = hardware;
    if (!compact) shade(x, z, 1.64, 0.6);
    const hub = new Mesh(
      new CylinderGeometry(0.322, 0.322, 0.045, 24),
      new MeshStandardMaterial({ color: colors[i] }),
    );
    hub.position.set(x, 1.515, z);
    scene.add(hub);
    const cable = winchLine(a, colors[i], seat === i);
    scene.add(cable.line);
    return { cable, hub };
  });
  const lampsAtDock =
    compact || round === 1
      ? null
      : lamps(
          lines.map((line) => line.hub),
          colors,
          night,
        );
  if (lampsAtDock) scene.add(lampsAtDock.lights);
  const carrier = model("Carrier");
  carrier.material = hardware;
  const cargo = model(["Duck", "Cake", "Ufo"][round - 1]);
  const accessory = model(["Helmet", "Tiers", "Pilot"][round - 1]);
  cargo.material = accessory.material = finish;
  const pivot = new Group();
  const hinge = new Group();
  const join = round === 1 ? 0.71 : evening ? 0.29 : 0.395;
  accessory.position.y = -join;
  hinge.position.y = join;
  hinge.add(accessory);
  pivot.add(cargo, hinge);
  carrier.add(pivot);
  pivot.position.y = 0.2;
  pivot.scale.setScalar(1.13);
  const shadow = shade(0, 0, 1.35, 0.51);
  const burst = compact ? null : wake();
  if (burst) scene.add(burst.group);
  const lantern = compact ? null : new PointLight(night ? 0x40fff1 : 0xffbc4e, 1.1, 3.6);
  if (lantern) scene.add(lantern);
  let last = -1,
    lean = 0,
    rock = 0,
    fall = 0,
    thump = -1;
  const resize = new ResizeObserver(() => {
    const w = Math.min(
      compact ? 845 : 2048,
      Math.round(canvas.clientWidth * window.devicePixelRatio),
    );
    if (w > 0) renderer.setSize(w, (w * height) / width, false);
  });
  resize.observe(canvas);
  signal.addEventListener(
    "abort",
    () => {
      resize.disconnect();
      water.dispose();
      clearMeshes(scene);
      clearMeshes(assets);
      light.shadow.dispose();
      renderer.dispose();
    },
    { once: true },
  );
  const projected = new Vector3();
  let labels: SVGElement[] = [];
  return (rig: Rig, t: number) => {
    const dt = last < 0 ? 0 : Math.min(0.08, Math.max(0, t - last));
    last = t;
    tug.position.z = 0.27 + Math.sin(t * 0.67) * 0.71;
    tug.position.x = 6.03 - 0.22 * tug.position.z;
    tug.position.y = -0.39 + 0.036 * Math.sin(t * 2.3);
    tug.rotation.z = Math.sin(t * 1.3) * 0.073;
    for (const [i, float] of buoys.entries()) {
      float.position.y = -0.408 + 0.02 * Math.sin(t * 3 + i);
      float.rotation.x = 0.18 * Math.cos(t * 3 + i);
    }
    const pulse = 1 + 0.028 * Math.sin(t * 5.9);
    sonar.scale.setScalar(pulse);
    if (flare) {
      const reach = Math.hypot(xOf(rig.x) - goal.position.x, zOf(rig.y) - goal.position.z);
      const h = rig.settled
        ? 0.45 + (1.25 * rig.settled) / SETTLE_MS
        : reach < 1.3
          ? 0.44
          : 0.135 + 0.05 * Math.sin(t * 3);
      flare.scale.y = h;
      flare.position.y = h * 0.5;
    }
    const bump = Math.max(0, 1 - (rig.at - rig.lastBump) / 300);
    const high = rig.height / HOIST;
    recovery.visible = rig.bumps > 0;
    progress.geometry.setDrawRange(0, Math.floor((64 * rig.settled) / SETTLE_MS) * 6);
    const lift = 0.056 + rig.height / 100 + Math.sin(bump * Math.PI) * 0.137;
    carrier.position.set(xOf(rig.x), lift, zOf(rig.y));
    if (fall > 0 && !rig.height) thump = t;
    fall = rig.height;
    const impact = t - thump;
    const spring = t ? Math.sin(impact * 26) * Math.exp(-6 * impact) : 0;
    shadow.position.set(carrier.position.x, 0.052, carrier.position.z);
    shadow.scale.setScalar(1 + high * 0.53);
    shadow.material.uniforms.strength.value = 0.67 - high * 0.45;
    groundMark.position.set(carrier.position.x, 0.064, carrier.position.z);
    groundMark.visible = rig.height > 6;
    groundMark.material.color.set(rig.height >= CLEARANCE ? 0x42faff : 0x263b59);
    for (let i = 0; i < bumpers.length; i++) {
      const obstacle = bumpers[i];
      const distance = (rig.x - obstacle.x) ** 2 + (rig.y - obstacle.y) ** 2;
      if (distance < obstacle.r ** 2) groundMark.position.y = 0.485;
      hazards[i].scale.y =
        distance < (obstacle.r + 102) ** 2 ? 1 - 0.28 * Math.sin(bump * Math.PI) : 1;
    }
    // Slow parts keep swinging after the carrier brakes. The tiers have a
    // bottom hinge, the saucer spins independently beneath its passenger.
    const response = t ? 1 - Math.exp(-dt * 8) : 1;
    lean += (-rig.vx * 0.00091 - lean) * response;
    rock += (-rig.vy * 0.00058 - rock) * response;
    const twitch = t ? 0.17 * Math.sin(bump * tau) : 0;
    pivot.rotation.set(
      (night ? -0.22 : evening ? -0.04 : -0.29) + rock,
      Math.sin(t * 0.91) * 0.117,
      lean + twitch,
    );
    pivot.scale.y = 1.13 - spring * 0.17;
    hinge.rotation.z = lean * 0.45 + twitch + spring * 0.26;
    hinge.rotation.x = 0.7 * rock + spring * 0.14;
    hinge.position.y =
      join + (evening ? 0 : Math.max(0, -spring) * 0.23 + 0.109 * Math.sin(bump * Math.PI));
    if (night) cargo.rotation.y = t * 1.73;
    if (lantern) {
      lantern.position.copy(carrier.position);
      lantern.position.y += 0.62;
      lantern.intensity = (night ? 2.33 : 0.51) + bump * 2.3 + rig.settled / SETTLE_MS;
      lantern.color.set(rig.settled ? 0x7cff7a : bump ? 0xff6633 : night ? 0x40fff1 : 0xffbc4e);
    }
    landing.material.color.set(rig.settled ? 0x42ed81 : 0x0d9976);
    burst?.update(rig, carrier.position, t);
    if (!compact && t) {
      // Move with the sling without turning the crew's control axes.
      camera.position.x +=
        (carrier.position.x * 0.125 - camera.position.x) * (1 - Math.exp(-4.35 * dt));
      camera.position.y += (10.6 - high * 0.44 - camera.position.y) * (1 - Math.exp(-3.73 * dt));
      camera.lookAt(camera.position.x * 0.16, 0.22 + high * 0.09, 0.03);
    }
    camera.updateMatrixWorld();
    if (labels.length !== lines.length)
      labels = Array.from(canvas.parentElement!.querySelectorAll<SVGElement>("[data-spool]"));
    lines.forEach(({ cable, hub }, i) => {
      cable.update(carrier.position, rig.power[i], t);
      projected.copy(hub.position).project(camera);
      const scale = compact ? 1 : 16.6 / camera.position.distanceTo(hub.position);
      labels[i]?.setAttribute(
        "transform",
        `translate(${500 + projected.x * width * 50} ${280 - projected.y * height * 50}) scale(${scale})`,
      );
    });
    lampsAtDock?.update(rig.power, tug, t);
    water.update(renderer, camera, tug, t);
    renderer.render(scene, camera);
  };
}
