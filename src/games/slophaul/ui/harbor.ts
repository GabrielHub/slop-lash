import {
  CircleGeometry,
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
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
  type Object3D,
  type Material,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { assetUrl } from "@/lib/asset-url";
import { CLEARANCE, HOIST, course, type Point, type Rig } from "../rig";

import { SETTLE_MS } from "../constants";
const xOf = (x: number) => (x - 500) / 100;
const zOf = (y: number) => (y - 280) / 80;
const tau = 2 * Math.PI;

function water() {
  const sea = new Mesh(
    new PlaneGeometry(28, 27),
    new ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: `
      varying vec2 sea;
      void main(){
        sea = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
      fragmentShader: `
      varying vec2 sea;
      uniform float time;
      void main(){
        vec2 p=sea;
        float rim = max(abs(p.x)-5.23,abs(p.y)-3.7);
        float tide = sin(p.x*4.+sin(p.y*5.)+time*1.5);
        float ripples = sin(p.y*24.+2.*tide+time*1.8) + cos(4.*p.x-3.*p.y+time*2.);
        vec3 col = mix(vec3(.02,.31,.54),vec3(.07,.78,.81),.44+.13*ripples+.08*tide);
        col *= mix(.61,1.,smoothstep(.0,.35,rim));
        col += vec3(.32,.22,.16)*smoothstep(1.7,1.93,ripples);
        col += vec3(.46,.32,.24)*(1.-smoothstep(.02,.065,abs(rim-.145-tide*.036)));
        col=mix(col,vec3(.59,.85,.93),.32*smoothstep(4.,11.,p.y));
        gl_FragColor=vec4(col,1.);
      }
    `,
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.45;
  return sea;
}

function clearMeshes(scene: Object3D) {
  const materials = new Set<Material>();
  scene.traverse((obj) => {
    if (obj instanceof Mesh) {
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
  const paint = new MeshStandardMaterial({ color, roughness: 0.52 });
  const cable = new Mesh(mesh, paint);
  cable.frustumCulled = false;
  cable.castShadow = true;
  const marker = new Mesh(
    new CylinderGeometry(0.082, 0.099, 0.21, 8),
    new MeshStandardMaterial({ color: 0x1a3045 }),
  );
  line.add(cable, marker);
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
      const sag = slack * Math.min(1, start.distanceTo(end) / 4, (start.y + end.y) * 0.34);
      const radius = mine || power ? 0.065 : 0.049;
      const phase = power ? (((power < 0 ? t : -t) % 1) + 1) % 1 : 0.23;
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
  const { scene: assets } = await new GLTFLoader().loadAsync(
    assetUrl("/models/slophaul/harbor.glb"),
  );
  if (signal.aborted) {
    clearMeshes(assets);
    return;
  }
  const renderer = new WebGLRenderer({ canvas, context: gl, antialias: true });
  renderer.shadowMap.enabled = !compact;
  const scene = new Scene();
  const width = compact ? 11.72 : 13.6;
  const height = compact ? 6.84 : 7.65;
  renderer.shadowMap.type = PCFShadowMap;
  const camera = compact
    ? new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 55)
    : new PerspectiveCamera(28.2, width / height, 0.1, 55);
  if (compact) camera.position.set(0, 16, 12);
  else {
    camera.position.set(0, 10.6, 13.4);
    scene.fog = new Fog(0xb9e9f7, 19, 28);
  }
  if (compact) camera.zoom = 0.89;
  camera.lookAt(0, compact ? 0.78 : 0.22, 0);
  camera.updateProjectionMatrix();
  const light = new DirectionalLight(0xffedcc, 2.14);
  light.position.set(-4, 8, -3);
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
  const fill = new DirectionalLight(0xfff3dc, 1.17);
  fill.position.set(3, 3, 6);
  scene.add(fill, light, new HemisphereLight(0xcdefff, 0xffbb8c, 1.38));
  const sea = water();
  scene.add(sea);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.74 });
  function model(name: string, x = 0, y = 0, z = 0) {
    const node = assets.getObjectByName("Prop_" + name) as Mesh;
    const mesh = new Mesh(node.geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  }
  model("Dock");
  if (!compact) model("Quay", 0, -0.42, -7.6).castShadow = false;
  const tug = model("Launch", 6, -0.39, 0.45);
  tug.rotation.y = -0.28;
  model("Freight", -6.14, -0.27, 0.65);
  const buoys = [
    model("Float", 6.3, -0.37, -2.28),
    model("Float", -5.88, -0.37, -3.15),
    model("Float", 5.96, -0.37, 2.88),
  ];
  const { target, radius, bumpers } = course(round);
  for (const b of bumpers) {
    model("Bumper", xOf(b.x), 0, zOf(b.y)).scale.set(b.r / 100, 1, b.r / 80);
  }
  const goal = new Group();
  goal.position.set(xOf(target.x), 0.02, zOf(target.y));
  goal.scale.set(radius / 100, 1, radius / 80);
  scene.add(goal);
  function disc(inner: number, outer: number, height: number, color: string) {
    const mark = new Mesh(new RingGeometry(inner, outer, 64), new MeshBasicMaterial({ color }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.y = height;
    goal.add(mark);
    return mark;
  }
  disc(0.0, 1.04, 0, "#055547");
  disc(0.0, 0.83, 0.002, "#0d9976");
  disc(0.86, 0.965, 0.003, "#84ff84");
  const sonar = disc(0.98, 1.02, 0.005, "#e1ff70");
  const progress = disc(1.02, 1.175, 0.008, "#fff9bd");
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
    model("Tower", x, 0, z);
    model("Winch", x, 1.035, z);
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
  const carrier = model("Carrier");
  const cargo = model(["Duck", "Cake", "Ufo"][round - 1]);
  // Keep the face visible from the elevated TV camera. Pivot the toy
  // around its center so the base stays on the sling when it rocks.
  const pivot = new Group();
  const tilt = round === 1 ? -0.43 : round === 3 ? -0.28 : -0.06;
  cargo.position.y = -0.38;
  pivot.add(cargo);
  scene.add(pivot);
  const shadow = new Mesh(
    new CircleGeometry(0.485, 32),
    new MeshBasicMaterial({ color: 0x1b1633, transparent: true, opacity: 0.28 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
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
    sea.material.uniforms.time.value = t;
    tug.position.y = -0.39 + 0.036 * Math.sin(t * 2.3);
    tug.rotation.z = Math.sin(t * 1.3) * 0.073;
    for (const [i, float] of buoys.entries()) {
      float.position.y = -0.408 + 0.02 * Math.sin(t * 3 + i);
      float.rotation.x = 0.18 * Math.cos(t * 3 + i);
    }
    const pulse = 1 + 0.028 * Math.sin(t * 5.9);
    sonar.scale.setScalar(pulse);
    const bump = Math.max(0, 1 - (rig.at - rig.lastBump) / 300);
    const high = rig.height / HOIST;
    progress.geometry.setDrawRange(0, Math.floor((64 * rig.settled) / SETTLE_MS) * 6);
    const lift = 0.027 + rig.height / 100 + Math.sin(bump * Math.PI) * 0.16;
    carrier.position.set(xOf(rig.x), lift, zOf(rig.y));
    shadow.position.set(carrier.position.x, 0.034, carrier.position.z);
    shadow.scale.setScalar(1 + high * 0.32);
    shadow.material.opacity = 0.36 - high * 0.19;
    groundMark.position.set(carrier.position.x, 0.046, carrier.position.z);
    groundMark.visible = rig.height > 6;
    groundMark.material.color.set(rig.height >= CLEARANCE ? 0x42faff : 0x263b59);
    for (const b of bumpers)
      if ((rig.x - b.x) ** 2 + (rig.y - b.y) ** 2 < b.r * b.r) groundMark.position.y = 0.485;
    pivot.position.copy(carrier.position);
    pivot.position.y += 0.572;
    pivot.rotation.x = tilt - rig.vy * 0.00075 + rig.rise * 0.00031;
    pivot.rotation.z = -rig.vx * 0.00103 + 0.16 * Math.sin(bump * tau);
    pivot.rotation.y = Math.sin(t * 0.9) * 0.185;
    if (!compact && t) {
      // Move with the sling without turning the crew's control axes.
      camera.position.x += (carrier.position.x * 0.125 - camera.position.x) * 0.07;
      camera.position.y += (10.6 - high * 0.44 - camera.position.y) * 0.06;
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
    renderer.render(scene, camera);
  };
}
