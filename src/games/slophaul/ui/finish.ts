import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  RingGeometry,
  ShaderMaterial,
  Vector3,
} from "three";
import { SETTLE_MS } from "../constants";
import type { Rig } from "../rig";

// The Blender export uses vertex colours. Wood fibres, sealant and
// windblown spray share deck-space coordinates, with no extra texture fetch.
export function planks(night: boolean) {
  const deck = new MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });
  deck.customProgramCacheKey = () => (night ? "night" : "day");
  deck.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 board;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n board=position;",
      );
    shader.fragmentShader =
      "varying vec3 board;\n" +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `
      #include <color_fragment>
      vec2 p=board.xz;
      float wood=step(-.013,board.y)*step(board.y,.005)*step(abs(p.x),5.)*step(abs(p.y),3.5);
      float row=floor(p.y*2.);
      float bark=sin(row*17.53+3.21);
      float u=p.x+2.7*bark;
      float v=fract(p.y*2.)-.5;
      float knot=length(vec2(u*.27,v))+0.01;
      float grain=sin((v+.027*sin(u*3.+p.y*8.)+.24*(1.-smoothstep(.01,.4,knot)))*31.+.16*sin(p.x*3.76));
      float pores=sin(u*6.+v*52.+grain*1.65);
      float wear=1.-smoothstep(.3,.46,abs(v));
      float stain= .91+.053*bark+.04*grain+.013*pores+.07*wear;
      stain-=.16*exp(-knot*7.);
      float edge=max(abs(p.x)/5.,abs(p.y)/3.5);
      float wet=wood*smoothstep(.78,1.05,edge+.029*grain+.037*sin(p.x*5.+p.y*4.));
      diffuseColor.rgb*=mix(1.,stain,wood)*(1.-.30*wet);
      #if ${night ? 1 : 0}
      // Warm pools on the lacquer, aligned with the paired fender lamps.
      vec2 pool=vec2(p.x-clamp(round(p.x/1.18),-3.,3.)*1.18,abs(p.y)-3.6);
      diffuseColor.rgb+=vec3(.48,.18,.026)*exp(-dot(pool,pool)*4.3);
      #endif
      `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          "#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + wood*.057*grain - .41*wet,.2,.9);",
        )
        .replace(
          "#include <normal_fragment_maps>",
          "#include <normal_fragment_maps>\n normal = normalize(normal + mat3(viewMatrix)*vec3(.012*grain,0.,.024*pores)*wood);",
        );
  };
  return deck;
}

export function contactShadow(size: number, opacity: number) {
  const shade = new Mesh(
    new PlaneGeometry(size, size),
    new ShaderMaterial({
      uniforms: { strength: { value: opacity } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying vec2 p;
      void main(){
        p=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
      fragmentShader: `
      varying vec2 p;
      uniform float strength;
      void main(){
        float d=dot(p,p);
        gl_FragColor=vec4(.051,.024,.086,strength*(1.-smoothstep(.17,1.,d)));
      }`,
    }),
  );
  shade.rotation.x = -Math.PI / 2;
  return shade;
}

// Reuse a single burst for takeoff, hard contact and the 800 ms
// touchdown. All shards are emitted in world space from the event site.
export function wake() {
  const group = new Group();
  const glints = new InstancedMesh(new OctahedronGeometry(1), new MeshBasicMaterial(), 22);
  glints.frustumCulled = false;
  const halo = new Mesh(
    new RingGeometry(0.924, 1, 56),
    new MeshBasicMaterial({
      transparent: true,
      side: DoubleSide,
      depthWrite: false,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  group.add(halo, glints);
  group.visible = false;
  const spark = new Object3D();
  let started = -1,
    bump = 0,
    landing = false,
    up = false,
    duration = 0.5;
  return {
    group,
    update(rig: Rig, point: Vector3, t: number) {
      const high = rig.height > 5,
        goal = rig.settled > 0;
      const hit = rig.bumps > bump && rig.at - rig.lastBump < 250;
      const release = goal && !landing;
      if (t && (release || hit || high !== up)) {
        started = t;
        duration = release ? SETTLE_MS / 1000 : hit ? 0.48 : 0.34;
        group.position.set(point.x, 0.067, point.z);
        halo.material.color.set(release ? 0x97ff93 : hit ? 0xff6651 : 0xaffdff);
        glints.material.color.set(release ? 0xfff074 : hit ? 0xffb648 : 0xcefeff);
        glints.count = release ? 22 : hit ? 16 : 9;
      }
      bump = rig.bumps;
      landing = goal;
      up = high;
      const age = (t - started) / duration;
      group.visible = age >= 0 && age < 1;
      if (!group.visible) return;
      halo.material.opacity = (1 - age) ** 2;
      halo.scale.setScalar(0.44 + (1 - (1 - age) ** 2) * 1.04);
      for (let i = 0; i < glints.count; i++) {
        const a = i * 2.39996;
        const d = 0.414 + age * (0.6 + (i % 4) * 0.102);
        const y = 0.12 + 4 * age * (1 - age) * duration * (1 + (i % 5) * 0.35);
        spark.position.set(d * Math.sin(a), y, d * Math.cos(a));
        const s = (1 - age) * 0.061;
        spark.scale.set(s, 3.2 * s, s);
        spark.rotation.set(0.45 * Math.cos(a), age * 3, -0.46 * Math.sin(a) + age * 2.2);
        spark.updateMatrix();
        glints.setMatrixAt(i, spark.matrix);
      }
      glints.instanceMatrix.needsUpdate = true;
    },
  };
}

// One soft, additive billboard batch for practical lights and their halos.
// The light geometry stays at its world position as the camera tracks.
export function lamps(hubs: Mesh[], colors: string[], night: boolean) {
  const count = 14 + 17 + hubs.length + 1;
  const lights = new InstancedMesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      depthWrite: false,
      transparent: true,
      blending: AdditiveBlending,
      vertexShader: `
        varying vec3 tint;
        varying vec2 p;
        void main() {
          vec4 center=modelViewMatrix*instanceMatrix[3];
          center.xy+=position.xy*instanceMatrix[0][0];
          p=position.xy*2.;
          tint=instanceColor;
          gl_Position=projectionMatrix*center;
        }`,
      fragmentShader: `
        varying vec3 tint;
        varying vec2 p;
        void main(){
          float r=dot(p,p);
          float glow=.45*exp(-r*5.)+1.34*(1.-smoothstep(.002,.026,r));
          gl_FragColor=vec4(tint*glow,1.);
        }`,
    }),
    count,
  );
  lights.frustumCulled = false;
  const lamp = new Object3D();
  let slot = 0;
  function place(x: number, y: number, z: number, size: number) {
    lamp.position.set(x, y, z);
    lamp.scale.setScalar(size);
    lamp.updateMatrix();
    lights.setMatrixAt(slot, lamp.matrix);
  }
  const amber = new Color(0xffae53),
    mint = new Color(0x87ecff);
  for (let i = -3; i <= 3; i++) {
    for (const side of [-1, 1]) {
      place(i * 1.18, 0.176, side * 3.608, night ? 1.23 : 0.64);
      lights.setColorAt(slot++, amber);
    }
  }
  for (let i = -8; i <= 8; i++) {
    place(i, 0.06, -6.086, night ? 1.04 : 0.6);
    lights.setColorAt(slot++, i % 4 ? mint : amber);
  }
  const movingStart = slot;
  for (const color of colors.slice(0, hubs.length)) lights.setColorAt(slot++, new Color(color));
  lights.setColorAt(slot, amber);
  return {
    lights,
    update(power: number[], tug: Mesh, t: number) {
      slot = movingStart;
      for (let i = 0; i < hubs.length; i++) {
        const { x, z } = hubs[i].position;
        place(x, 1.339, z + 0.344, power[i] ? 1.41 + 0.168 * Math.sin(t * 13) : night ? 0.56 : 0);
        slot++;
      }
      place(tug.position.x - 0.037, tug.position.y + 1.04, tug.position.z - 0.13, 0.745);
      lights.instanceMatrix.needsUpdate = true;
    },
  };
}

// A shallow field around the pad guides final placement. It recedes at
// rest so the edges, blockers and the actual carrier stay easy to read.
export function beacon() {
  const flare = new Mesh(
    new CylinderGeometry(1.03, 0.93, 1, 44, 1, true),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      vertexShader: `
        varying vec2 field;
        void main(){
          field=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 field;
        void main(){
          float bar=smoothstep(.305,.466,abs(fract(field.x*28.)-.5));
          float fade=1.-field.y;
          gl_FragColor=vec4(.35,1.,.46,fade*fade*(.31+.27*bar));
        }`,
    }),
  );
  return flare;
}
