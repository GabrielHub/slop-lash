import {
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector4,
  WebGLRenderTarget,
} from "three";
import { bowl, COLORS, EXTENT } from "./draw";
import { lightStage } from "./scene-lighting";

// One world-space uniform set lights the basin and all the rotors. The same
// contact points that hold the physical tips cast shadows up the curved wall.
export function arenaLook(phone: boolean, hero: boolean) {
  const contacts = Array.from({ length: 4 }, () => new Vector4(0, 0, 0, 0));
  const studio = lightStage();
  const mirror = phone || hero ? null : new WebGLRenderTarget(480, 270);
  const track = new CanvasTexture(bowl(phone ? 768 : 1536));
  track.flipY = false;
  track.colorSpace = SRGBColorSpace;
  const uniforms = {
    contacts: { value: contacts },
    paint: { value: COLORS.map((color) => new Color(color)) },
    rim: { value: new Color() },
    track: { value: track },
    polished: { value: mirror?.texture ?? null },
    studio: { value: studio },
    size: { value: new Vector2() },
    strike: { value: new Vector4() },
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
    uniform sampler2D studio;
    uniform vec4 strike;
    uniform float closeup;
    vec3 environment(vec3 ray, float rough) {
      vec2 uv = vec2(atan(ray.z,ray.x)*.159155+.5, ray.y*.5+.5);
      return textureLod(studio,uv,rough).rgb;
    }
  `;
  const basin = new ShaderMaterial({
    uniforms,
    vertexShader,
    vertexColors: true,
    fragmentShader:
      head +
      `
      uniform sampler2D track;
      uniform sampler2D polished;
      uniform vec2 size;
      void main() {
        vec2 p = pos.xz;
        float r = length(p);
        vec3 c = texture2D(track, p / ${2 * EXTENT}. + .5).rgb;
        vec3 v = normalize(cameraPosition - pos);
        vec3 ray = reflect(-v, normalize(normalW));
        vec3 ceiling = environment(ray,4.4);
        c *= vec3(.61,.72,.86) * (1. - .72*closeup);
        c += ceiling * vec3(.005,.012,.027) * (1.18-v.y);
        float rail = pow(min(1., r / 1000.), 14.);
        float light = .5 + .5*cos(atan(p.y,p.x)*16.);
        c += rim * rail * (.19+.30*light);
        c += vec3(.85,.36,.04) * strike.z * pow(max(0.,1.-length(p-strike.xy)/360.),2.);
        for (int i = 0; i < 4; ++i) {
          vec4 top = contacts[i];
          vec2 d = p - top.xy;
          float dist = length(d);
          vec3 lamp = paint[i] * (.28 + top.w * .65);
          c += lamp * top.z * pow(max(0., 1. - dist / (330. + 400. * top.w)), 2.);
          float shadow = 1. - smoothstep(58., 145., length(d - vec2(39., 48.)));
          float contact = 1. - smoothstep(9., 90., dist);
          c *= 1. - max(contact * .97, shadow * .8) * top.z;
        }
        ${
          mirror
            ? `
        // Only the four rotors are reflected. Rough lacquer gently diffuses
        // their silhouettes, with a stronger image at glancing angles.
        vec2 uv = gl_FragCoord.xy/size;
        vec2 tap = vec2(.6/480.,.7/270.);
        vec4 echo = texture2D(polished,uv+tap)+texture2D(polished,uv-tap);
        echo += texture2D(polished,uv+vec2(tap.x,-tap.y));
        echo += texture2D(polished,uv-vec2(tap.x,-tap.y));
        echo *= .25;
        c = c*(1.-.37*echo.a) + echo.rgb*(.057+.165*(1.-v.y));
        `
            : ""
        }
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  // Two finishes share one material. The cast ring picks up the whole
  // panorama. Painted inlays carry a thinner, sharper clearcoat highlight.
  const metal = new ShaderMaterial({
    uniforms,
    vertexShader,
    vertexColors: true,
    fragmentShader:
      head +
      `
      uniform float time;
      void main() {
        vec3 n = normalize(normalW);
        vec3 v = normalize(cameraPosition - pos);
        vec3 ray = reflect(-v, n);
        vec3 key = normalize(vec3(-.55, .9, .41));
        float upper = max(dot(key, n), 0.);
        float edge = pow(max(1. - dot(n, v), 0.), 3.);
        vec3 c = tint * (.30 + .26*n.y + .74*upper + .28*max(0.,-n.z));
        float chrome = smoothstep(.28,.53,min(min(tint.r,tint.g),tint.b));
        vec3 env = environment(ray,1.5+chrome);
        vec3 steel = env*.77 + vec3(.021,.043,.083) + .12*upper;
        c += env*(.021+.175*edge)+vec3(.12,.22,.40)*edge;
        c = mix(c,steel,chrome);
        float r = length(pos.xz);
        c += rim * .26 * (1. - smoothstep(8., 99., abs(r - 1030.)));
        if (r>1110.) {
          float spill = 1. - smoothstep(2.,89.,abs(pos.y+78.));
          c += rim * spill*.52;
        }
        if (r > 1190.) {
          // Lit rows of seats. Pin lights, aisles and reflected light from
          // the LED fascias need no extra geometry or texture fetches.
          ${phone ? "discard;" : ""}
          float a = atan(pos.z,pos.x);
          float tier = (r-1380.) / 395.;
          vec2 row = vec2(a * (98. + 21. * floor(tier)), tier*8.);
          vec2 cell = floor(row);
          float rnd = fract(sin(dot(cell,vec2(42.45,8.61))) * 4231.);
          vec2 q = fract(row)-.5;
          float lamp = 1.-smoothstep(.07,.49,length(q*vec2(1.,1.85)));
          float aisle = step(.15, fract(a*5.09296));
          vec3 light = mix(vec3(.03,.51,1.),vec3(.64,.09,1.),.5+.5*sin(8.*a));
          float wave = .58+.36*sin(7.*a+time*.0019+floor(tier));
          float flash = pow(.5+.5*sin(rnd*300.+time*.006),16.)*step(.94,rnd);
          c = vec3(.004,.006,.032)+light * lamp * aisle * (.12+wave*rnd);
          c += light * .17 * pow(1.-fract(tier), 3.);
          c += vec3(.075,.102,.24) * pow(abs(sin(8.*a)),14.) + flash*lamp;
          c *= .79 - .58*closeup;
        } else {
          c += vec3(.60,.22,.06)*strike.z*(1.-smoothstep(24.,286.,length(pos.xz-strike.xy)));
        }
        for (int i = 0; i < 4; ++i) {
          vec4 top = contacts[i];
          float light = 1. - smoothstep(90., 460., length(pos.xz - top.xy));
          c += paint[i] * top.w * light * (.11 + .63 * edge + .16 * env);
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
        float fan = pow(.5+.5*sin(4.*a-time*.002), 6.);
        vec3 c = tint * (.39 + .89*fan);
        if(r < 1190. && tint.b>.5) {
          float chase = smoothstep(.60,.65,fract(10.18*a-time*.00043));
          c = mix(tint,rim,.70) * (.57+.8*chase+1.3*fan);
          if(pos.y < -40.) c*= .69 + .28*cos(pos.y*.68);
        }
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
  return { basin, metal, led, rim, contacts, uniforms, matte, track, studio, mirror };
}
