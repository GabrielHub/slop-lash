import {
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Vector4,
} from "three";
import { bowl, COLORS, EXTENT } from "./draw";

// One world-space uniform set lights the basin and all the rotors. The same
// contact points that hold the physical tips cast shadows up the curved wall.
export function arenaLook(phone: boolean) {
  const contacts = Array.from({ length: 4 }, () => new Vector4(0, 0, 0, 0));
  const track = new CanvasTexture(bowl(phone ? 768 : 1536));
  track.flipY = false;
  track.colorSpace = SRGBColorSpace;
  const uniforms = {
    contacts: { value: contacts },
    paint: { value: COLORS.map((color) => new Color(color)) },
    rim: { value: new Color() },
    track: { value: track },
    closeup: { value: 0 },
    time: { value: 0 },
  };
  const vertexShader = `
    varying vec3 pos, normalW, tint;
    void main() {
      pos = (modelMatrix * vec4(position, 1.)).xyz;
      normalW = normalize(mat3(modelMatrix) * normal);
      tint = color.rgb;
      gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.);
    }`;
  const head = `
    varying vec3 pos, normalW, tint;
    uniform vec4 contacts[4];
    uniform vec3 paint[4], rim;
    uniform float closeup;
  `;
  const basin = new ShaderMaterial({
    uniforms,
    vertexShader,
    vertexColors: true,
    fragmentShader:
      head +
      `
      uniform sampler2D track;
      void main() {
        vec2 p = pos.xz;
        float r = length(p);
        vec3 c = texture2D(track, p / ${2 * EXTENT}. + .5).rgb;
        vec3 v = normalize(cameraPosition - pos);
        vec3 ray = reflect(-v, normalize(normalW));
        float ceiling = smoothstep(.84, 1., abs(ray.x * 1.65 - ray.z * .65));
        c = c * (1.18 - .65 * closeup) + vec3(.048, .078, .135) * ceiling;
        c += rim * .36 * pow(min(1., r / 1000.), 18.);
        for (int i = 0; i < 4; ++i) {
          vec4 top = contacts[i];
          vec2 d = p - top.xy;
          float dist = length(d);
          vec3 lamp = paint[i] * (.16 + top.w * .89);
          c += lamp * top.z * pow(max(0., 1. - dist / (330. + 400. * top.w)), 2.);
          float shadow = 1. - smoothstep(58., 145., length(d - vec2(39., 48.)));
          float contact = 1. - smoothstep(9., 90., dist);
          c *= 1. - max(contact * .97, shadow * .8) * top.z;
        }
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  // The polished bevels reflect two long strips of stadium lights, plus the
  // neon charge of any nearby caster. No reflection probes on phone GPUs.
  const metal = new ShaderMaterial({
    uniforms,
    vertexShader,
    vertexColors: true,
    fragmentShader:
      head +
      `
      void main() {
        vec3 n = normalize(normalW);
        vec3 v = normalize(cameraPosition - pos);
        vec3 ray = reflect(-v, n);
        vec3 key = normalize(vec3(-.55, .9, .41));
        float upper = max(dot(key, n), 0.);
        float edge = pow(max(1. - dot(n, v), 0.), 3.);
        float stripe = smoothstep(.89, .965, abs(dot(ray, normalize(vec3(.95, .51, .14)))));
        float box = smoothstep(.93, .998, dot(ray, key));
        vec3 c = tint * (.18 + .37 * n.y + .72 * upper + .31 * max(0., -n.z));
        // Polished steel mirrors the dark gallery under the white light bars.
        float chrome = smoothstep(.29, .55, min(min(tint.r,tint.g), tint.b));
        float band = smoothstep(.22,.34,ray.y) - smoothstep(.59,.67,ray.y);
        vec3 reflection = vec3(.03,.05,.11) + vec3(.71,.82,.99) * band;
        reflection += vec3(.49,.62,.84) * smoothstep(.77,.93,ray.y);
        reflection += vec3(.44,.65,.95) * smoothstep(.40,.58,-ray.y);
        c = mix(c, reflection, chrome * .94);
        c += (.15 + tint) * (stripe * .81 + box * .82);
        c += vec3(.18, .47, .88) * edge * (.19 + .72 * max(n.y, 0.));
        float r = length(pos.xz);
        c += rim * .19 * (1. - smoothstep(10., 80., abs(r - 1010.)));
        if (r > 1190.) {
          // Lit rows of seats. Pin lights, aisles and reflected light from
          // the LED fascias need no extra geometry or texture fetches.
          ${phone ? "discard;" : ""}
          float a = atan(pos.z,pos.x);
          float tier = (r-1380.) / 395.;
          vec2 row = vec2(a * (175. + 12. * floor(tier)), tier*7.);
          vec2 cell = floor(row);
          float rnd = fract(sin(dot(cell,vec2(42.45,8.61))) * 4231.);
          vec2 q = fract(row)-.5;
          float lamp = 1.-smoothstep(.09,.49,length(q*vec2(1.,2.8)));
          float aisle = step(.15, fract(a*5.09296));
          vec3 light = mix(vec3(.10,.42,1.),vec3(.67,.18,1.), fract(rnd*29.));
          c = c * .19 + light * lamp * aisle * smoothstep(.48,1.,rnd);
          c += vec3(.06,.065,.22) * pow(1.-fract(tier), 3.);
          c += vec3(.03,.056,.17) * pow(abs(sin(5.*a)),14.);
          c *= .76 - .43*closeup;
        }
        for (int i = 0; i < 4; ++i) {
          vec4 top = contacts[i];
          float light = 1. - smoothstep(90., 460., length(pos.xz - top.xy));
          c += paint[i] * top.w * light * (.1 + .63 * edge + .38 * stripe);
        }
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const led = new ShaderMaterial({
    uniforms,
    vertexShader,
    vertexColors: true,
    fragmentShader:
      head +
      `
      uniform float time;
      void main() {
        float r = length(pos.xz);
        if (${phone} && r > 1190.) discard;
        float a = atan(pos.z,pos.x);
        float fan = pow(max(0.,sin(6.*a + time*.0017)), 12.);
        vec3 c = tint * (r > 1190. ? .15 + .27 * fan : .84 + .9 * fan);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const rim = new MeshBasicMaterial();
  // A single screen-space pass on TV. Narrow bands of
  // speed lines at the edges leave the two centre thirds clear for combat.
  const matte = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 p;
        void main() {
          p = position.xy;
          gl_Position = vec4(p, 0., 1.);
        }`,
      fragmentShader: `
        uniform float closeup, time;
        varying vec2 p;
        void main() {
          float radius = length(p);
          float a = floor(atan(p.y, p.x) * 92.);
          float seed = fract(sin(a * 42.35) * 3875.);
          float ray = smoothstep(.77, 1., seed) * .47 *
            smoothstep(.47, 1.05, radius + .13 * sin(a + time * .02));
          float shade = smoothstep(.52, 1.48, radius) * .78;
          float bar = step(1. - .115 * closeup, abs(p.y));
          float beam = smoothstep(.67,1.,abs(p.x)) * smoothstep(-.36,.94,p.y);
          beam *= pow(.5 + .5 * cos(17.*abs(p.x) + 7.*p.y + time*.00053),2.);
          vec3 haze = beam * vec3(.075,.22,.46);
          gl_FragColor = vec4(vec3(.015,.025,.08) + (1.-bar)*(haze + ray*vec3(1.2,1.9,2.2)*closeup),
                              max(bar, shade + ray*closeup));
        }`,
    }),
  );
  matte.frustumCulled = false;
  matte.renderOrder = 10;
  return { basin, metal, led, rim, contacts, uniforms, matte, track };
}
