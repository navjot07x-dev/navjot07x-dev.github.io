/* Ghost Learns You — 3D presentation (Three.js) over grid logic (logic.js).
   Graphics: procedural fbm grain, procedural normal perturbation (wood/stone),
   roughness variation + puddles, baked/corner AO + contact blobs, PCF soft
   shadows, SSS-approximation lanterns (wrap/translucency shader), planar
   reflection (Reflector), animated water caustics, fresnel rim light,
   fog + layered fog planes (volumetric approximation), UnrealBloom emissive
   bloom, ACES filmic tone mapping. Quality-gated for student laptops/phones. */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const L = window.GhostLogic;
const $ = (id) => document.getElementById(id);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const CELL = 2; // world units per maze cell

// ---------------- Persistent state ----------------
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};
const learner = L.createLearner(store.get('gly-learner', null));
let best = store.get('gly-best', { score: 0, level: 1 });
let muted = store.get('gly-muted', false);
let qualityPref = store.get('gly-quality', 'auto');

function detectQuality() {
  if (qualityPref !== 'auto') return qualityPref;
  const mem = navigator.deviceMemory || 4;
  const cores = navigator.hardwareConcurrency || 4;
  const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
  if (mobile || mem <= 2 || cores <= 2) return 'low';
  if (mem <= 4 || cores <= 4) return 'medium';
  return 'high';
}
let quality = detectQuality();

// ---------------- Audio (WebAudio, no assets) ----------------
let audioCtx = null;
function beep(freq, dur, type, gain) {
  if (muted) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.06, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* audio unavailable */ }
}
const sfx = {
  key: () => { beep(880, 0.12); setTimeout(() => beep(1320, 0.16), 70); },
  caught: () => beep(140, 0.45, 'sawtooth', 0.08),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.22), i * 110)),
  step: () => beep(220, 0.03, 'triangle', 0.012),
  ghostNear: () => beep(980, 0.08, 'sine', 0.02),
};

// ---------------- Renderer / scene ----------------
const canvas = $('gameCanvas');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low' });
  if (!renderer.getContext()) throw new Error('no webgl');
} catch (e) {
  $('webglFallback').classList.remove('hidden');
  $('overlay').classList.add('hidden');
  throw e;
}
window.__glyStarted = true;
clearTimeout(window.__glyBootTimer);

renderer.shadowMap.enabled = quality !== 'low';
renderer.shadowMap.type = THREE.PCFSoftShadowMap; // soft directional shadows
renderer.toneMapping = THREE.ACESFilmicToneMapping; // ACES filmic
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0e22);
scene.fog = new THREE.FogExp2(0x141a38, 0.016); // volumetric-style fog base

const camera = new THREE.PerspectiveCamera(46, 720 / 560, 0.1, 220);
camera.position.set(0, 19, 12);

const hemi = new THREE.HemisphereLight(0x8fa3ff, 0x1a1430, 0.55);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xbfd0ff, 1.5);
moon.castShadow = quality !== 'low';
moon.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
moon.shadow.camera.left = -22; moon.shadow.camera.right = 22;
moon.shadow.camera.top = 22; moon.shadow.camera.bottom = -22;
moon.shadow.camera.far = 80;
moon.shadow.bias = -0.0006;
moon.shadow.radius = 4; // PCF soft
scene.add(moon); scene.add(moon.target);
const ambient = new THREE.AmbientLight(0x334, 0.5);
scene.add(ambient);

// Post-processing: emissive bloom (quality-gated)
let composer = null, bloomPass = null;
function setupComposer() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(size, 0.75, 0.65, 0.82);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
}
setupComposer();

// ---------------- Shared shader chunks ----------------
const NOISE_GLSL = /* glsl */`
  float glyHash(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1,0.17,0.13)); p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float glyNoise(vec3 p){
    vec3 i = floor(p); vec3 f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(glyHash(i), glyHash(i+vec3(1,0,0)), f.x),
                   mix(glyHash(i+vec3(0,1,0)), glyHash(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(glyHash(i+vec3(0,0,1)), glyHash(i+vec3(1,0,1)), f.x),
                   mix(glyHash(i+vec3(0,1,1)), glyHash(i+vec3(1,1,1)), f.x), f.y), f.z);
  }
  float glyFbm(vec3 p){
    float v = 0.0; float a = 0.55;
    for(int i=0;i<4;i++){ v += a * glyNoise(p); p *= 2.13; a *= 0.5; }
    return v;
  }
`;

// Inject into MeshStandardMaterial: fbm grain on diffuse, procedural normal
// perturbation (wood grain / stone grooves), roughness variation, corner AO
// (darken near ground), fresnel rim light.
function enhanceMaterial(mat, opts) {
  const o = Object.assign({ grain: 0.35, groove: 0.6, roughVar: 0.45, rim: 0.35, rimColor: 'vec3(0.55,0.6,1.0)', ao: 0.55 }, opts || {});
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos; varying vec3 vObjNormal;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 glyWP = modelMatrix *
          #ifdef USE_INSTANCING
            instanceMatrix *
          #endif
          vec4(transformed, 1.0);
        vWorldPos = glyWP.xyz; vObjNormal = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorldPos; varying vec3 vObjNormal; uniform float uTime;
        ${NOISE_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { // 1) Procedural noise grain (fbm on world position, no textures)
          float grain = glyFbm(vWorldPos * 2.6);
          float fine = glyFbm(vWorldPos * 14.0);
          diffuseColor.rgb *= (1.0 - ${o.grain.toFixed(2)} * 0.5) + ${o.grain.toFixed(2)} * grain;
          diffuseColor.rgb *= 0.92 + 0.16 * fine;
          // 4) Ambient occlusion approximation: darken near ground/contact
          float ao = mix(${(1 - o.ao).toFixed(2)}, 1.0, smoothstep(0.0, 1.5, vWorldPos.y));
          diffuseColor.rgb *= ao;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { // 2) Procedural normal mapping: wood/stone grooves via noise gradient
          float e = 0.12;
          vec3 p = vWorldPos * 3.2;
          float n0 = glyFbm(p + vec3(0.0, vWorldPos.y * 2.2, 0.0));
          float nx = glyFbm(p + vec3(e, vWorldPos.y * 2.2, 0.0));
          float nz = glyFbm(p + vec3(0.0, vWorldPos.y * 2.2, e));
          vec3 perturb = normalize(vec3((n0 - nx) * ${o.groove.toFixed(2)}, 0.35, (n0 - nz) * ${o.groove.toFixed(2)}));
          normal = normalize(normal + perturb * 0.55);
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { // 3) Roughness map: wet patches glossy, dry areas matte
          float wet = smoothstep(0.58, 0.78, glyFbm(vWorldPos * 0.55 + 7.0));
          roughnessFactor = mix(roughnessFactor, 0.16, wet * ${o.roughVar.toFixed(2)});
          roughnessFactor = clamp(roughnessFactor + (glyFbm(vWorldPos * 5.0) - 0.5) * 0.25, 0.05, 1.0);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { // 9) Fresnel rim light
          vec3 viewDir = normalize(vViewPosition);
          float fres = pow(1.0 - clamp(dot(normalize(normal), viewDir), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += ${o.rimColor} * fres * ${o.rim.toFixed(2)};
        }`);
  };
  return mat;
}
const timeUniform = { value: 0 };

// ---------------- World building ----------------
let world = null; // { group, keys:[], exitMesh, lanternLights:[], reflector, fogPlanes:[] }
const cellToWorld = (x, y, maze) => new THREE.Vector3(
  (x - maze.cols / 2 + 0.5) * CELL, 0, (y - maze.rows / 2 + 0.5) * CELL);

function makeFloor(maze) {
  const w = maze.cols * CELL, d = maze.rows * CELL;
  const geo = new THREE.PlaneGeometry(w + 30, d + 30, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0x2b3358, roughness: 0.82, metalness: 0.05 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorldPos; uniform float uTime;
        ${NOISE_GLSL}
        float glyCaustic(vec2 p, float t){
          vec2 q = p;
          float c = 0.0;
          for(int i=0;i<3;i++){
            q += vec2(sin(q.y*1.7 + t*0.9), cos(q.x*1.5 - t*0.7)) * 0.35;
            c += 0.5 / (0.6 + abs(sin(q.x*2.2 + q.y*1.8)));
          }
          return pow(clamp(c*0.42, 0.0, 1.0), 2.2);
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec2 cellUV = abs(fract(vWorldPos.xz / ${CELL.toFixed(1)}) - 0.5);
          float edge = smoothstep(0.44, 0.5, max(cellUV.x, cellUV.y));
          float grain = glyFbm(vWorldPos * 2.2);
          diffuseColor.rgb *= 0.78 + 0.44 * grain;
          diffuseColor.rgb *= 1.0 - edge * 0.45; // stone tile grooves + corner AO feel
          float puddle = smoothstep(0.60, 0.76, glyFbm(vWorldPos * 0.42 + 3.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05,0.10,0.22), puddle * 0.85);
          // 8) Water caustics on wet/submerged areas (time-based)
          float ca = glyCaustic(vWorldPos.xz * 1.15, uTime);
          diffuseColor.rgb += vec3(0.35,0.65,0.85) * ca * puddle * 0.55;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        {
          float puddle = smoothstep(0.60, 0.76, glyFbm(vWorldPos * 0.42 + 3.0));
          roughnessFactor = mix(0.88, 0.08, puddle); // glossy puddles, matte dry stone
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float e = 0.1;
          vec3 p = vWorldPos * 3.0;
          float n0 = glyFbm(p);
          float nx = glyFbm(p + vec3(e,0.0,0.0));
          float nz = glyFbm(p + vec3(0.0,0.0,e));
          normal = normalize(normal + vec3((n0-nx)*1.4, 0.0, (n0-nz)*1.4));
        }`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}

function makeWalls(maze) {
  // One box per wall segment, instanced. Wood/stone tint by hash.
  const segs = [];
  maze.cells.forEach((c) => {
    // north wall (dir 0) and west wall (dir 3) per cell + outer south/east edges
    if (c.walls[0]) segs.push({ x: c.x, y: c.y, horiz: true, edge: -1 });
    if (c.walls[3]) segs.push({ x: c.x, y: c.y, horiz: false, edge: -1 });
    if (c.y === maze.rows - 1 && c.walls[2]) segs.push({ x: c.x, y: c.y, horiz: true, edge: 1 });
    if (c.x === maze.cols - 1 && c.walls[1]) segs.push({ x: c.x, y: c.y, horiz: false, edge: 1 });
  });
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = enhanceMaterial(new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.78, metalness: 0.04,
  }), { grain: 0.5, groove: 0.9, roughVar: 0.6, rim: 0.22, ao: 0.62 });
  const inst = new THREE.InstancedMesh(geo, mat, segs.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const wood = new THREE.Color(0x7a5230);
  const stone = new THREE.Color(0x5d6884);
  const tmpC = new THREE.Color();
  segs.forEach((s, i) => {
    const centre = cellToWorld(s.x, s.y, maze);
    const h = 2.15 + ((s.x * 31 + s.y * 17) % 5) * 0.07;
    let pos, scale;
    if (s.horiz) {
      pos = new THREE.Vector3(centre.x, h / 2, centre.z + s.edge * CELL / 2);
      scale = new THREE.Vector3(CELL + 0.34, h, 0.34);
    } else {
      pos = new THREE.Vector3(centre.x + s.edge * CELL / 2, h / 2, centre.z);
      scale = new THREE.Vector3(0.34, h, CELL + 0.34);
    }
    m.compose(pos, q, scale);
    inst.setMatrixAt(i, m);
    const hash = ((s.x * 73856093) ^ (s.y * 19349663) ^ (s.horiz ? 83492791 : 0)) >>> 0;
    tmpC.copy(hash % 3 === 0 ? stone : wood).offsetHSL(0, 0, ((hash % 40) - 20) / 400);
    inst.setColorAt(i, tmpC);
  });
  inst.castShadow = quality !== 'low';
  inst.receiveShadow = true;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  return inst;
}

// Paper lantern with subsurface-scattering approximation:
// wrap lighting + translucency glow so it looks lit from within.
function makeLantern() {
  const group = new THREE.Group();
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.07, 1.7, 8),
    new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 }));
  post.position.y = 0.85;
  post.castShadow = quality !== 'low';
  group.add(post);
  const shadeMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: timeUniform, uColor: { value: new THREE.Color(0xffb45e) } },
    vertexShader: `
      varying vec3 vNormal; varying vec3 vView; varying vec2 vUv;
      void main(){
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor;
      varying vec3 vNormal; varying vec3 vView; varying vec2 vUv;
      void main(){
        // SSS approximation: light wraps around + transmits through thin paper
        float wrap = clamp((dot(vNormal, normalize(vec3(0.4,0.8,0.3))) + 0.85) / 1.85, 0.0, 1.0);
        float fres = pow(1.0 - abs(dot(vNormal, vView)), 2.0);
        float ribs = 0.88 + 0.12 * sin(vUv.x * 62.83);
        float flicker = 0.94 + 0.06 * sin(uTime * 7.0 + vUv.y * 9.0);
        vec3 col = uColor * (0.55 + 1.5 * wrap) * ribs * flicker + uColor * fres * 0.7;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.62, 18, 1, true), shadeMat);
  shade.position.y = 1.85;
  group.add(shade);
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.07, 18),
    new THREE.MeshStandardMaterial({ color: 0x2c2016, roughness: 0.85 }));
  cap.position.y = 2.19;
  group.add(cap);
  return group;
}

function makeExitSign() {
  const group = new THREE.Group();
  const portal = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.09, 14, 42),
    new THREE.MeshStandardMaterial({
      color: 0x0c2b26, emissive: 0x2affd5, emissiveIntensity: 2.6, roughness: 0.3,
    }));
  portal.position.y = 1.15;
  group.add(portal);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.72, 36),
    new THREE.MeshBasicMaterial({ color: 0x1de9c3, transparent: true, opacity: 0.22, side: THREE.DoubleSide }));
  disc.position.y = 1.15;
  group.add(disc);
  // Neon EXIT sign (canvas texture, emissive -> blooms)
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 80;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgba(4,20,18,0.92)'; ctx.fillRect(0, 0, 256, 80);
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = '#2affd5'; ctx.shadowBlur = 22;
  ctx.fillStyle = '#c8fff2';
  ctx.fillText('EXIT', 128, 42);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 0.53),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
  sign.position.y = 2.35;
  group.add(sign);
  const light = new THREE.PointLight(0x2affd5, 14, 9, 1.8);
  light.position.y = 1.4;
  group.add(light);
  group.userData = { portal, disc, sign };
  return group;
}

function makeKey() {
  const group = new THREE.Group();
  const gold = enhanceMaterial(new THREE.MeshStandardMaterial({
    color: 0xffc94d, emissive: 0xa86e00, emissiveIntensity: 0.85,
    roughness: 0.28, metalness: 0.75,
  }), { grain: 0.12, groove: 0.2, rim: 0.6, rimColor: 'vec3(1.0,0.8,0.3)', ao: 0.1 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 12, 28), gold);
  group.add(ring);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 10), gold);
  stem.rotation.z = Math.PI / 2;
  stem.position.x = 0.45;
  group.add(stem);
  [0.58, 0.72].forEach((x) => {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.09), gold);
    tooth.position.set(x, -0.13, 0);
    group.add(tooth);
  });
  group.traverse((o) => { if (o.isMesh) o.castShadow = quality !== 'low'; });
  return group;
}

function contactBlob(radius, opacity) {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: opacity || 0.42, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}

function makePlayer() {
  const group = new THREE.Group();
  const bodyMat = enhanceMaterial(new THREE.MeshStandardMaterial({
    color: 0xffd166, roughness: 0.45, metalness: 0.05,
  }), { grain: 0.15, groove: 0.25, rim: 0.55, rimColor: 'vec3(1.0,0.85,0.45)', ao: 0.25 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 22), bodyMat);
  body.position.y = 0.55;
  body.castShadow = quality !== 'low';
  group.add(body);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x14142a });
  [-0.15, 0.15].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), eyeMat);
    eye.position.set(x, 0.68, 0.38);
    group.add(eye);
  });
  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.11, 12, 26),
    new THREE.MeshStandardMaterial({ color: 0xe14b6a, roughness: 0.7 }));
  scarf.rotation.x = Math.PI / 2.25;
  scarf.position.y = 0.32;
  group.add(scarf);
  const lamp = new THREE.PointLight(0xffd9a0, 10, 8.5, 1.9);
  lamp.position.y = 1.15;
  group.add(lamp);
  group.add(contactBlob(0.46));
  group.userData = { body };
  return group;
}

function makeGhost() {
  const group = new THREE.Group();
  const ghostMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: { uTime: timeUniform, uColor: { value: new THREE.Color(0xdfe8ff) } },
    vertexShader: `
      uniform float uTime;
      varying vec3 vNormal; varying vec3 vView; varying float vY;
      void main(){
        vec3 p = position;
        float wave = sin(atan(p.z, p.x) * 6.0 + uTime * 5.0) * 0.05;
        if (p.y < 0.15) p.y += wave * (0.15 - p.y);
        vY = p.y;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uTime;
      varying vec3 vNormal; varying vec3 vView; varying float vY;
      void main(){
        float fres = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.2);
        float pulse = 0.92 + 0.08 * sin(uTime * 3.2);
        vec3 col = uColor * (0.55 + 0.9 * fres) * pulse + vec3(0.45,0.55,1.0) * fres * 0.8;
        float alpha = clamp(0.62 + 0.38 * fres, 0.0, 0.96) * smoothstep(-0.75, -0.25, vY);
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 30, 24, 0, Math.PI * 2, 0, Math.PI * 0.62), ghostMat);
  head.position.y = 0.95;
  group.add(head);
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.58, 1.05, 30, 6, true), ghostMat);
  skirt.position.y = 0.42;
  group.add(skirt);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x10142e });
  [-0.18, 0.18].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), eyeMat);
    eye.position.set(x, 1.12, 0.46);
    eye.scale.y = 1.45;
    group.add(eye);
  });
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), eyeMat);
  mouth.position.set(0, 0.88, 0.49);
  mouth.scale.y = 1.5;
  group.add(mouth);
  const glow = new THREE.PointLight(0x8fa8ff, 9, 8, 1.9);
  glow.position.y = 1.1;
  group.add(glow);
  group.add(contactBlob(0.52, 0.3));
  return group;
}

function buildWorld(maze, keys, exit, rng) {
  if (world) {
    scene.remove(world.group);
    world.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((mt) => mt.dispose());
    });
  }
  const group = new THREE.Group();
  group.add(makeFloor(maze));
  group.add(makeWalls(maze));

  // Lanterns at spread-out cells (limited point lights for performance)
  const lanternCells = [];
  const shuffled = maze.cells.slice().sort(() => rng() - 0.5);
  for (const c of shuffled) {
    if (lanternCells.length >= Math.min(10, Math.floor(maze.cols * maze.rows / 26))) break;
    if (lanternCells.some((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < 5)) continue;
    lanternCells.push(c);
  }
  const lanternLights = [];
  lanternCells.forEach((c, i) => {
    const lantern = makeLantern();
    const p = cellToWorld(c.x, c.y, maze);
    lantern.position.set(p.x + 0.62, 0, p.z + 0.62);
    group.add(lantern);
    if (i < (quality === 'high' ? 5 : 3)) {
      const light = new THREE.PointLight(0xffa64d, 11, 9.5, 1.9);
      light.position.set(p.x + 0.62, 1.9, p.z + 0.62);
      group.add(light);
      lanternLights.push(light);
    }
  });

  // Planar reflection: water channel plane through the maze centre (quality-gated)
  let reflector = null;
  if (quality !== 'low') {
    try {
      reflector = new Reflector(new THREE.PlaneGeometry(maze.cols * CELL * 0.92, 1.35), {
        clipBias: 0.003,
        textureWidth: quality === 'high' ? 1024 : 512,
        textureHeight: quality === 'high' ? 1024 : 512,
        color: 0x2a3d66,
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.y = 0.035;
      reflector.material.transparent = true;
      reflector.material.opacity = 0.55;
      group.add(reflector);
    } catch (e) { reflector = null; }
  }

  // Volumetric-style fog: layered drifting transparent planes
  const fogPlanes = [];
  if (quality !== 'low') {
    const fogMat = new THREE.MeshBasicMaterial({
      color: 0x8fa3d8, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide,
    });
    for (let i = 0; i < 7; i++) {
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(maze.cols * CELL * 0.9, 2.6), fogMat);
      plane.position.set((rng() - 0.5) * 8, 0.9 + rng() * 0.9, (rng() - 0.5) * maze.rows * CELL * 0.8);
      plane.rotation.y = rng() * Math.PI;
      group.add(plane);
      fogPlanes.push(plane);
    }
  }

  const keyMeshes = keys.map((k) => {
    const mesh = makeKey();
    const p = cellToWorld(k.x, k.y, maze);
    mesh.position.set(p.x, 0.85, p.z);
    group.add(mesh);
    return { ...k, mesh, taken: false };
  });

  const exitMesh = makeExitSign();
  const ep = cellToWorld(exit.x, exit.y, maze);
  exitMesh.position.copy(ep);
  group.add(exitMesh);

  scene.add(group);
  world = { group, keyMeshes, exitMesh, lanternLights, reflector, fogPlanes };
  applyGraphicsToggles();
  return world;
}

// AI-brain overlay objects (path line, heatmap tiles, prediction marker)
const brainGroup = new THREE.Group();
brainGroup.visible = false;
scene.add(brainGroup);
let brainPathLine = null;
let brainHeat = null;
const predictMarker = new THREE.Group();
{
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.06, 10, 32),
    new THREE.MeshBasicMaterial({ color: 0xff5470 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.12;
  predictMarker.add(ring);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 3.2, 10),
    new THREE.MeshBasicMaterial({ color: 0xff5470, transparent: true, opacity: 0.55 }));
  beam.position.y = 1.6;
  predictMarker.add(beam);
}
brainGroup.add(predictMarker);

function updateBrainOverlay() {
  if (!brainGroup.visible || !game.maze) return;
  if (brainPathLine) {
    brainGroup.remove(brainPathLine);
    brainPathLine.geometry.dispose();
    brainPathLine = null;
  }
  if (game.ghostPath && game.ghostPath.length > 1) {
    const pts = game.ghostPath.map((c) => {
      const p = cellToWorld(c.x, c.y, game.maze);
      return new THREE.Vector3(p.x, 0.35, p.z);
    });
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    brainPathLine = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xff5470, linewidth: 2 }));
    brainGroup.add(brainPathLine);
  }
  if (brainHeat) {
    brainGroup.remove(brainHeat);
    brainHeat.geometry.dispose();
    brainHeat = null;
  }
  const maxHeat = Math.max(1, ...game.heat.values());
  const entries = [...game.heat.entries()];
  if (entries.length) {
    const geo = new THREE.PlaneGeometry(CELL * 0.92, CELL * 0.92);
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false });
    brainHeat = new THREE.InstancedMesh(geo, mat, entries.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const one = new THREE.Vector3(1, 1, 1);
    const cool = new THREE.Color(0x2affd5);
    const hot = new THREE.Color(0xff5470);
    const tmp = new THREE.Color();
    entries.forEach(([k, v], i) => {
      const x = k % game.maze.cols, y = Math.floor(k / game.maze.cols);
      const p = cellToWorld(x, y, game.maze);
      m.compose(new THREE.Vector3(p.x, 0.06, p.z), q, one);
      brainHeat.setMatrixAt(i, m);
      tmp.copy(cool).lerp(hot, v / maxHeat);
      brainHeat.setColorAt(i, tmp);
    });
    brainHeat.instanceMatrix.needsUpdate = true;
    if (brainHeat.instanceColor) brainHeat.instanceColor.needsUpdate = true;
    brainGroup.add(brainHeat);
  }
  if (game.predicted) {
    const p = cellToWorld(game.predicted.x, game.predicted.y, game.maze);
    predictMarker.position.set(p.x, 0, p.z);
    predictMarker.visible = true;
  } else {
    predictMarker.visible = false;
  }
}

// ---------------- Game state ----------------
const game = {
  state: 'menu', // menu | playing | paused | levelComplete | gameOver | dailyComplete
  mode: 'levels',
  level: 1,
  score: 0,
  lives: 3,
  time: 0,
  maze: null,
  cfg: null,
  keysTotal: 0,
  keysGot: 0,
  exit: null,
  heat: new Map(),
  ghostPath: null,
  predicted: null,
  strategy: 'chasing you',
  invulnUntil: 0,
  dailySeed: null,
};
const player = { cell: { x: 0, y: 0 }, from: null, to: null, t: 0, dir: 'right', queued: null, pos: new THREE.Vector3() };
const ghost = { cell: { x: 0, y: 0 }, from: null, to: null, t: 0, dir: 'left', pos: new THREE.Vector3(), replanIn: 0 };
const playerMesh = makePlayer();
const ghostMesh = makeGhost();
scene.add(playerMesh);
scene.add(ghostMesh);
playerMesh.visible = false;
ghostMesh.visible = false;

function placeKeysAndExit(maze, cfg, rng) {
  const start = { x: 0, y: 0 };
  const dist = L.distances(maze, start);
  let exit = start, bestD = -1;
  maze.cells.forEach((c) => {
    const d = dist[c.y * maze.cols + c.x];
    if (d > bestD) { bestD = d; exit = { x: c.x, y: c.y }; }
  });
  const sorted = maze.cells.slice().sort(
    (a, b) => dist[b.y * maze.cols + b.x] - dist[a.y * maze.cols + a.x]);
  const keys = [];
  for (const c of sorted) {
    if (keys.length >= cfg.keys) break;
    if (c.x === exit.x && c.y === exit.y) continue;
    if (dist[c.y * maze.cols + c.x] < 6) continue;
    if (keys.some((k) => Math.abs(k.x - c.x) + Math.abs(k.y - c.y) < 5)) continue;
    keys.push({ x: c.x, y: c.y });
  }
  // Fallback if spread filter was too strict on small mazes.
  for (const c of sorted) {
    if (keys.length >= cfg.keys) break;
    if (c.x === exit.x && c.y === exit.y) continue;
    if (keys.some((k) => k.x === c.x && k.y === c.y)) continue;
    keys.push({ x: c.x, y: c.y });
  }
  return { exit, keys };
}

function startLevel(level, mode) {
  game.mode = mode;
  game.level = level;
  const cfg = mode === 'daily' ? L.levelConfig(3) : L.levelConfig(level);
  game.cfg = cfg;
  let seed;
  if (mode === 'daily') {
    const today = new Date();
    game.dailySeed = 'ghost-daily-' + today.getFullYear() + '-' +
      String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    seed = game.dailySeed;
  } else {
    seed = 'ghost-level-' + level + '-' + Math.floor(Math.random() * 1e9);
  }
  const rng = L.makeRng(seed);
  game.maze = L.generateMaze(cfg.cols, cfg.rows, rng);
  const { exit, keys } = placeKeysAndExit(game.maze, cfg, rng);
  game.exit = exit;
  game.keysTotal = keys.length;
  game.keysGot = 0;
  game.heat = new Map();
  buildWorld(game.maze, keys, exit, rng);

  player.cell = { x: 0, y: 0 };
  player.from = player.to = null;
  player.dir = 'right';
  player.queued = null;
  ghost.cell = { x: cfg.cols - 1, y: 0 };
  ghost.from = ghost.to = null;
  ghost.replanIn = 0;
  game.ghostPath = null;
  game.predicted = null;
  game.invulnUntil = performance.now() + 1200;
  playerMesh.visible = true;
  ghostMesh.visible = true;
  syncEntityPositions(0);
  snapCamera();
  updateHUD();
  updateLearnPanel();
}

function startRun(mode) {
  game.score = 0;
  game.lives = 3;
  game.time = 0;
  startLevel(1, mode);
  game.state = 'playing';
  hideOverlay();
  canvas.focus();
  toast(mode === 'daily' ? 'Daily maze — same seed for everyone today. Good luck!' : 'Collect the keys. The ghost is learning…');
}

function entityWorldPos(e) {
  const a = cellToWorld(e.from ? e.from.x : e.cell.x, e.from ? e.from.y : e.cell.y, game.maze);
  if (!e.to) return a;
  const b = cellToWorld(e.to.x, e.to.y, game.maze);
  return a.lerp(b, Math.min(1, e.t));
}
function syncEntityPositions(elapsed) {
  player.pos.copy(entityWorldPos(player));
  ghost.pos.copy(entityWorldPos(ghost));
  const bob = reducedMotion ? 0 : Math.sin(elapsed * 2.4) * 0.07;
  playerMesh.position.set(player.pos.x, 0, player.pos.z);
  const dirAngle = { right: Math.PI / 2, left: -Math.PI / 2, down: 0, up: Math.PI }[player.dir];
  playerMesh.rotation.y += ((dirAngle - playerMesh.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * 0.25;
  const invuln = performance.now() < game.invulnUntil;
  playerMesh.visible = !invuln || Math.floor(performance.now() / 140) % 2 === 0;
  ghostMesh.position.set(ghost.pos.x, 0.12 + bob, ghost.pos.z);
  const gAngle = { right: Math.PI / 2, left: -Math.PI / 2, down: 0, up: Math.PI }[ghost.dir];
  ghostMesh.rotation.y += ((gAngle - ghostMesh.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * 0.18;
}

function tryStartPlayerMove() {
  if (player.to) return;
  const order = [player.queued, player.dir].filter(Boolean);
  for (const dir of order) {
    if (L.canMove(game.maze, player.cell.x, player.cell.y, dir)) {
      const d = L.DIR_BY_NAME[dir];
      player.from = { ...player.cell };
      player.to = { x: player.cell.x + d.dx, y: player.cell.y + d.dy };
      player.t = 0;
      player.prevDir = player.dir;
      player.dir = dir;
      return;
    }
  }
}

function onPlayerArrive() {
  const cell = player.cell;
  const k = cell.y * game.maze.cols + cell.x;
  game.heat.set(k, (game.heat.get(k) || 0) + 1);
  learner.observeMove(player.prevDir, player.dir, cell, game.maze);
  if (learner.model.observations % 12 === 0) {
    store.set('gly-learner', learner.serialize());
    updateLearnPanel();
  }
  // Keys
  world.keyMeshes.forEach((km) => {
    if (!km.taken && km.x === cell.x && km.y === cell.y) {
      km.taken = true;
      km.mesh.visible = false;
      game.keysGot++;
      game.score += 100;
      sfx.key();
      toast(game.keysGot >= game.keysTotal ? 'All keys! The exit is open — run!' : `Key ${game.keysGot}/${game.keysTotal} collected`);
      updateHUD();
    }
  });
  // Exit
  if (game.keysGot >= game.keysTotal && cell.x === game.exit.x && cell.y === game.exit.y) {
    completeLevel();
  }
}

function ghostGoalCell() {
  const goal = game.keysGot >= game.keysTotal
    ? game.exit
    : (world.keyMeshes.find((k) => !k.taken) || game.exit);
  return { x: goal.x, y: goal.y };
}

function replanGhost() {
  const rng = Math.random;
  const useIntercept = rng() < game.cfg.interceptChance * (0.35 + learner.confidence());
  let target = { ...player.cell };
  game.predicted = null;
  if (useIntercept) {
    const pred = learner.predict(game.maze, player.cell, player.dir,
      game.cfg.predictSteps, ghostGoalCell());
    if (pred.length) {
      target = pred[pred.length - 1];
      game.predicted = target;
      game.strategy = 'intercepting your predicted route';
    }
  }
  if (!game.predicted) game.strategy = 'chasing you';
  const path = L.aStar(game.maze, ghost.cell, target);
  game.ghostPath = path && path.length > 1 ? path : L.aStar(game.maze, ghost.cell, player.cell);
  $('statStrategy').textContent = game.strategy;
}

function tryStartGhostMove() {
  if (ghost.to) return;
  if (!game.ghostPath || game.ghostPath.length < 2) { replanGhost(); }
  if (game.ghostPath && game.ghostPath.length > 1) {
    const next = game.ghostPath[1];
    // Path may be stale if ghost already moved; validate adjacency.
    if (Math.abs(next.x - ghost.cell.x) + Math.abs(next.y - ghost.cell.y) !== 1) {
      replanGhost();
      if (!game.ghostPath || game.ghostPath.length < 2) return;
    }
    const step = game.ghostPath[1];
    const d = L.DIRS.find((dd) => dd.dx === step.x - ghost.cell.x && dd.dy === step.y - ghost.cell.y);
    if (d && L.canMove(game.maze, ghost.cell.x, ghost.cell.y, d.name)) {
      ghost.from = { ...ghost.cell };
      ghost.to = { x: step.x, y: step.y };
      ghost.t = 0;
      ghost.dir = d.name;
      game.ghostPath = game.ghostPath.slice(1);
    }
  }
}

function caught() {
  if (performance.now() < game.invulnUntil || game.state !== 'playing') return;
  game.lives--;
  sfx.caught();
  updateHUD();
  if (game.lives <= 0) {
    gameOver();
    return;
  }
  toast(`Caught! ${game.lives} ${game.lives === 1 ? 'life' : 'lives'} left. It predicted you…`);
  player.cell = { x: 0, y: 0 };
  player.from = player.to = null;
  player.queued = null;
  ghost.cell = { x: game.cfg.cols - 1, y: 0 };
  ghost.from = ghost.to = null;
  game.ghostPath = null;
  game.invulnUntil = performance.now() + 2200;
  syncEntityPositions(0);
  snapCamera();
}

function completeLevel() {
  const timeBonus = Math.max(0, 300 - Math.floor(game.time) * 2);
  game.score += 250 + timeBonus;
  sfx.win();
  store.set('gly-learner', learner.serialize());
  if (game.score > best.score) {
    best = { score: game.score, level: game.level };
    store.set('gly-best', best);
  }
  updateHUD();
  if (game.mode === 'daily') {
    game.state = 'dailyComplete';
    showOverlay('Daily maze cleared! 🏆',
      `Score ${game.score} · Time ${formatTime(game.time)} · Ghost learning ${learner.learningPercent()}%. ` +
      'Copy your score and challenge a friend — same maze for everyone today.',
      [{ label: '📋 Copy score', action: shareScore },
       { label: '▶ Play levels', action: () => startRun('levels') }]);
  } else {
    game.state = 'levelComplete';
    game.lives = Math.min(3, game.lives + 1);
    showOverlay(`Level ${game.level} cleared! 🎉`,
      `Score ${game.score} (time bonus +${timeBonus}) · Ghost learning ${learner.learningPercent()}% — ` +
      `it knows your favourite turn is “${learner.favouriteTurn()}”. Next maze is bigger, and it predicts further ahead.`,
      [{ label: `▶ Level ${game.level + 1}`, action: () => {
          startLevel(game.level + 1, 'levels');
          game.state = 'playing';
          hideOverlay();
        } },
       { label: '📋 Copy score', action: shareScore }]);
  }
}

function gameOver() {
  game.state = 'gameOver';
  store.set('gly-learner', learner.serialize());
  if (game.score > best.score) {
    best = { score: game.score, level: game.level };
    store.set('gly-best', best);
  }
  updateHUD();
  showOverlay('The ghost learned you 👻',
    `You reached level ${game.level} with score ${game.score}. ` +
    `Ghost learning: ${learner.learningPercent()}% — favourite turn “${learner.favouriteTurn()}”, ` +
    `most-visited area ${learner.favouriteZone()}. Change your habits next run, or reset its memory.`,
    [{ label: '▶ Try again', action: () => startRun(game.mode) },
     { label: '📋 Copy score', action: shareScore }]);
}

// ---------------- HUD / overlay / panels ----------------
function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return m + ':' + String(sec).padStart(2, '0');
}
function updateHUD() {
  $('hudMode').textContent = game.mode === 'daily' ? 'Daily' : 'Levels';
  $('hudLevel').textContent = game.mode === 'daily' ? '—' : game.level;
  $('hudScore').textContent = game.score;
  $('hudKeys').textContent = game.keysGot + '/' + game.keysTotal;
  $('hudLives').textContent = '❤️'.repeat(Math.max(0, game.lives)) || '—';
  $('hudLives').setAttribute('aria-label', game.lives + ' lives');
  $('hudTime').textContent = formatTime(game.time);
  $('hudBest').textContent = best.score;
}
function learnMessage(pct) {
  if (pct < 8) return 'the ghost knows nothing about you yet.';
  if (pct < 25) return 'it is noticing your turns…';
  if (pct < 50) return 'it has a feel for your routes. Vary them!';
  if (pct < 75) return 'it predicts you well. Break your habits!';
  return 'it knows you. Change everything — or reset its memory.';
}
function updateLearnPanel() {
  const pct = learner.learningPercent();
  $('learnFill').style.width = pct + '%';
  $('learnPct').textContent = pct + '%';
  $('learnText').textContent = learnMessage(pct);
  $('statTurn').textContent = learner.model.observations > 4 ? learner.favouriteTurn() : '—';
  $('statZone').textContent = learner.model.observations > 4 ? learner.favouriteZone() : '—';
  $('statMoves').textContent = learner.model.observations;
}
let toastTimer = null;
function toast(msg) {
  $('toast').textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 4200);
}
function showOverlay(title, text, actions) {
  $('overlayTitle').textContent = title;
  $('overlayText').textContent = text;
  const box = document.querySelector('.overlay-actions');
  box.innerHTML = '';
  (actions || []).forEach((a) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn' + (box.children.length === 0 ? ' btn-primary' : '');
    b.textContent = a.label;
    b.addEventListener('click', a.action);
    box.appendChild(b);
  });
  $('overlay').classList.remove('hidden');
}
function hideOverlay() { $('overlay').classList.add('hidden'); }

async function shareScore() {
  const where = game.mode === 'daily'
    ? `daily maze ${game.dailySeed.replace('ghost-daily-', '')}`
    : `level ${game.level}`;
  const text = `👻 Ghost Learns You — score ${game.score} on ${where}, ` +
    `time ${formatTime(game.time)}, ghost learning ${learner.learningPercent()}%. ` +
    `Can you outsmart a ghost that learns your habits? https://navjot07x-dev.github.io/ghost-learns-you/`;
  try {
    await navigator.clipboard.writeText(text);
    toast('Score copied — paste it anywhere to challenge a friend!');
  } catch (e) {
    toast(text);
  }
}

// ---------------- Input ----------------
const KEY_DIRS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
window.addEventListener('keydown', (e) => {
  if (KEY_DIRS[e.code]) {
    e.preventDefault();
    player.queued = KEY_DIRS[e.code];
    if (game.state === 'playing') tryStartPlayerMove();
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    togglePause();
  } else if (e.code === 'Space' && game.state === 'menu') {
    e.preventDefault();
    startRun('levels');
  }
});
document.querySelectorAll('.dpad button').forEach((btn) => {
  const set = (e) => {
    e.preventDefault();
    player.queued = btn.dataset.dir;
    if (game.state === 'playing') tryStartPlayerMove();
  };
  btn.addEventListener('pointerdown', set);
  btn.addEventListener('click', set);
});
let touchStart = null;
canvas.addEventListener('touchstart', (e) => {
  touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  if (!touchStart) return;
  const dx = e.touches[0].clientX - touchStart.x;
  const dy = e.touches[0].clientY - touchStart.y;
  if (Math.hypot(dx, dy) < 24) return;
  player.queued = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  if (game.state === 'playing') tryStartPlayerMove();
  touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  e.preventDefault();
}, { passive: false });

function togglePause() {
  if (game.state === 'playing') {
    game.state = 'paused';
    $('btnPause').textContent = '▶ Resume';
    $('btnPause').setAttribute('aria-pressed', 'true');
    showOverlay('Paused ⏸', 'The ghost waits. It is patient. It is learning.',
      [{ label: '▶ Resume', action: togglePause },
       { label: '↻ Restart level', action: () => { startLevel(game.level, game.mode); game.state = 'playing'; hideOverlay(); } }]);
  } else if (game.state === 'paused') {
    game.state = 'playing';
    $('btnPause').textContent = '⏸ Pause';
    $('btnPause').setAttribute('aria-pressed', 'false');
    hideOverlay();
    canvas.focus();
  }
}
$('btnPlay').addEventListener('click', () => startRun('levels'));
$('btnDaily').addEventListener('click', () => startRun('daily'));
$('btnPause').addEventListener('click', togglePause);
$('btnRestart').addEventListener('click', () => {
  if (!game.maze) { startRun('levels'); return; }
  startLevel(game.level, game.mode);
  game.state = 'playing';
  hideOverlay();
  canvas.focus();
});
$('btnShare').addEventListener('click', shareScore);
$('btnMute').addEventListener('click', () => {
  muted = !muted;
  store.set('gly-muted', muted);
  $('btnMute').textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
  $('btnMute').setAttribute('aria-pressed', String(muted));
});
$('chkBrain').addEventListener('change', (e) => {
  brainGroup.visible = e.target.checked;
  if (brainGroup.visible) updateBrainOverlay();
});
$('btnResetLearn').addEventListener('click', () => {
  learner.reset();
  store.set('gly-learner', learner.serialize());
  updateLearnPanel();
  toast('Ghost memory wiped. It knows nothing about you… for now.');
});

// ---------------- Graphics quality / toggles ----------------
function applyGraphicsToggles() {
  const bloomOn = $('chkBloom').checked && quality !== 'low';
  if (bloomPass) bloomPass.enabled = bloomOn;
  if (world && world.reflector) world.reflector.visible = $('chkReflect').checked && quality !== 'low';
  const shadowsOn = $('chkShadows').checked && quality !== 'low';
  renderer.shadowMap.enabled = shadowsOn;
  moon.castShadow = shadowsOn;
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  scene.fog.density = $('chkFog').checked ? (quality === 'low' ? 0.008 : 0.016) : 0.0;
  if (world) world.fogPlanes.forEach((p) => { p.visible = $('chkFog').checked; });
}
['chkBloom', 'chkReflect', 'chkShadows', 'chkFog'].forEach((id) =>
  $(id).addEventListener('change', applyGraphicsToggles));
$('selQuality').value = qualityPref;
$('selQuality').addEventListener('change', (e) => {
  qualityPref = e.target.value;
  store.set('gly-quality', qualityPref);
  toast('Graphics quality saved — reload the page to apply fully.');
});

function resize() {
  const wrap = canvas.parentElement;
  const w = Math.min(wrap.clientWidth, 980);
  const h = Math.round(w * 0.78);
  const dpr = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (composer) composer.setSize(w, h);
}
window.addEventListener('resize', resize);

// ---------------- Minimap ----------------
const minimap = $('minimap');
const mmCtx = minimap.getContext('2d');
function drawMinimap() {
  if (!game.maze) return;
  const { cols, rows } = game.maze;
  const cw = minimap.width / cols, ch = minimap.height / rows;
  mmCtx.fillStyle = 'rgba(10,13,30,0.92)';
  mmCtx.fillRect(0, 0, minimap.width, minimap.height);
  mmCtx.strokeStyle = 'rgba(140,155,220,0.75)';
  mmCtx.lineWidth = 1.4;
  mmCtx.beginPath();
  game.maze.cells.forEach((c) => {
    const x = c.x * cw, y = c.y * ch;
    if (c.walls[0]) { mmCtx.moveTo(x, y); mmCtx.lineTo(x + cw, y); }
    if (c.walls[3]) { mmCtx.moveTo(x, y); mmCtx.lineTo(x, y + ch); }
    if (c.y === rows - 1 && c.walls[2]) { mmCtx.moveTo(x, y + ch); mmCtx.lineTo(x + cw, y + ch); }
    if (c.x === cols - 1 && c.walls[1]) { mmCtx.moveTo(x + cw, y); mmCtx.lineTo(x + cw, y + ch); }
  });
  mmCtx.stroke();
  const dot = (cx, cy, color, r) => {
    mmCtx.fillStyle = color;
    mmCtx.beginPath();
    mmCtx.arc((cx + 0.5) * cw, (cy + 0.5) * ch, r, 0, Math.PI * 2);
    mmCtx.fill();
  };
  world.keyMeshes.forEach((k) => { if (!k.taken) dot(k.x, k.y, '#ffd166', 3.2); });
  dot(game.exit.x, game.exit.y, '#2affd5', 4);
  if (brainGroup.visible && game.predicted) dot(game.predicted.x, game.predicted.y, '#ff5470', 3);
  dot(ghost.cell.x, ghost.cell.y, '#dfe8ff', 3.6);
  dot(player.cell.x, player.cell.y, '#ffd166', 3.6);
}

// ---------------- Camera ----------------
const camTarget = new THREE.Vector3();
function snapCamera() {
  camTarget.copy(player.pos);
  camera.position.set(player.pos.x, 19, player.pos.z + 11.5);
  camera.lookAt(player.pos.x, 0, player.pos.z - 1.2);
}
function updateCamera(dt) {
  camTarget.lerp(player.pos, 1 - Math.pow(0.0015, dt));
  const desired = new THREE.Vector3(camTarget.x, 19, camTarget.z + 11.5);
  camera.position.lerp(desired, 1 - Math.pow(0.0015, dt));
  camera.lookAt(camTarget.x, 0, camTarget.z - 1.2);
  moon.position.set(camTarget.x + 14, 26, camTarget.z + 8);
  moon.target.position.copy(camTarget);
}

// ---------------- Main loop ----------------
let lastTs = performance.now();
let brainTimer = 0;
let nearTimer = 0;
function stepEntity(e, speed, dt, onArrive) {
  if (!e.to) return;
  e.t += dt * speed;
  while (e.to && e.t >= 1) {
    e.cell = { ...e.to };
    e.from = null;
    e.to = null;
    const carry = e.t - 1;
    e.t = 0;
    if (onArrive) onArrive();
    if (game.state !== 'playing') return;
    if (e === player) tryStartPlayerMove();
    else tryStartGhostMove();
    if (e.to) e.t = carry;
  }
}
function animate(ts) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  const elapsed = ts / 1000;
  timeUniform.value = reducedMotion ? 0 : elapsed;

  if (game.state === 'playing') {
    game.time += dt;
    if (Math.floor(game.time * 4) !== Math.floor((game.time - dt) * 4)) updateHUD();
    tryStartPlayerMove();
    stepEntity(player, game.cfg.playerSpeed, dt, onPlayerArrive);
    ghost.replanIn -= dt * 1000;
    if (ghost.replanIn <= 0) {
      replanGhost();
      ghost.replanIn = game.cfg.ghostThinkMs;
    }
    tryStartGhostMove();
    stepEntity(ghost, game.cfg.ghostSpeed, dt, null);
    syncEntityPositions(elapsed);
    // Catch check (world distance)
    const dist = player.pos.distanceTo(ghost.pos);
    if (dist < 0.72) caught();
    nearTimer -= dt;
    if (dist < 4.2 && nearTimer <= 0) { sfx.ghostNear(); nearTimer = 0.9; }
    brainTimer -= dt;
    if (brainGroup.visible && brainTimer <= 0) { updateBrainOverlay(); brainTimer = 0.25; }
  } else {
    syncEntityPositions(elapsed);
  }

  // Ambient animation
  if (world) {
    world.keyMeshes.forEach((km, i) => {
      if (km.taken) return;
      if (!reducedMotion) {
        km.mesh.rotation.y = elapsed * 2.2 + i;
        km.mesh.position.y = 0.85 + Math.sin(elapsed * 3 + i * 1.7) * 0.1;
      }
    });
    const ex = world.exitMesh.userData;
    if (ex && !reducedMotion) {
      ex.portal.rotation.z = elapsed * 0.7;
      ex.disc.material.opacity = 0.16 + 0.1 * Math.sin(elapsed * 2.6);
      ex.sign.position.y = 2.35 + Math.sin(elapsed * 1.8) * 0.06;
    }
    if (!reducedMotion) {
      world.fogPlanes.forEach((p, i) => {
        p.position.x += Math.sin(elapsed * 0.12 + i * 2.1) * dt * 0.35;
      });
      if (predictMarker.visible) {
        const s = 1 + Math.sin(elapsed * 6) * 0.14;
        predictMarker.scale.set(s, 1, s);
      }
    }
  }

  updateCamera(dt);
  drawMinimap();
  if (composer && bloomPass && bloomPass.enabled) composer.render();
  else renderer.render(scene, camera);
}

// ---------------- Init: preview maze behind menu ----------------
$('btnMute').textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
startLevel(1, 'levels');
game.state = 'menu';
resize();
updateHUD();
updateLearnPanel();
requestAnimationFrame(animate);
