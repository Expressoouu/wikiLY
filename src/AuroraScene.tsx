import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

// ---- Tweakables ----
const SPEED = 5; // 1 ≈ one visible cycle per ~90 s; 5 ≈ gentle visible drift
const INTENSITY = 0.9; // ribbon strength
const SCALE = 0.9; // noise scale (higher = smaller, busier curtains)
const WARP = 0.3; // domain-warp amount
const STARS = true; // ~300 faint twinkling stars (dark mode only)
const FPS = 30;
const MAX_LUMA = 0.38; // brightness cap (sRGB luma) → keeps AA contrast for light text
// Override in CSS: --aurora-1..4, --aurora-bg (hex / named colors, not oklch)
const COLORS = ["#b91c1c", "#ea580c", "#f59e0b", "#facc15"];
const BG = "#0d0605";
const BG_LIGHT = "#eef1f7";

const VERT = /* glsl */ `void main(){ gl_Position = vec4(position.xy, 0., 1.); }`;

const FRAG = /* glsl */ `
precision highp float;
uniform float uTime, uIntensity, uScale, uWarp, uStars, uLight, uMaxLuma;
uniform vec2 uRes;
uniform vec3 uC1, uC2, uC3, uC4, uBg;

// 2D simplex noise (Ashima Arts / Stefan Gustavson, MIT)
vec3 permute(vec3 x){return mod(((x*34.)+1.)*x,289.);}
float snoise(vec2 v){
  const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
  vec2 i=floor(v+dot(v,C.yy)); vec2 x0=v-i+dot(i,C.xx);
  vec2 i1=(x0.x>x0.y)?vec2(1.,0.):vec2(0.,1.);
  vec4 x12=x0.xyxy+C.xxzz; x12.xy-=i1; i=mod(i,289.);
  vec3 p=permute(permute(i.y+vec3(0.,i1.y,1.))+i.x+vec3(0.,i1.x,1.));
  vec3 m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.); m=m*m; m=m*m;
  vec3 x=2.*fract(p*C.www)-1.; vec3 h=abs(x)-.5; vec3 ox=floor(x+.5); vec3 a0=x-ox;
  m*=1.79284291400159-.85373472095314*(a0*a0+h*h);
  vec3 g; g.x=a0.x*x0.x+h.x*x0.y; g.yz=a0.yz*x12.xz+h.yz*x12.yw;
  return 130.*dot(m,g);
}
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<3;i++){ s+=a*snoise(p); p=p*1.9+11.7; a*=.45; } return s; }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }

void main(){
  vec2 uv = gl_FragCoord.xy/uRes;
  float aspect = uRes.x/uRes.y;
  float t = uTime*.012;
  vec2 p = (uv-.5)*vec2(aspect,1.)*uScale;

  // domain warp → silky curtains
  vec2 q = vec2(fbm(p*.8+vec2(0.,t)), fbm(p*.8+vec2(5.2,1.3)-t));
  vec2 w = p + uWarp*q;
  float r1 = pow(clamp(1.-abs(fbm(vec2(w.x*1.1, w.y*.3+t*1.5))),0.,1.),2.);
  float r2 = pow(clamp(1.-abs(fbm(vec2(w.x*2.3+7., w.y*.6-t*1.2))),0.,1.),4.);
  float haze = fbm(w*.6+t)*.5+.5;
  float ribbons = r1 + .15*r2 + .2*haze;

  // palette across the curtains
  float c = snoise(w*.5+vec2(3.,t*2.))*.5+.5;
  vec3 col = mix(mix(uC1,uC2,smoothstep(0.,.5,c)), mix(uC3,uC4,smoothstep(.5,1.,c)), smoothstep(.3,.7,c));

  // strongest upper-middle, fading toward the bottom; soft vignette
  float fall = exp(-pow((uv.y-.62)/.34,2.));
  vec2 d = uv-.5;
  float vig = 1.-smoothstep(.25,.9,length(d*vec2(1.,1.2)));
  float glow = ribbons*fall*vig*uIntensity;

  vec3 o;
  if (uLight > .5) {
    vec3 pastel = mix(col, vec3(1.), .55);
    o = mix(uBg, pastel, clamp(glow*.7,0.,.5));
  } else {
    o = uBg + col*glow;
    float l = dot(o, vec3(.299,.587,.114));
    o *= min(1., uMaxLuma/max(l,1e-4));
    if (uStars > .5) {
      // ~300 sub-pixel stars on a jittered grid; slow, gentle twinkle
      float cells = 30.; vec2 g = vec2(cells*aspect, cells); vec2 gp = uv*g; vec2 id = floor(gp);
      if (hash(id) > .81) {
        vec2 pos = .15+.7*vec2(hash(id+3.1), hash(id+7.7));
        float px = length(fract(gp)-pos)*uRes.y/cells;
        float tw = .65+.35*sin(uTime*.5+hash(id+1.9)*6.283);
        o += smoothstep(1.2,0.,px)*tw*.45*(1.-smoothstep(0.,.35,glow));
      }
    }
  }
  // static dither against banding
  o += (hash(gl_FragCoord.xy)-.5)*(1.5/255.);
  gl_FragColor = vec4(o,1.);
}`;

const css = (name: string, fallback: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
// Shader works in sRGB directly, so undo three's linear conversion.
const srgb = (c: THREE.Color, v: string) => c.set(v).convertLinearToSRGB();
const isLight = () => document.documentElement.dataset.theme === "light";

function Aurora() {
  const { invalidate, gl, size } = useThree();
  const t = useRef(30); // start mid-cycle so the static reduced-motion frame isn't blank
  const material = useMemo(() => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, uniforms: {
    uTime: { value: t.current }, uIntensity: { value: INTENSITY }, uScale: { value: SCALE },
    uWarp: { value: WARP }, uStars: { value: STARS ? 1 : 0 }, uLight: { value: 0 }, uMaxLuma: { value: MAX_LUMA },
    uRes: { value: new THREE.Vector2(1, 1) },
    uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() },
    uC3: { value: new THREE.Color() }, uC4: { value: new THREE.Color() }, uBg: { value: new THREE.Color() },
  } }), []);
  const uniforms = material.uniforms;

  useEffect(() => {
    uniforms.uRes.value.set(size.width, size.height);
    invalidate();
  }, [size, uniforms, invalidate]);

  // Colors + theme: re-read when data-theme flips.
  useEffect(() => {
    const apply = () => {
      const light = isLight();
      uniforms.uLight.value = light ? 1 : 0;
      srgb(uniforms.uC1.value, css("--aurora-1", COLORS[0]));
      srgb(uniforms.uC2.value, css("--aurora-2", COLORS[1]));
      srgb(uniforms.uC3.value, css("--aurora-3", COLORS[2]));
      srgb(uniforms.uC4.value, css("--aurora-4", COLORS[3]));
      srgb(uniforms.uBg.value, light ? BG_LIGHT : css("--aurora-bg", BG));
      invalidate();
    };
    apply();
    const mo = new MutationObserver(apply);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, [uniforms, invalidate]);

  // Throttled manual render loop; paused when hidden/offscreen, static when reduced motion.
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = !document.hidden, inView = true, raf = 0, last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last >= 1000 / FPS - 2) { last = now; invalidate(); }
    };
    const sync = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (reduced.matches) invalidate();
      else if (visible && inView) raf = requestAnimationFrame(tick);
    };
    const onVis = () => { visible = !document.hidden; sync(); };
    const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; sync(); });
    io.observe(gl.domElement);
    document.addEventListener("visibilitychange", onVis);
    reduced.addEventListener("change", sync);
    sync();
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      reduced.removeEventListener("change", sync);
    };
  }, [gl, invalidate]);

  const prev = useRef(performance.now());
  useFrame(() => {
    const now = performance.now();
    const dt = Math.min((now - prev.current) / 1000, 0.1); // cap so pauses don't jump
    prev.current = now;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) t.current += dt * SPEED;
    uniforms.uTime.value = t.current;
  });

  return (
    <mesh frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    const g = c.getContext("webgl2") || c.getContext("webgl");
    g?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!g;
  } catch {
    return false;
  }
}

export default function AuroraScene() {
  const [webgl] = useState(hasWebGL);
  return (
    <div className="aurora" aria-hidden="true">
      {webgl ? (
        <Canvas dpr={1} frameloop="demand" gl={{ antialias: false, powerPreference: "low-power", alpha: false }}>
          <Aurora />
        </Canvas>
      ) : (
        <div className="aurora-fallback" />
      )}
    </div>
  );
}
