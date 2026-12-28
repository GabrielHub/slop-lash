import {
  Vector3,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type WebGLRenderer,
} from "three";

// Reflect only the objects bordering the water, at low resolution. The
// mirrored props reuse their models and omit lighting and shadow passes.
export function tide(compact: boolean, round: number, props: Mesh[]) {
  const target = compact ? null : new WebGLRenderTarget(448, 252);
  const paint = new MeshBasicMaterial({ vertexColors: true });
  const reflection = new Scene();
  const mirror = new Group();
  mirror.scale.y = -1;
  mirror.position.y = -0.9;
  reflection.add(mirror);
  if (target) for (const prop of props) mirror.add(new Mesh(prop.geometry, paint));
  const uniforms = {
    time: { value: 0 },
    reflection: { value: target?.texture ?? null },
    tug: { value: new Vector2() },
    deep: {
      value: new Vector3().fromArray(
        round === 3
          ? ([0.024, 0.065, 0.22] as const)
          : round === 2
            ? ([0.041, 0.166, 0.38] as const)
            : ([0.018, 0.26, 0.51] as const),
      ),
    },
    surface: {
      value: new Vector3().fromArray(
        round === 3
          ? ([0.043, 0.48, 0.64] as const)
          : round === 2
            ? ([0.11, 0.62, 0.73] as const)
            : ([0.04, 0.76, 0.79] as const),
      ),
    },
  };
  const sea = new Mesh(
    new PlaneGeometry(28, 27, compact ? 1 : 104, compact ? 1 : 108),
    new ShaderMaterial({
      uniforms,
      defines: { TV: compact ? 0 : 1 },
      vertexShader: `
        varying vec2 ocean;
        varying vec4 clip;
        uniform float time;
        void main() {
          vec3 p=position;
          #if TV
          // Two crossing swells, with crests that roll forward.
          vec2 wave=p.xy*vec2(2.5,3.4)+p.yx*vec2(1.5,-1.4)+vec2(1.1,1.37)*time;
          p.xy+=cos(wave)*.021;
          p.z=dot(sin(wave),vec2(.032,.041));
          #endif
          ocean=vec2(p.x,-p.y);
          clip=projectionMatrix*modelViewMatrix*vec4(p,1.);
          gl_Position=clip;
        }
      `,
      fragmentShader: `
        varying vec2 ocean;
        varying vec4 clip;
        uniform float time;
        uniform vec2 tug;
        uniform vec3 deep,surface;
        #if TV
        uniform sampler2D reflection;
        #endif
        float band(float d,float width){
          return 1.-smoothstep(width*.35,width,abs(d));
        }
        void main(){
          vec2 p=ocean;
          float t=time;
          float swell=sin(4.1*p.x+2.3*p.y+t*1.36);
          float chop=sin(3.4*p.y-3.7*p.x+t*1.7);
          vec2 waves=vec2(
            sin(6.3*p.x+11.*p.y+chop*1.64-t*2.3),
            cos(22.*p.y+4.*p.x+swell*2.52-t*2.1));
          float rough=sin(39.*p.y+8.*p.x+2.*waves.x-t*3.4);
          vec3 col=mix(deep,surface,.47+.19*swell+.1*chop+.135*waves.y+.065*rough);
          vec2 edge=abs(p)-vec2(5.245,3.77);
          float shore=min(max(edge.x,edge.y),p.y+6.28);
          #if TV
          vec2 screen=clip.xy/clip.w*.5+.5;
          vec2 ripple=(waves+vec2(chop,swell))*vec2(.003,.012);
          vec4 reflected=texture2D(reflection,screen+ripple);
          col=mix(col,sqrt(max(vec3(.0),reflected.rgb))*.83,reflected.a*.49);
          // Short glints follow the broken crests instead of a scrolling texture.
          float glint=smoothstep(1.72,1.985,waves.x+waves.y)*smoothstep(-.55,.81,rough);
          col+=vec3(.9,.86,.64)*glint;
          #endif
          col*=mix(.46,1.,smoothstep(0.,.65,shore));
          float foam=band(shore-.09-.049*swell-.04*waves.y,.077);
          foam+=band(shore-.27-.06*chop-.043*waves.x,.034)*max(.0,swell);
          // Hull and wake follow the tug even at the ends of its drift.
          vec2 d=p-tug;
          float hull=length(vec2(d.x+.244*d.y,d.y*.48));
          foam+=band(hull-.497-waves.y*.038,.089);
          float wake=abs(d.x+.23*d.y)-.35-.285*d.y;
          foam+=band(wake-.055*waves.x,.095)*smoothstep(.2,.9,d.y)*(1.-smoothstep(.8,2.35,d.y));
          foam+=band(shore-.43-.11*chop,.015)*max(0.,rough);
          col=mix(col,vec3(.83,1.,.96),clamp(foam*(.72+.32*rough),0.,1.));
          gl_FragColor=vec4(col,1.);
        }
      `,
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.45;
  sea.renderOrder = 10;
  let previous = -Infinity;
  return {
    sea,
    update(renderer: WebGLRenderer, camera: Camera, tug: Mesh, t: number) {
      uniforms.time.value = t;
      uniforms.tug.value.set(tug.position.x, tug.position.z);
      if (!target || t - previous < 1 / 15) return;
      previous = t;
      for (let i = 0; i < props.length; i++) {
        const copy = mirror.children[i],
          prop = props[i];
        copy.position.copy(prop.position);
        copy.quaternion.copy(prop.quaternion);
        copy.scale.copy(prop.scale);
      }
      renderer.setRenderTarget(target);
      renderer.setClearAlpha(0);
      renderer.render(reflection, camera);
      renderer.setRenderTarget(null);
      renderer.setClearAlpha(1);
    },
    dispose() {
      paint.dispose();
      target?.dispose();
    },
  };
}
