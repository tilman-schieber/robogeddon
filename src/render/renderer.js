import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Final screen-space pass: vignette, warm grade, film grain, damage flash.
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uDamage: { value: 0 }, uTime: { value: 0 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uDamage; uniform float uTime; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float r = length(d * vec2(1.25, 1.0));
      c.rgb *= mix(0.42, 1.0, smoothstep(0.85, 0.3, r));                 // vignette
      float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(c.rgb, c.rgb * vec3(1.06, 0.98, 0.9), 0.7);            // warm
      c.rgb = mix(vec3(lum), c.rgb, 1.08);                               // a touch of saturation
      c.rgb = mix(c.rgb, vec3(0.75, 0.04, 0.02), uDamage * smoothstep(0.2, 0.75, r) * 0.85);
      c.rgb += (hash(vUv * 900.0 + uTime) - 0.5) * 0.03;                 // grain
      gl_FragColor = c;
    }`,
};

export function createRenderer(container) {
  // phones/tablets (coarse pointer) skip ambient occlusion and MSAA unless ?hifx; ?lowfx forces it anywhere
  const q = new URLSearchParams(location.search), touch = matchMedia('(pointer: coarse)').matches;
  const lowFx = q.has('lowfx') || (touch && !q.has('hifx'));
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowFx ? (touch ? 1.25 : 1) : 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 1500);

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: lowFx ? 0 : 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  let gtao = null;
  if (!lowFx) {
    gtao = new GTAOPass(scene, camera, 1, 1);
    gtao.blendIntensity = 0.9;
    gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.5, scale: 1, samples: 12 });
    composer.addPass(gtao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.45, 0.95);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 68 : 48;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  return {
    renderer, scene, camera,
    render(time, damage) {
      grade.uniforms.uTime.value = time % 100;
      grade.uniforms.uDamage.value = damage;
      composer.render();
    },
  };
}
