import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mascotModel } from "@/games/core/arcade-stage";
import { buildCourt, halo } from "./court";
import { playerRig } from "./mascot";
import { matchBall } from "./ball";
import type { MatchFrame } from "./match-frame";

function disposeScene(scene: T.Scene) {
  const materials = new Set<T.Material>();
  const textures = new Set<T.Texture>();
  if (scene.background instanceof T.Texture) textures.add(scene.background);
  scene.traverse((obj) => {
    if (obj instanceof T.DirectionalLight) obj.shadow.dispose();
    if (obj instanceof T.InstancedMesh) obj.dispose();
    if (obj instanceof T.Mesh || obj instanceof T.Sprite) {
      obj.geometry.dispose();
      materials.add(obj.material);
    }
  });
  for (const material of materials) {
    if ("map" in material && material.map instanceof T.Texture) textures.add(material.map);
    if (material instanceof T.MeshStandardMaterial) {
      if (material.normalMap) textures.add(material.normalMap);
      if (material.roughnessMap) textures.add(material.roughnessMap);
    }
    material.dispose();
  }
  for (const map of textures) map.dispose();
}

/** A single renderer lives across all rallies. No physics or input runs here. */
export async function mountStage(
  context: WebGL2RenderingContext,
  current: () => MatchFrame,
  signal: AbortSignal,
  ready: () => void,
  fallback: () => void,
) {
  const { scene: roster } = await new GLTFLoader().loadAsync(mascotModel);
  const scene = new T.Scene();
  scene.add(roster);
  if (signal.aborted) {
    disposeScene(scene);
    return;
  }
  const canvas = context.canvas as HTMLCanvasElement;
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true, alpha: false });
  const camera = new T.PerspectiveCamera(32, 16 / 9, 0.1, 80);
  camera.position.set(0, 10.6, 22);
  camera.lookAt(0, 0, 0);
  let handle = 0;
  let previous = 0;
  let deadline = 0;
  let quality = 1;
  let slow = 0;
  const resize = () => {
    const width = Math.round(
      Math.min(1920, canvas.clientWidth * window.devicePixelRatio) * quality,
    );
    const height = Math.round((width * 9) / 16);
    if (width > 0 && (width !== canvas.width || height !== canvas.height)) {
      renderer.setSize(width, height, false);
      deadline = 0;
    }
  };
  const observer = new ResizeObserver(resize);
  signal.addEventListener(
    "abort",
    () => {
      cancelAnimationFrame(handle);
      observer.disconnect();
      disposeScene(scene);
      renderer.dispose();
    },
    { once: true },
  );
  observer.observe(canvas);
  resize();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  // A soft warm edge along the top of the fur, with a cooler court
  // bounce underneath. This uses the existing lit pass and vertex AO.
  const uniform = (material: T.MeshStandardMaterial) => {
    material.side = T.FrontSide;
    material.roughness = 0.46;
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
        float velvet = pow(1.0 - clamp(dot(normal,normalize(vViewPosition)),0.,1.), 2.6);
        float warmth = smoothstep(-0.2,0.68,dot(normal,vec3(-0.32,0.93,0.1)));
        vec3 bounce = mix(vec3(0.07,0.22,0.31),vec3(1.0,0.62,0.29),warmth);
        outgoingLight += velvet * bounce * (0.2 + 0.85*sqrt(diffuseColor.rgb));
        #include <opaque_fragment>`,
      );
    };
  };
  roster.traverse((node) => {
    if (node instanceof T.Mesh) {
      if (node.material instanceof T.MeshStandardMaterial) uniform(node.material);
      node.castShadow = !/_(Eyes|Mouth)$/.test(node.name);
      node.receiveShadow = true;
    }
  });
  const crowd = buildCourt(scene);
  const shadow = halo(["#021531", "#05193b94", "#041a4000"]);
  const players = Array.from({ length: 4 }, (_, i) => playerRig(roster, i, shadow));
  const spots: T.Vector3[] = [];
  const ball = matchBall(scene, shadow, spots);
  const tick = (now: number) => {
    if (signal.aborted) return;
    const state = current();
    const delta = now - previous;
    const rally = state.phase === "RALLY";
    const interval = 1000 / (rally ? 60 : state.reduced ? 10 : 30);
    handle = requestAnimationFrame(tick);
    if (now < deadline - 0.5 && delta >= 0) return;
    deadline = Math.max(now - interval / 2, deadline) + interval;
    if (rally && delta > 34 && delta < 150) {
      slow++;
      if (slow === 18) {
        quality = 0.75;
        renderer.shadowMap.enabled = false;
        resize();
      }
    } else if (delta < 31) slow = Math.max(0, slow - 1);
    previous = now;
    const elapsed = Math.max(0, Date.now() - state.start);
    const cheer = state.winner !== null || state.match.shot === "smash";
    crowd(now, cheer, state.reduced);
    // Short dolly on contact, always settled again before the receiving window.
    const punch = rally && !state.reduced ? Math.sin(Math.PI * Math.min(1, elapsed / 580)) : 0;
    camera.position.z = 22 - punch * (cheer ? 0.92 : 0.38);
    camera.position.x = punch * (state.match.teams[state.match.turn].lane ? -0.69 : 0.69);
    camera.position.y = 10.6 - punch * (cheer ? 0.48 : 0.25);
    camera.lookAt(0, 0, 0);
    for (const move of players) move(state, elapsed, now, spots);
    ball(state, elapsed);
    try {
      renderer.render(scene, camera);
    } catch {
      fallback();
    }
  };
  tick(performance.now());
  if (!signal.aborted) ready();
}
