import {
  AdditiveBlending,
  BufferGeometry,
  type Color,
  DataTexture,
  DataUtils,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RepeatWrapping,
  ShaderMaterial,
} from "three";

// A tiny cylindrical HDR light stage. Six banks of overhead softboxes,
// violet gallery fascias and the blue floor are reflected in moving edges.
// Store linear radiance above 1 so the lit edges survive roughness filtering.
export function lightStage() {
  const width = 256,
    height = 128;
  const pixels = new Uint16Array(width * height * 4);
  for (let j = 0; j < height; j++) {
    const y = ((j + 0.5) / height) * 2 - 1;
    for (let i = 0; i < width; i++) {
      const x = (i + 0.5) / width;
      const box = Math.abs(((x * 6) % 1) - 0.5);
      const deck = y < -0.32 ? 0.12 * (1 + y) : 0.01;
      const rail = y > -0.32 && y < -0.25 ? 1.4 : 0;
      const gallery = y > -0.15 && y < 0.27 ? (Math.cos(x * 48 * Math.PI) + 1) * 0.055 : 0;
      const strip = box < 0.42 && Math.abs(y - 0.35) < 0.025;
      const overhead = box < 0.29 && y > 0.48 && y < 0.75 && Math.abs(y - 0.63) > 0.016;
      const key = overhead || strip ? (i < width / 2 ? 3.6 : 1.7) : 0.017;
      const n = 4 * (i + j * width);
      pixels[n] = DataUtils.toHalfFloat(key * 0.84 + gallery * 1.5 + deck);
      pixels[n + 1] = DataUtils.toHalfFloat(key + rail * 0.63 + gallery + deck * 2);
      pixels[n + 2] = DataUtils.toHalfFloat(key * 1.18 + rail + gallery * 4 + deck * 4);
      pixels[n + 3] = 0x3c00;
    }
  }
  const map = new DataTexture(pixels, width, height);
  map.type = HalfFloatType;
  map.wrapS = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Light spill in camera-facing quads. Keep it depth-tested so the near
// wall masks the lower lamps and a fighter can pass in front of a flare.
export function floodlights(uniforms: { time: { value: number }; rim: { value: Color } }) {
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < 48; i++) {
    const deck = i < 16;
    const r = deck ? 1030 : 1720;
    const a = ((i + 0.5) * Math.PI) / (deck ? 8 : 16);
    for (const y of [-1, 1])
      for (const x of [-1, 1]) {
        xyz.push(r * Math.cos(a), deck ? 134 : -269, r * Math.sin(a));
        uv.push(x, y);
      }
    const n = i * 4;
    indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  return new Mesh(
    geo,
    new ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: `
      varying vec2 p;
      varying float outer, angle;
      void main() {
        p=uv;
        angle=atan(position.z,position.x);
        outer=step(position.y,0.);
        vec4 v = modelViewMatrix * vec4(position,1.);
        v.xy += p*mix(vec2(145.,100.), vec2(285.,215.),outer);
        gl_Position = projectionMatrix*v;
      }`,
      fragmentShader: `
      uniform float time;
      uniform vec3 rim;
      varying vec2 p;
      varying float outer, angle;
      void main() {
        float amp = .37 + .37*pow(.5+.5*cos(angle*4.-time*.002),3.);
        vec3 c = mix(rim, mix(vec3(.09,.53,1.),vec3(.67,.21,.98),.5+.5*sin(angle*8.)),outer);
        float halo = pow(max(0.,1.-length(p)),3.);
        float core = 1.-smoothstep(.025,.164,length(p*vec2(1.,1.8)));
        float ray = pow(1.-abs(p.x),2.)*max(0.,1.-abs(p.y)*54.);
        gl_FragColor = vec4(c+.7*core, amp*(halo+ray+outer*core));
      }`,
    }),
  );
}
