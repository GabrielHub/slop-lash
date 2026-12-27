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
import { course, type Point, type Rig } from "../rig";

// The camera projects the 10 x 7 deck onto the 1000 x 560 simulation.
// Matching the SVG viewBox keeps badge locations and the fallback identical.
const xOf = (x: number) => (x - 500) / 100;
const zOf = (y: number) => (y - 280) / 80;
const tau = 2 * Math.PI;

function water() {
  const sea = new Mesh(
    new PlaneGeometry(19, 15),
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
        vec3 col = mix(vec3(.04,.48,.62),vec3(.08,.79,.8),.46+.21*ripples);
        col *= mix(.61,1.,smoothstep(.0,.35,rim));
        col += vec3(.32,.22,.16)*smoothstep(1.7,1.93,ripples);
        col += vec3(.46,.32,.24)*(1.-smoothstep(.02,.065,abs(rim-.145-tide*.036)));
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
  // Lay two short lengths over a moving midpoint to model slack. Both
  // sleeves meet the spool and the carrier at the actual attachment points.
  const mesh = new CylinderGeometry(mine ? 0.077 : 0.055, mine ? 0.077 : 0.055, 1, 9, 1, true);
  const paint = new MeshStandardMaterial({ color, roughness: 0.73 });
  const left = new Mesh(mesh, paint);
  const right = left.clone();
  const start = new Vector3(xOf(anchor.x), 0.32, zOf(anchor.y));
  const end = new Vector3(),
    mid = new Vector3(),
    delta = new Vector3();
  const axis = new Vector3(0, 1, 0);
  for (const cable of [left, right]) {
    cable.castShadow = true;
    line.add(cable);
  }
  function span(part: Mesh, a: Vector3, b: Vector3) {
    part.position.lerpVectors(a, b, 0.5);
    delta.subVectors(b, a);
    part.scale.y = delta.length() + 0.014;
    part.quaternion.setFromUnitVectors(axis, delta.normalize());
  }
  const marker = new Mesh(
    new CylinderGeometry(0.093, 0.093, 0.18, 8),
    new MeshStandardMaterial({ color: 0x1a3045 }),
  );
  line.add(marker);
  return {
    line,
    update(cargo: Vector3, power: number, t: number) {
      end.copy(cargo);
      end.y += 0.12;
      mid.lerpVectors(start, end, 0.5);
      mid.y = power > 0 ? 0.32 : power < 0 ? 0.076 : 0.14;
      mid.z += (power < 0 ? 0.44 : power === 0 ? 0.16 : 0) * Math.min(1, start.distanceTo(end) / 3);
      span(left, start, mid);
      span(right, mid, end);
      const phase = power ? (((power < 0 ? t : -t) % 1) + 1) % 1 : 0.23;
      const segment = phase < 0.5 ? left : right;
      marker.position.lerpVectors(
        phase < 0.5 ? start : mid,
        phase < 0.5 ? mid : end,
        (phase * 2) % 1,
      );
      marker.quaternion.copy(segment.quaternion);
      paint.emissive.set(color).multiplyScalar(power ? 0.33 : 0);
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
  const camera = new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 55);
  camera.position.set(0, 16, 12);
  camera.lookAt(0, 0, 0);
  const light = new DirectionalLight(0xfff5de, 2.12);
  light.position.set(-4, 9, 3);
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
  scene.add(light, new HemisphereLight(0xfffaff, 0xffd3bf, 1.82));
  const sea = water();
  scene.add(sea);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.74 });
  function model(name: string, x = 0, y = 0, z = 0) {
    const node = assets.getObjectByName(name) as Mesh;
    const mesh = new Mesh(node.geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  }
  model("Dock");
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
    model("Winch", x, 0, z);
    const hub = new Mesh(
      new CylinderGeometry(0.322, 0.322, 0.045, 24),
      new MeshStandardMaterial({ color: colors[i] }),
    );
    hub.position.set(x, 0.484, z);
    scene.add(hub);
    const cable = winchLine(a, colors[i], seat === i);
    scene.add(cable.line);
    return cable;
  });
  const carrier = model("Carrier");
  const cargo = model(["Duck", "Cake", "Ufo"][round - 1]);
  // Keep the face visible from the elevated TV camera. Pivot the toy
  // around its center so the base stays on the sling when it rocks.
  const pivot = new Group();
  const tilt = round === 1 ? -0.66 : round === 3 ? -0.44 : -0.09;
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
    const lift = 0.081 + 0.019 * Math.sin(t * 3.1) + Math.sin(bump * Math.PI) * 0.148;
    carrier.position.set(xOf(rig.x), lift, zOf(rig.y));
    shadow.position.set(carrier.position.x + 0.058, 0.011, carrier.position.z + 0.074);
    pivot.position.copy(carrier.position);
    pivot.position.y += 0.572;
    pivot.rotation.x = tilt - rig.vy * 0.00047;
    pivot.rotation.z = -rig.vx * 0.00075 + 0.16 * Math.sin(bump * tau);
    pivot.rotation.y = Math.sin(t * 0.9) * 0.185;
    lines.forEach((line, i) => line.update(carrier.position, rig.power[i], t));
    renderer.render(scene, camera);
  };
}
