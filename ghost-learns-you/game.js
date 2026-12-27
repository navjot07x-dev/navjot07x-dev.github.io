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
scene.background = new THREE.Color(0x101c3f);
scene.fog = new THREE.FogExp2(0x1b2a52, 0.0085); // gentle distance fog (sprites add volume)

const camera = new THREE.PerspectiveCamera(48, 720 / 560, 0.1, 220);
camera.position.set(0, 11.5, 10);

const hemi = new THREE.HemisphereLight(0xa9bfff, 0x1e3228, 0.82);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xcdd9ff, 1.55);
moon.castShadow = quality !== 'low';
moon.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
moon.shadow.camera.left = -22; moon.shadow.camera.right = 22;
moon.shadow.camera.top = 22; moon.shadow.camera.bottom = -22;
moon.shadow.camera.far = 80;
moon.shadow.bias = -0.0006;
moon.shadow.radius = 4; // PCF soft
scene.add(moon); scene.add(moon.target);
const ambient = new THREE.AmbientLight(0x8899cc, 0.38);
scene.add(ambient);

// Post-processing: emissive bloom (quality-gated)
let composer = null, bloomPass = null;
function setupComposer() {
  if (composer) {
    composer.passes.forEach((pass) => { if (pass.dispose) pass.dispose(); });
    if (composer.renderTarget1) composer.renderTarget1.dispose();
    if (composer.renderTarget2) composer.renderTarget2.dispose();
  }
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(size, 0.42, 0.5, 0.92); // subtle: neon/lanterns only, no blowout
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

// Sky: gradient dome + moon + stars so the horizon is never empty void
{
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: timeUniform },
    vertexShader: `varying vec3 vPos; void main(){ vPos = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vPos;
      void main(){
        float h = clamp(normalize(vPos).y, -0.12, 1.0);
        vec3 horizon = vec3(0.16,0.28,0.42);
        vec3 mid = vec3(0.07,0.13,0.32);
        vec3 zenith = vec3(0.02,0.04,0.16);
        vec3 col = mix(horizon, mid, smoothstep(0.0,0.28,h));
        col = mix(col, zenith, smoothstep(0.25,0.85,h));
        col += vec3(0.20,0.10,0.02) * pow(max(0.0,1.0-abs(h-0.02)*5.0),2.0); // warm horizon glow
        gl_FragColor = vec4(col,1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 16), skyMat);
  sky.renderOrder = -10;
  scene.add(sky);
  // Moon disc + halo, high north-east so it is in frame looking over the maze
  const moonCv = document.createElement('canvas'); moonCv.width = moonCv.height = 256;
  const mctx2 = moonCv.getContext('2d');
  const mg = mctx2.createRadialGradient(128,128,30,128,128,128);
  mg.addColorStop(0,'rgba(255,248,220,1)'); mg.addColorStop(0.28,'rgba(255,240,200,0.95)');
  mg.addColorStop(0.34,'rgba(220,225,255,0.35)'); mg.addColorStop(1,'rgba(200,210,255,0)');
  mctx2.fillStyle = mg; mctx2.fillRect(0,0,256,256);
  mctx2.fillStyle = 'rgba(210,200,170,0.5)';
  [[108,108,16],[148,140,11],[124,158,8]].forEach(([x,y,r])=>{mctx2.beginPath();mctx2.arc(x,y,r,0,7);mctx2.fill();});
  const moonSpr = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(moonCv), transparent: true, depthWrite: false, fog: false }));
  moonSpr.scale.set(34,34,1);
  moonSpr.position.set(38, 44, -95);
  scene.add(moonSpr);
  // Stars
  const starN = 700, starPos = new Float32Array(starN*3);
  for (let i=0;i<starN;i++){
    const th = Math.random()*Math.PI*2, ph = Math.acos(Math.random()*0.92);
    const r = 140;
    starPos[i*3] = r*Math.sin(ph)*Math.cos(th);
    starPos[i*3+1] = r*Math.cos(ph)+4;
    starPos[i*3+2] = r*Math.sin(ph)*Math.sin(th);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos,3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color:0xdfe8ff,size:0.55,sizeAttenuation:true,transparent:true,opacity:0.85,fog:false,depthWrite:false}));
  scene.add(stars);
}


// ---------------- World building ----------------
let world = null; // { group, keys:[], exitMesh, lanternLights:[], reflector, fogPlanes:[] }
const cellToWorld = (x, y, maze) => new THREE.Vector3(
  (x - maze.cols / 2 + 0.5) * CELL, 0, (y - maze.rows / 2 + 0.5) * CELL);

function makeFloor(maze) {
  const w = maze.cols * CELL, d = maze.rows * CELL;
  const geo = new THREE.PlaneGeometry(w + 4, d + 4, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0x36434f, roughness: 0.9, metalness: 0.04 });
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
          float edge = smoothstep(0.46, 0.5, max(cellUV.x, cellUV.y));
          float grain = glyFbm(vWorldPos * 2.2);
          vec2 cellId = floor(vWorldPos.xz / ${CELL.toFixed(1)});
          float cellHash = glyHash(vec3(cellId, 4.7));
          diffuseColor.rgb *= 0.82 + 0.36 * cellHash; // per-stone tint variation
          diffuseColor.rgb *= 0.88 + 0.24 * grain;
          float moss = smoothstep(0.55, 0.8, glyFbm(vWorldPos * 0.9 + 11.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16,0.30,0.20), moss * 0.45);
          diffuseColor.rgb *= 1.0 - edge * 0.34; // stone joints + corner AO feel
          float puddle = smoothstep(0.70, 0.86, glyFbm(vWorldPos * 0.42 + 3.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08,0.20,0.30), puddle * 0.8);
          // 8) Water caustics on wet/submerged areas (time-based)
          float ca = glyCaustic(vWorldPos.xz * 1.15, uTime);
          diffuseColor.rgb += vec3(0.35,0.65,0.85) * ca * puddle * 0.32;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        {
          float puddle = smoothstep(0.68, 0.84, glyFbm(vWorldPos * 0.42 + 3.0));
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
  // Plain dark outer ground so the maze sits in a night garden, not a smear
  const outer = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({ color: 0x1d3328, roughness: 1 }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.04;
  outer.receiveShadow = true;
  const group = new THREE.Group();
  group.add(outer); group.add(mesh);
  return group;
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
  const capMat = enhanceMaterial(new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.62, metalness: 0.05,
  }), { grain: 0.3, groove: 0.5, roughVar: 0.4, rim: 0.3, ao: 0.25 });
  const caps = new THREE.InstancedMesh(geo, capMat, segs.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const wood = new THREE.Color(0x7c4c26);
  const stone = new THREE.Color(0x5b687e);
  const capWood = new THREE.Color(0x96622f);
  const capStone = new THREE.Color(0x8494b0);
  const tmpC = new THREE.Color();
  segs.forEach((s, i) => {
    const centre = cellToWorld(s.x, s.y, maze);
    const h = 1.22 + ((s.x * 31 + s.y * 17) % 5) * 0.045; // low walls: characters stay visible
    let pos, scale;
    if (s.horiz) {
      pos = new THREE.Vector3(centre.x, h / 2, centre.z + s.edge * CELL / 2);
      scale = new THREE.Vector3(CELL + 0.30, h, 0.30);
    } else {
      pos = new THREE.Vector3(centre.x + s.edge * CELL / 2, h / 2, centre.z);
      scale = new THREE.Vector3(0.30, h, CELL + 0.30);
    }
    m.compose(pos, q, scale);
    inst.setMatrixAt(i, m);
    const hash = ((s.x * 73856093) ^ (s.y * 19349663) ^ (s.horiz ? 83492791 : 0)) >>> 0;
    const isStone = hash % 3 === 0;
    tmpC.copy(isStone ? stone : wood).offsetHSL(0, 0, ((hash % 40) - 20) / 400);
    inst.setColorAt(i, tmpC);
    // Lighter trim cap along the wall top so the maze reads clearly from above
    const capScale = s.horiz
      ? new THREE.Vector3(CELL + 0.34, 0.10, 0.38)
      : new THREE.Vector3(0.38, 0.10, CELL + 0.34);
    m.compose(new THREE.Vector3(pos.x, h + 0.055, pos.z), q, capScale);
    caps.setMatrixAt(i, m);
    caps.setColorAt(i, isStone ? capStone : capWood);
  });
  inst.castShadow = quality !== 'low';
  inst.receiveShadow = true;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  caps.castShadow = quality !== 'low';
  caps.receiveShadow = true;
  caps.instanceMatrix.needsUpdate = true;
  if (caps.instanceColor) caps.instanceColor.needsUpdate = true;
  const group = new THREE.Group();
  group.add(inst); group.add(caps);
  // Corner posts where walls meet — lantern-maze timber framing
  const postPts = new Map();
  segs.forEach((s) => {
    const c = cellToWorld(s.x, s.y, maze);
    const ends = s.horiz
      ? [[c.x - CELL / 2, c.z + s.edge * CELL / 2], [c.x + CELL / 2, c.z + s.edge * CELL / 2]]
      : [[c.x + s.edge * CELL / 2, c.z - CELL / 2], [c.x + s.edge * CELL / 2, c.z + CELL / 2]];
    ends.forEach(([px, pz]) => {
      const k = px.toFixed(2) + ',' + pz.toFixed(2);
      postPts.set(k, (postPts.get(k) || 0) + 1);
    });
  });
  const postList = [...postPts.entries()].filter(([, n]) => n >= 2)
    .map(([k]) => k.split(',').map(Number));
  if (postList.length) {
    const postGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.52, 10);
    const postMat = enhanceMaterial(new THREE.MeshStandardMaterial({
      color: 0x6e4a2a, roughness: 0.8,
    }), { grain: 0.4, groove: 0.7, rim: 0.25, ao: 0.5 });
    const posts = new THREE.InstancedMesh(postGeo, postMat, postList.length);
    const ballGeo = new THREE.SphereGeometry(0.17, 12, 10);
    const balls = new THREE.InstancedMesh(ballGeo, capMat, postList.length);
    postList.forEach(([px, pz], i) => {
      m.compose(new THREE.Vector3(px, 0.76, pz), q, new THREE.Vector3(1, 1, 1));
      posts.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(px, 1.58, pz), q, new THREE.Vector3(1, 0.82, 1));
      balls.setMatrixAt(i, m);
      balls.setColorAt(i, capWood);
    });
    posts.castShadow = quality !== 'low';
    posts.receiveShadow = true;
    posts.instanceMatrix.needsUpdate = true;
    balls.instanceMatrix.needsUpdate = true;
    if (balls.instanceColor) balls.instanceColor.needsUpdate = true;
    group.add(posts); group.add(balls);
  }
  return group;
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
    uniforms: { uTime: timeUniform, uColor: { value: new THREE.Color(0xff9a3d) } },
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
        vec3 col = uColor * (0.55 + 0.95 * wrap) * ribs * flicker + uColor * fres * 0.4;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.62, 18, 1, true), shadeMat);
  shade.position.y = 1.85;
  group.add(shade);
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 0.26, 18),
    new THREE.MeshStandardMaterial({ color: 0x9a4a2e, roughness: 0.8 }));
  cap.position.y = 2.28;
  group.add(cap);
  return group;
}

function makeExitSign() {
  const group = new THREE.Group();
  const portal = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.09, 14, 42),
    new THREE.MeshStandardMaterial({
      color: 0x0c2b26, emissive: 0x2affd5, emissiveIntensity: 1.7, roughness: 0.3,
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
  sign.position.y = 2.15;
  group.add(sign);
  const light = new THREE.PointLight(0x2affd5, 6.5, 8, 1.8);
  light.position.y = 1.4;
  group.add(light);
  group.userData = { portal, disc, sign };
  return group;
}

function makeKey() {
  const group = new THREE.Group();
  const gold = enhanceMaterial(new THREE.MeshStandardMaterial({
    color: 0xffd166, emissive: 0xc47f00, emissiveIntensity: 1.35,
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

// ---------------- Characters ----------------
// Proper procedural chibi characters (no external models/textures).
// Player: little explorer with face, hair + cap, hoodie, backpack, arms/hands,
// legs/shoes, and a swinging paper lantern (SSS-approx shade + point light).
// Ghost: sheet ghost with wavy tail, expressive face, reaching arms/claws,
// fresnel translucent body, inner core, wisps. Animated by animateCharacters().
const charGeo = {
  sphere: new THREE.SphereGeometry(1, 24, 18),
  sphereLow: new THREE.SphereGeometry(1, 14, 10),
  box: new THREE.BoxGeometry(1, 1, 1),
  capsule: new THREE.CapsuleGeometry(1, 1, 6, 14),
  cone: new THREE.ConeGeometry(1, 1, 14),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 18),
};
function charMat(color, opts) {
  const o = opts || {};
  return enhanceMaterial(new THREE.MeshStandardMaterial({
    color, roughness: o.roughness != null ? o.roughness : 0.62,
    metalness: o.metalness || 0.02,
    emissive: o.emissive || 0x000000, emissiveIntensity: o.emissiveIntensity || 0,
    transparent: !!o.transparent, opacity: o.opacity != null ? o.opacity : 1,
  }), { grain: 0.14, groove: 0.22, roughVar: 0.3, rim: o.rim != null ? o.rim : 0.4,
       rimColor: o.rimColor || 'vec3(1.0,0.85,0.55)', ao: 0.22 });
}
function part(parent, geo, mat, x, y, z, sx, sy, sz) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  const s = sx == null ? 1 : sx;
  m.scale.set(s, sy == null ? s : sy, sz == null ? s : sz);
  m.castShadow = quality !== 'low';
  parent.add(m);
  return m;
}
// Paper-lantern shade material (SSS approximation, same as world lanterns)
function lanternShadeMaterial(colorHex) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: timeUniform, uColor: { value: new THREE.Color(colorHex) } },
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
        float wrap = clamp((dot(vNormal, normalize(vec3(0.4,0.8,0.3))) + 0.85) / 1.85, 0.0, 1.0);
        float fres = pow(1.0 - abs(dot(vNormal, vView)), 2.0);
        float ribs = 0.86 + 0.14 * sin(vUv.x * 62.83);
        float flicker = 0.93 + 0.07 * sin(uTime * 8.0 + vUv.y * 9.0);
        vec3 col = uColor * (0.45 + 0.95 * wrap) * ribs * flicker + uColor * fres * 0.4;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

function makePlayer() {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  rig.scale.setScalar(1.0);
  group.add(rig);

  const skin = charMat(0xf2b98a, { roughness: 0.55 });
  const hairM = charMat(0x3a2417, { roughness: 0.8 });
  const capM = charMat(0xe4572e, { roughness: 0.6 });
  const jacket = charMat(0x1f8a8c, { roughness: 0.58, rimColor: 'vec3(0.45,0.95,0.9)' });
  const jacketDark = charMat(0x176b6e, { roughness: 0.62 });
  const cream = charMat(0xfff1d6, { roughness: 0.7 });
  const coral = charMat(0xe14b6a, { roughness: 0.68 });
  const pants = charMat(0x2c3a67, { roughness: 0.72 });
  const shoeM = charMat(0xd64550, { roughness: 0.5 });
  const packM = charMat(0x8a5a33, { roughness: 0.78 });
  const packDark = charMat(0x6e4525, { roughness: 0.82 });
  const gold = charMat(0xffc94d, { roughness: 0.3, metalness: 0.7, emissive: 0x7a5200, emissiveIntensity: 0.5 });
  const darkM = new THREE.MeshBasicMaterial({ color: 0x17142b });
  const whiteM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheekM = charMat(0xff9d9d, { roughness: 0.9, transparent: true, opacity: 0.85 });

  // Torso: hoodie/jacket with colour blocking, zipper, belt, scarf
  const torso = part(rig, charGeo.capsule, jacket, 0, 0.86, 0, 0.31, 0.34, 0.27);
  part(rig, charGeo.cylinder, jacketDark, 0, 0.60, 0, 0.30, 0.16, 0.26); // jacket hem
  part(rig, charGeo.box, cream, 0, 0.84, 0.265, 0.05, 0.52, 0.03); // zipper strip
  part(rig, charGeo.box, jacketDark, -0.16, 0.68, 0.24, 0.15, 0.13, 0.05); // pocket L
  part(rig, charGeo.box, jacketDark, 0.16, 0.68, 0.24, 0.15, 0.13, 0.05); // pocket R
  const belt = part(rig, new THREE.TorusGeometry(0.29, 0.05, 10, 26), packDark, 0, 0.565, 0);
  belt.rotation.x = Math.PI / 2; belt.scale.set(1, 0.88, 1);
  part(rig, charGeo.box, gold, 0, 0.565, 0.27, 0.11, 0.09, 0.04); // buckle
  const scarf = part(rig, new THREE.TorusGeometry(0.23, 0.085, 12, 26), coral, 0, 1.10, 0.01);
  scarf.rotation.x = Math.PI / 2.15;
  const scarfTail = part(rig, charGeo.box, coral, 0.17, 0.92, 0.24, 0.13, 0.30, 0.045);
  scarfTail.rotation.z = 0.18;

  // Backpack with flap, pocket, straps over shoulders
  const pack = new THREE.Group(); pack.position.set(0, 0.88, -0.34); rig.add(pack);
  part(pack, charGeo.box, packM, 0, 0, 0, 0.47, 0.58, 0.24);
  part(pack, charGeo.box, packDark, 0, 0.24, -0.02, 0.50, 0.16, 0.27); // flap
  part(pack, charGeo.box, packDark, 0, -0.12, -0.145, 0.30, 0.26, 0.05); // back pocket
  part(pack, charGeo.cylinder, coral, 0.17, 0.36, 0, 0.07, 0.22, 0.07); // rolled blanket
  [-0.18, 0.18].forEach((x) => {
    const strap = part(rig, charGeo.box, packDark, x, 0.92, 0.245, 0.09, 0.42, 0.035);
    strap.rotation.x = 0.10;
  });

  // Head with face, hair, explorer cap
  const head = new THREE.Group(); head.position.set(0, 1.40, 0); rig.add(head);
  part(head, charGeo.sphere, skin, 0, 0, 0, 0.34, 0.36, 0.33);
  part(head, charGeo.sphereLow, skin, -0.335, -0.02, 0, 0.075, 0.095, 0.06); // ear L
  part(head, charGeo.sphereLow, skin, 0.335, -0.02, 0, 0.075, 0.095, 0.06); // ear R
  // hair under cap: back/sides + fringe tufts
  const hairBack = part(head, new THREE.SphereGeometry(0.355, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairM, 0, 0.045, -0.035, 1, 1, 1);
  hairBack.rotation.x = -0.35;
  [-0.18, -0.06, 0.07, 0.19].forEach((x, i) => {
    part(head, charGeo.sphereLow, hairM, x, 0.155 - (i % 2) * 0.025, 0.30, 0.07, 0.055, 0.055);
  });
  // cap: dome + brim + button
  const capDome = part(head, new THREE.SphereGeometry(0.365, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    capM, 0, 0.085, -0.01, 1, 0.92, 1);
  capDome.rotation.x = -0.08;
  const brim = part(head, charGeo.cylinder, capM, 0, 0.20, 0.38, 0.24, 0.035, 0.20);
  brim.rotation.x = 0.16;
  part(head, charGeo.sphereLow, cream, 0, 0.42, -0.01, 0.06);
  part(head, charGeo.sphereLow, gold, 0, 0.24, 0.345, 0.05, 0.05, 0.025); // cap badge

  const eyes = [];
  [-0.13, 0.13].forEach((x) => {
    const eye = new THREE.Group(); eye.position.set(x, 0.02, 0.305); head.add(eye);
    part(eye, charGeo.sphereLow, whiteM, 0, 0, 0, 0.078, 0.095, 0.045).castShadow = false;
    part(eye, charGeo.sphereLow, darkM, 0, -0.005, 0.038, 0.042, 0.052, 0.03).castShadow = false;
    part(eye, charGeo.sphereLow, whiteM, 0.018, 0.028, 0.062, 0.016).castShadow = false;
    eyes.push(eye);
  });
  const brows = [];
  [-0.13, 0.13].forEach((x, i) => {
    const brow = part(head, charGeo.box, hairM, x, 0.145, 0.32, 0.115, 0.028, 0.03);
    brow.rotation.z = i === 0 ? 0.14 : -0.14;
    brow.castShadow = false;
    brows.push(brow);
  });
  part(head, charGeo.sphereLow, skin, 0, -0.055, 0.335, 0.045, 0.055, 0.045); // nose
  const mouthSmile = part(head, new THREE.TorusGeometry(0.075, 0.018, 8, 20, Math.PI),
    darkM, 0, -0.115, 0.315);
  mouthSmile.rotation.z = Math.PI; mouthSmile.castShadow = false;
  const mouthO = part(head, charGeo.sphereLow, darkM, 0, -0.14, 0.315, 0.045, 0.06, 0.03);
  mouthO.visible = false; mouthO.castShadow = false;
  part(head, charGeo.sphereLow, cheekM, -0.215, -0.095, 0.26, 0.07, 0.045, 0.03).castShadow = false;
  part(head, charGeo.sphereLow, cheekM, 0.215, -0.095, 0.26, 0.07, 0.045, 0.03).castShadow = false;

  // Arms: shoulder -> upper arm -> elbow -> forearm -> hand
  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.36 * side, 1.00, 0);
    rig.add(shoulder);
    part(shoulder, charGeo.sphereLow, jacket, 0, 0.01, 0, 0.115); // shoulder pad
    part(shoulder, charGeo.capsule, jacket, 0.02 * side, -0.17, 0, 0.088, 0.15, 0.088);
    const elbow = new THREE.Group(); elbow.position.set(0.03 * side, -0.34, 0); shoulder.add(elbow);
    part(elbow, charGeo.capsule, skin, 0, -0.13, 0, 0.072, 0.12, 0.072);
    const hand = part(elbow, charGeo.sphereLow, skin, 0, -0.30, 0, 0.088, 0.095, 0.088);
    // simple fingers
    [-0.045, 0, 0.045].forEach((dx) => {
      part(elbow, charGeo.capsule, skin, dx, -0.385, 0.02, 0.022, 0.035, 0.022);
    });
    shoulder.rotation.z = 0.14 * side;
    return { shoulder, elbow, hand };
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Hand lantern (right hand): handle, SSS paper shade, caps, warm light
  const lantern = new THREE.Group();
  lantern.position.set(0, -0.34, 0.05);
  armR.elbow.add(lantern);
  const handle = part(lantern, new THREE.TorusGeometry(0.085, 0.016, 8, 20), packDark, 0, -0.03, 0);
  handle.rotation.y = Math.PI / 2;
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.135, 0.155, 0.26, 18, 1, true),
    lanternShadeMaterial(0xffb45e));
  shade.position.y = -0.24;
  lantern.add(shade);
  part(lantern, charGeo.cylinder, packDark, 0, -0.095, 0, 0.16, 0.04, 0.16);
  part(lantern, charGeo.cylinder, packDark, 0, -0.385, 0, 0.16, 0.04, 0.16);
  part(lantern, charGeo.sphereLow,
    new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), 0, -0.24, 0, 0.055).castShadow = false;
  const lamp = new THREE.PointLight(0xffc27d, 4.2, 7.5, 1.85);
  lamp.position.y = -0.24;
  lantern.add(lamp);

  // Legs: hip -> thigh -> knee -> shin -> shoe
  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(0.155 * side, 0.62, 0);
    rig.add(hip);
    part(hip, charGeo.capsule, pants, 0, -0.15, 0, 0.105, 0.13, 0.105);
    const knee = new THREE.Group(); knee.position.set(0, -0.30, 0); hip.add(knee);
    part(knee, charGeo.capsule, pants, 0, -0.12, 0, 0.085, 0.11, 0.085);
    part(knee, charGeo.cylinder, cream, 0, -0.245, 0, 0.082, 0.07, 0.082); // sock
    const shoe = new THREE.Group(); shoe.position.set(0, -0.235, 0.02); knee.add(shoe);
    part(shoe, charGeo.box, shoeM, 0, 0, 0.03, 0.165, 0.10, 0.30);
    part(shoe, charGeo.sphereLow, shoeM, 0, -0.005, 0.17, 0.082, 0.07, 0.09); // toe
    part(shoe, charGeo.box, cream, 0, -0.055, 0.04, 0.175, 0.035, 0.33); // sole
    part(shoe, charGeo.box, cream, 0, 0.045, 0.10, 0.10, 0.03, 0.05); // lace stripe
    return { hip, knee, shoe };
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  const blob = contactBlob(0.5);
  group.add(blob);
  group.userData = {
    kind: 'player', rig, torso, head, eyes, brows, mouthSmile, mouthO,
    armL, armR, legL, legR, lantern, lamp, scarfTail, blob,
    walkPhase: 0, blinkAt: 1.6, blinkT: 0, panic: 0, state: 'idle', stateT: 0,
  };
  return group;
}

function ghostBodyMaterial(waveY, fadeY0, fadeY1) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: timeUniform,
      uColor: { value: new THREE.Color(0xdfe8ff) },
      uTint: { value: new THREE.Color(0x8fa8ff) },
      uWaveY: { value: waveY },
      uFade: { value: new THREE.Vector2(fadeY0, fadeY1) },
      uExcite: { value: 0 },
    },
    vertexShader: `
      uniform float uTime; uniform float uWaveY; uniform float uExcite;
      varying vec3 vNormal; varying vec3 vView; varying float vY; varying float vAngle;
      void main(){
        vec3 p = position;
        float ang = atan(p.z, p.x);
        float tail = clamp((uWaveY - p.y) / 0.9, 0.0, 1.0);
        float wave = sin(ang * 7.0 + uTime * (5.0 + uExcite * 4.0)) * 0.085;
        p.y += wave * tail * tail;
        float flare = 1.0 + tail * (0.10 + 0.05 * sin(ang * 7.0 - uTime * 5.0));
        p.x *= flare; p.z *= flare;
        vY = position.y; vAngle = ang;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform vec3 uTint; uniform float uTime; uniform vec2 uFade;
      varying vec3 vNormal; varying vec3 vView; varying float vY; varying float vAngle;
      void main(){
        float fres = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.1);
        float pulse = 0.93 + 0.07 * sin(uTime * 3.4);
        float swirl = 0.06 * sin(vAngle * 5.0 + vY * 6.0 - uTime * 2.2);
        vec3 col = uColor * (0.58 + 0.95 * fres + swirl) * pulse + uTint * fres * 0.95;
        float alpha = clamp(0.66 + 0.34 * fres, 0.0, 0.97) * smoothstep(uFade.x, uFade.y, vY);
        gl_FragColor = vec4(col, alpha);
      }`,
  });
}

function makeGhost() {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);
  const headMat = ghostBodyMaterial(0.1, -0.62, -0.15);
  const skirtMat = ghostBodyMaterial(0.35, -0.52, 0.02);
  const armMat = ghostBodyMaterial(-10, -10, -9); // no wave/fade on arms
  const darkM = new THREE.MeshBasicMaterial({ color: 0x10142e });
  const whiteM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheekM = new THREE.MeshBasicMaterial({ color: 0xff9ecb, transparent: true, opacity: 0.75 });
  const lidM = new THREE.MeshBasicMaterial({ color: 0xb9c8f5 });

  // Inner emissive core (visible through translucent sheet)
  const core = part(rig, charGeo.sphere,
    charMat(0x9fd8ff, { emissive: 0x4da6ff, emissiveIntensity: 1.6, roughness: 0.3 }),
    0, 0.98, 0, 0.21, 0.26, 0.21);
  core.castShadow = false; core.renderOrder = 4;
  const heart = part(rig, charGeo.sphereLow,
    charMat(0xff8fb3, { emissive: 0xff4d7e, emissiveIntensity: 1.4, roughness: 0.4 }),
    0, 1.02, 0.10, 0.10, 0.11, 0.08);
  heart.castShadow = false; heart.renderOrder = 4;

  // Sheet body: round head + wavy-tail skirt
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.49, 32, 24), headMat);
  headMesh.position.y = 1.22;
  headMesh.scale.set(1, 1.07, 0.96);
  headMesh.renderOrder = 6;
  rig.add(headMesh);
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.465, 0.58, 1.02, 36, 10, true), skirtMat);
  skirt.position.y = 0.66;
  skirt.renderOrder = 6;
  rig.add(skirt);
  // little sheet folds: two side drapes
  [-1, 1].forEach((s) => {
    const drape = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.72, 16, 4, true), skirtMat);
    drape.position.set(0.44 * s, 0.72, -0.05);
    drape.rotation.z = 0.35 * s;
    drape.renderOrder = 6;
    rig.add(drape);
  });

  // Face: big expressive eyes, lids, brows, mouth variants, cheeks
  const face = new THREE.Group(); face.position.set(0, 1.22, 0); rig.add(face);
  const eyes = [], lids = [], brows = [];
  [-0.175, 0.175].forEach((x, i) => {
    const eye = new THREE.Group(); eye.position.set(x, 0.06, 0.43); face.add(eye);
    const ball = part(eye, charGeo.sphereLow, darkM, 0, 0, 0, 0.092, 0.13, 0.055);
    ball.castShadow = false; ball.renderOrder = 8;
    const hi = part(eye, charGeo.sphereLow, whiteM, 0.032, 0.05, 0.045, 0.026);
    hi.castShadow = false; hi.renderOrder = 9;
    const hi2 = part(eye, charGeo.sphereLow, whiteM, -0.03, -0.045, 0.045, 0.015);
    hi2.castShadow = false; hi2.renderOrder = 9;
    const lid = part(eye, charGeo.sphereLow, lidM, 0, 0.115, 0.012, 0.10, 0.045, 0.06);
    lid.castShadow = false; lid.renderOrder = 9;
    eyes.push(eye); lids.push(lid);
    const brow = part(face, charGeo.box, darkM, x, 0.245, 0.44, 0.15, 0.032, 0.03);
    brow.rotation.z = i === 0 ? -0.22 : 0.22; // hunting: angled in
    brow.castShadow = false; brow.renderOrder = 8;
    brows.push(brow);
    const cheek = part(face, charGeo.sphereLow, cheekM, 0.30 * (i === 0 ? -1 : 1), -0.10, 0.36,
      0.085, 0.055, 0.035);
    cheek.castShadow = false; cheek.renderOrder = 8;
  });
  const mouthO = part(face, charGeo.sphereLow, darkM, 0, -0.17, 0.455, 0.085, 0.125, 0.05);
  mouthO.castShadow = false; mouthO.renderOrder = 8;
  const mouthGrin = part(face, new THREE.TorusGeometry(0.14, 0.032, 10, 24, Math.PI),
    darkM, 0, -0.10, 0.45);
  mouthGrin.rotation.z = Math.PI; mouthGrin.visible = false;
  mouthGrin.castShadow = false; mouthGrin.renderOrder = 8;
  // tiny fangs on the grin
  const fangs = new THREE.Group(); fangs.visible = false; face.add(fangs);
  [-0.09, 0.09].forEach((x) => {
    const fang = part(fangs, charGeo.cone, whiteM, x, -0.155, 0.465, 0.032, 0.09, 0.032);
    fang.rotation.x = Math.PI; fang.castShadow = false; fang.renderOrder = 9;
  });

  // Coral bow — her signature
  const bow = new THREE.Group(); bow.position.set(0.31, 1.68, 0.14); bow.rotation.z = -0.35; rig.add(bow);
  const bowM = charMat(0xff6b9d, { roughness: 0.5, emissive: 0x8a1f45, emissiveIntensity: 0.55 });
  [-1, 1].forEach((s) => {
    const loop = part(bow, charGeo.cone, bowM, 0.13 * s, 0, 0, 0.11, 0.24, 0.06);
    loop.rotation.z = s * Math.PI / 2.3;
  });
  part(bow, charGeo.sphereLow, bowM, 0, 0, 0.02, 0.065);

  // Arms with claw fingers, reaching
  function makeGhostArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.45 * side, 1.08, 0.02);
    rig.add(shoulder);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.30, 6, 14), armMat);
    upper.position.set(0.10 * side, -0.16, 0);
    upper.rotation.z = 0.45 * side;
    upper.renderOrder = 6;
    shoulder.add(upper);
    const elbow = new THREE.Group(); elbow.position.set(0.24 * side, -0.34, 0); shoulder.add(elbow);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.26, 6, 14), armMat);
    fore.position.set(0.05 * side, -0.14, 0.03);
    fore.rotation.z = 0.25 * side;
    fore.renderOrder = 6;
    elbow.add(fore);
    const hand = new THREE.Group(); hand.position.set(0.10 * side, -0.32, 0.06); elbow.add(hand);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.10, 16, 12), armMat);
    palm.scale.set(1, 1.1, 0.8); palm.renderOrder = 6;
    hand.add(palm);
    [-0.06, 0, 0.06].forEach((dx) => {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.17, 10), armMat);
      claw.position.set(dx, -0.13, 0.05);
      claw.rotation.x = Math.PI * 0.82;
      claw.renderOrder = 6;
      hand.add(claw);
    });
    shoulder.rotation.z = 0.25 * side;
    return { shoulder, elbow, hand };
  }
  const armL = makeGhostArm(-1);
  const armR = makeGhostArm(1);

  // Wisp particles trailing around her
  const wispCount = quality === 'high' ? 46 : quality === 'medium' ? 26 : 10;
  const wispPos = new Float32Array(wispCount * 3);
  const wispSeed = [];
  for (let i = 0; i < wispCount; i++) {
    wispSeed.push({ a: Math.random() * Math.PI * 2, r: 0.45 + Math.random() * 0.55,
      y: Math.random() * 1.5, s: 0.5 + Math.random() * 0.9 });
  }
  const wispGeo = new THREE.BufferGeometry();
  wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
  const wispCanvas = document.createElement('canvas');
  wispCanvas.width = wispCanvas.height = 64;
  const wctx = wispCanvas.getContext('2d');
  const grad = wctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(190,210,255,0.7)');
  grad.addColorStop(1, 'rgba(160,190,255,0)');
  wctx.fillStyle = grad;
  wctx.fillRect(0, 0, 64, 64);
  const wisps = new THREE.Points(wispGeo, new THREE.PointsMaterial({
    color: 0xaec6ff, size: 0.16, transparent: true, opacity: 0.75,
    map: new THREE.CanvasTexture(wispCanvas),
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  }));
  wisps.renderOrder = 7;
  rig.add(wisps);

  // Dizzy stars (stunned state)
  const stars = new THREE.Group(); stars.visible = false; rig.add(stars);
  for (let i = 0; i < 3; i++) {
    const st = part(stars, new THREE.OctahedronGeometry(0.07),
      charMat(0xffd166, { emissive: 0xa86e00, emissiveIntensity: 1.2 }), 0, 0, 0);
    st.castShadow = false;
  }
  stars.position.y = 1.86;

  const glow = new THREE.PointLight(0x8fa8ff, 2.6, 6.5, 1.9);
  glow.position.y = 1.15;
  rig.add(glow);
  const blob = contactBlob(0.54, 0.30);
  group.add(blob);
  group.userData = {
    kind: 'ghost', rig, face, eyes, lids, brows, mouthO, mouthGrin, fangs, bow,
    armL, armR, core, heart, wisps, wispSeed, stars, glow, blob,
    mats: [headMat, skirtMat, armMat],
    blinkAt: 2.2, blinkT: 0, mood: 'hunting', moodBlend: 0, reach: 0,
    state: 'hunting', stateT: 0,
  };
  return group;
}

// ---------------- Character animation ----------------
const charState = { player: 'idle', playerT: 0, ghost: 'hunting', ghostT: 0, prevPlayerAngle: 0 };
function setCharState(who, state) {
  charState[who] = state;
  charState[who + 'T'] = 0;
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;

function animatePlayer(dt, elapsed, ghostDist) {
  const u = playerMesh.userData;
  const moving = !!player.to && game.state === 'playing';
  const panicTarget = (game.state === 'playing' && ghostDist < 4.4) ? 1 : 0;
  u.panic += (panicTarget - u.panic) * Math.min(1, dt * 5);
  const panic = u.panic;
  const celebrate = game.state === 'levelComplete' || game.state === 'dailyComplete';
  if (charState.player === 'caught' && charState.playerT >= 1.0) setCharState('player', 'idle');
  const caughtState = charState.player === 'caught' && charState.playerT < 1.0;
  charState.playerT += dt;

  // Blink
  u.blinkAt -= dt;
  if (u.blinkAt <= 0) { u.blinkT = 0.13; u.blinkAt = 2.2 + Math.random() * 2.2; }
  if (u.blinkT > 0) u.blinkT -= dt;
  const eyeScaleY = (u.blinkT > 0 && !celebrate) ? 0.12 : 1 + panic * 0.25;
  u.eyes.forEach((e) => { e.scale.y = eyeScaleY; });
  // Face: panic = brows up/in, O mouth; celebrate = big smile
  u.brows[0].rotation.z = lerp(0.14, -0.5, panic);
  u.brows[1].rotation.z = lerp(-0.14, 0.5, panic);
  u.brows.forEach((b) => { b.position.y = 0.145 + panic * 0.05; });
  u.mouthO.visible = panic > 0.45 && !celebrate;
  u.mouthSmile.visible = !u.mouthO.visible;
  const smileS = celebrate ? 1.5 : 1;
  u.mouthSmile.scale.set(smileS, smileS, 1);

  const rig = u.rig;
  if (reducedMotion) {
    rig.position.y = 0; rig.rotation.set(0, 0, 0);
    return;
  }
  if (celebrate) {
    const hop = Math.abs(Math.sin(elapsed * 7));
    rig.position.y = hop * 0.34;
    rig.rotation.set(0, Math.sin(elapsed * 3.5) * 0.35, Math.sin(elapsed * 7) * 0.06);
    rig.scale.set(1, 1 + hop * 0.05, 1);
    u.armL.shoulder.rotation.set(-2.9, 0, -0.5);
    u.armR.shoulder.rotation.set(-2.9, 0, 0.5);
    u.armL.elbow.rotation.x = Math.sin(elapsed * 10) * 0.4;
    u.armR.elbow.rotation.x = -Math.sin(elapsed * 10) * 0.4;
    u.legL.hip.rotation.x = Math.sin(elapsed * 7) * 0.35;
    u.legR.hip.rotation.x = -Math.sin(elapsed * 7) * 0.35;
    u.head.rotation.z = Math.sin(elapsed * 7) * 0.12;
  } else if (caughtState) {
    const t = charState.playerT;
    const fall = Math.sin(Math.min(1, t / 0.45) * Math.PI);
    rig.rotation.x = -fall * 1.15;
    rig.rotation.y = t * 9 * (1 - t);
    rig.position.y = fall * 0.16;
    u.armL.shoulder.rotation.set(-2.4, 0, -0.9);
    u.armR.shoulder.rotation.set(-2.4, 0, 0.9);
    u.legL.hip.rotation.x = 0.7; u.legR.hip.rotation.x = -0.5;
  } else if (moving) {
    const speed = 9.5 + panic * 5.5;
    u.walkPhase += dt * speed;
    const ph = u.walkPhase;
    const swing = Math.sin(ph);
    const amp = 0.75 + panic * 0.35;
    u.legL.hip.rotation.x = swing * amp;
    u.legR.hip.rotation.x = -swing * amp;
    u.legL.knee.rotation.x = Math.max(0, -Math.cos(ph)) * 0.9;
    u.legR.knee.rotation.x = Math.max(0, Math.cos(ph)) * 0.9;
    u.armL.shoulder.rotation.x = -swing * amp * 0.85;
    u.armL.shoulder.rotation.z = -0.14 - panic * 0.25;
    u.armL.elbow.rotation.x = -0.35 - Math.max(0, swing) * 0.5;
    // Lantern arm: held forward, steadier, lantern pendulum swings
    u.armR.shoulder.rotation.x = -0.72 + swing * 0.16;
    u.armR.shoulder.rotation.z = 0.20;
    u.armR.elbow.rotation.x = -0.55 + Math.cos(ph) * 0.10;
    u.lantern.rotation.x = Math.sin(ph) * 0.38;
    u.lantern.rotation.z = Math.cos(ph * 0.5) * 0.22;
    const bob = Math.abs(Math.cos(ph)) * (0.055 + panic * 0.03);
    rig.position.y = bob;
    rig.rotation.x = 0.10 + panic * 0.16; // lean into run
    // lean into turns
    const ang = playerMesh.rotation.y;
    let dAng = ang - charState.prevPlayerAngle;
    dAng = Math.atan2(Math.sin(dAng), Math.cos(dAng));
    rig.rotation.z = THREE.MathUtils.clamp(-dAng * 2.2, -0.28, 0.28);
    charState.prevPlayerAngle = ang;
    rig.rotation.y = 0;
    rig.scale.set(1, 1 + Math.sin(ph * 2) * 0.018, 1);
    u.head.rotation.y = Math.sin(ph * 0.5) * 0.08;
    u.head.rotation.x = panic * -0.12;
    u.scarfTail.rotation.x = -0.5 - panic * 0.5 + Math.sin(ph * 2) * 0.15;
  } else {
    // Idle: breathing, gentle sway, look around, lantern sway
    const br = Math.sin(elapsed * 2.1);
    rig.position.y = br * 0.018;
    rig.rotation.set(0, 0, Math.sin(elapsed * 1.1) * 0.02);
    rig.scale.set(1, 1 + br * 0.012, 1);
    u.armL.shoulder.rotation.x = Math.sin(elapsed * 2.1) * 0.07;
    u.armL.shoulder.rotation.z = -0.14;
    u.armL.elbow.rotation.x = -0.22;
    u.armR.shoulder.rotation.x = -0.62 + Math.sin(elapsed * 1.7) * 0.05;
    u.armR.shoulder.rotation.z = 0.20;
    u.armR.elbow.rotation.x = -0.55;
    u.lantern.rotation.x = Math.sin(elapsed * 1.7) * 0.14;
    u.lantern.rotation.z = Math.cos(elapsed * 1.3) * 0.10;
    u.legL.hip.rotation.x = 0; u.legR.hip.rotation.x = 0;
    u.legL.knee.rotation.x = 0.04; u.legR.knee.rotation.x = 0.04;
    u.head.rotation.y = Math.sin(elapsed * 0.55) * 0.30;
    u.head.rotation.x = Math.sin(elapsed * 0.8) * 0.05;
    u.scarfTail.rotation.x = Math.sin(elapsed * 1.9) * 0.10;
  }
  // Lantern light flicker (subtle) + panic flare
  u.lamp.intensity = 7.5 + Math.sin(elapsed * 11) * 0.55 + Math.sin(elapsed * 23.7) * 0.35 + panic * 1.6;
  // Contact blob shrinks when airborne (celebrate hop)
  const air = clamp01(rig.position.y / 0.35);
  u.blob.scale.setScalar(1 - air * 0.35);
  u.blob.material.opacity = 0.42 - air * 0.18;
}

function animateGhost(dt, elapsed, ghostDist) {
  const u = ghostMesh.userData;
  charState.ghostT += dt;
  const learnPct = learner.learningPercent();
  const learn = learnPct / 100;
  const triumphant = charState.ghost === 'triumphant' && charState.ghostT < 1.15;
  const stunned = charState.ghost === 'stunned' && charState.ghostT < 1.0;
  if (charState.ghost === 'triumphant' && charState.ghostT >= 1.15) setCharState('ghost', 'stunned');
  const clever = !triumphant && !stunned && !!game.predicted && game.state === 'playing';
  const mood = triumphant ? 'triumphant' : stunned ? 'stunned' : clever ? 'clever' : 'hunting';
  u.moodBlend += ((mood === 'clever' || mood === 'triumphant' ? 1 : 0) - u.moodBlend) * Math.min(1, dt * 6);
  const mb = u.moodBlend;

  // Face by mood
  u.mouthGrin.visible = mb > 0.35 || triumphant;
  u.fangs.visible = u.mouthGrin.visible;
  u.mouthO.visible = !u.mouthGrin.visible;
  const grinS = triumphant ? 1.45 : 0.85 + mb * 0.45;
  u.mouthGrin.scale.set(grinS, grinS, 1);
  u.fangs.scale.set(grinS, grinS, 1);
  u.mouthO.scale.set(0.085, 0.125 * (stunned ? 0.55 : 1 + Math.sin(elapsed * 4) * 0.12), 0.05);
  // Eyes: narrow when clever (lids down), wide when triumphant, dizzy when stunned
  u.blinkAt -= dt;
  if (u.blinkAt <= 0) { u.blinkT = 0.12; u.blinkAt = 2.6 + Math.random() * 2.4; }
  if (u.blinkT > 0) u.blinkT -= dt;
  const blink = u.blinkT > 0 ? 0.12 : 1;
  u.eyes.forEach((e, i) => {
    e.scale.y = blink * (stunned ? 0.45 : lerp(1, 0.62, mb) + (triumphant ? 0.25 : 0));
    e.rotation.z = stunned ? Math.sin(elapsed * 9 + i * 3) * 0.5 : 0;
  });
  u.lids.forEach((lid) => { lid.position.y = lerp(0.115, 0.045, mb); });
  u.brows[0].rotation.z = stunned ? 0.55 : lerp(-0.22, -0.62, mb);
  u.brows[1].rotation.z = stunned ? -0.55 : lerp(0.22, 0.62, mb);
  u.brows.forEach((b) => { b.position.y = 0.245 - mb * 0.035 + (triumphant ? 0.05 : 0); });
  u.stars.visible = stunned;
  if (stunned) {
    u.stars.children.forEach((st, i) => {
      const a = elapsed * 5.5 + i * (Math.PI * 2 / 3);
      st.position.set(Math.cos(a) * 0.42, Math.sin(elapsed * 7 + i) * 0.07, Math.sin(a) * 0.42);
      st.rotation.y = elapsed * 6 + i;
    });
  }

  // Body: float bob + sway; grows/pulses with learning; colour shifts when clever
  const rig = u.rig;
  const baseScale = 1 + learn * 0.12;
  if (reducedMotion) {
    rig.scale.setScalar(baseScale);
    rig.position.y = 0;
  } else {
    const excite = triumphant ? 1 : clever ? 0.7 : ghostDist < 4.4 ? 0.45 : 0.15;
    rig.position.y = Math.sin(elapsed * (2.6 + excite * 2.2)) * 0.085 + (triumphant ? Math.abs(Math.sin(elapsed * 8)) * 0.16 : 0);
    rig.rotation.z = Math.sin(elapsed * 1.9) * 0.055 + (stunned ? Math.sin(elapsed * 6) * 0.13 : 0);
    rig.rotation.x = stunned ? Math.sin(elapsed * 5) * 0.08 : 0.05 + excite * 0.07;
    const pulse = 1 + Math.sin(elapsed * (3 + learn * 3)) * (0.015 + learn * 0.03);
    rig.scale.set(baseScale * pulse, baseScale / pulse, baseScale * pulse);
    u.bow.rotation.z = -0.35 + Math.sin(elapsed * 3.1) * 0.10;
    { const cs = 1 + Math.sin(elapsed * 4.2) * 0.10 + learn * 0.25;
      u.core.scale.set(0.21 * cs, 0.26 * cs, 0.21 * cs); }
    { const hs = 1 + Math.sin(elapsed * 6.5) * 0.16;
      u.heart.scale.set(0.10 * hs, 0.11 * hs, 0.08 * hs); }
    u.mats.forEach((m) => {
      m.uniforms.uExcite.value = excite;
      m.uniforms.uTint.value.setHex(clever || triumphant ? 0xc07dff : 0x8fa8ff);
    });
    u.glow.intensity = 8 + mb * 4 + Math.sin(elapsed * 5) * 1.1;
    // Arms: reach toward player when close / intercepting; up when triumphant
    const reachTarget = triumphant ? 0 : (ghostDist < 4.6 || clever) ? 1 : 0.25;
    u.reach += (reachTarget - u.reach) * Math.min(1, dt * 4);
    const reach = u.reach;
    const wave = Math.sin(elapsed * 3.4) * 0.16;
    if (triumphant) {
      u.armL.shoulder.rotation.set(-2.85, 0, -0.65 + wave);
      u.armR.shoulder.rotation.set(-2.85, 0, 0.65 - wave);
      u.armL.elbow.rotation.x = Math.sin(elapsed * 11) * 0.45;
      u.armR.elbow.rotation.x = -Math.sin(elapsed * 11) * 0.45;
    } else if (stunned) {
      u.armL.shoulder.rotation.set(0.25, 0, -0.95 + wave * 0.6);
      u.armR.shoulder.rotation.set(0.25, 0, 0.95 - wave * 0.6);
      u.armL.elbow.rotation.x = -0.2; u.armR.elbow.rotation.x = -0.2;
    } else {
      u.armL.shoulder.rotation.x = lerp(-0.15 + wave, -1.38, reach);
      u.armR.shoulder.rotation.x = lerp(-0.15 - wave, -1.38, reach);
      u.armL.shoulder.rotation.z = lerp(-0.25, -0.42, reach) + Math.sin(elapsed * 2.7) * 0.07;
      u.armR.shoulder.rotation.z = lerp(0.25, 0.42, reach) - Math.sin(elapsed * 2.7) * 0.07;
      const grab = Math.sin(elapsed * (5 + reach * 6)) * (0.12 + reach * 0.30);
      u.armL.elbow.rotation.x = -0.25 - reach * 0.35 + grab;
      u.armR.elbow.rotation.x = -0.25 - reach * 0.35 - grab;
    }
    // Wisps orbit + rise, faster when excited
    const pos = u.wisps.geometry.attributes.position;
    for (let i = 0; i < u.wispSeed.length; i++) {
      const s = u.wispSeed[i];
      const a = s.a + elapsed * s.s * (0.7 + excite);
      const y = 0.15 + ((s.y + elapsed * 0.22 * s.s) % 1.6);
      pos.setXYZ(i, Math.cos(a) * s.r, y, Math.sin(a) * s.r);
    }
    pos.needsUpdate = true;
    u.wisps.material.opacity = quality === 'low' ? 0.5 : 0.75;
  }
  const air = clamp01((rig.position.y + 0.1) / 0.3);
  u.blob.scale.setScalar(baseScale * (1 - air * 0.22));
  u.blob.material.opacity = 0.30 - air * 0.10;
}



// Night-garden environment around the maze: grass, stone apron, fence,
// pine trees, bamboo, rocks, bushes, distant hills — so the maze sits in a
// place instead of floating on a slab in empty void. Tall planting stays on
// the north/east/west sides; the south (camera) side stays low.
function makeEnvironment(maze, rng) {
  const group = new THREE.Group();
  const W = maze.cols * CELL, D = maze.rows * CELL;
  const dummy = new THREE.Object3D();
  const tmpC = new THREE.Color();

  // Grass ground with procedural variation (fbm grain via enhanceMaterial)
  const grass = new THREE.Mesh(
    new THREE.CircleGeometry(95, 40),
    enhanceMaterial(new THREE.MeshStandardMaterial({ color: 0x1c3527, roughness: 1 }),
      { grain: 0.65, groove: 0.35, roughVar: 0.25, rim: 0.06, ao: 0.15 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.06;
  grass.receiveShadow = true;
  group.add(grass);

  // Stone apron framing the maze slab
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(W + 3.4, 0.22, D + 3.4),
    enhanceMaterial(new THREE.MeshStandardMaterial({ color: 0x39465c, roughness: 0.92 }),
      { grain: 0.5, groove: 0.7, roughVar: 0.4, rim: 0.15, ao: 0.3 }));
  apron.position.y = -0.12;
  apron.receiveShadow = true;
  group.add(apron);
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(W + 3.9, 0.12, D + 3.9),
    enhanceMaterial(new THREE.MeshStandardMaterial({ color: 0x6e4a2a, roughness: 0.8 }),
      { grain: 0.4, groove: 0.6, rim: 0.2, ao: 0.2 }));
  trim.position.y = -0.2;
  trim.receiveShadow = true;
  group.add(trim);

  // Perimeter fence (posts + two rails) just outside the apron
  const fx = W / 2 + 2.6, fz = D / 2 + 2.6;
  const fenceMat = enhanceMaterial(new THREE.MeshStandardMaterial({ color: 0x74502e, roughness: 0.85 }),
    { grain: 0.45, groove: 0.7, rim: 0.2, ao: 0.4 });
  const postGeo = new THREE.CylinderGeometry(0.09, 0.11, 1.05, 8);
  const fencePts = [];
  for (let x = -fx; x <= fx; x += 2.2) { fencePts.push([x, -fz]); fencePts.push([x, fz]); }
  for (let z = -fz + 2.2; z <= fz - 2.2; z += 2.2) { fencePts.push([-fx, z]); fencePts.push([fx, z]); }
  const fencePosts = new THREE.InstancedMesh(postGeo, fenceMat, fencePts.length);
  fencePts.forEach(([x, z], i) => {
    dummy.position.set(x, 0.52, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
    dummy.updateMatrix(); fencePosts.setMatrixAt(i, dummy.matrix);
  });
  fencePosts.castShadow = quality !== 'low'; fencePosts.receiveShadow = true;
  group.add(fencePosts);
  [[0, -fz, W + 5.2, 0], [0, fz, W + 5.2, 0], [-fx, 0, D + 5.2, 1], [fx, 0, D + 5.2, 1]].forEach(([x, z, len, rot]) => {
    [0.42, 0.82].forEach((y) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.07), fenceMat);
      rail.position.set(x, y, z); rail.rotation.y = rot ? Math.PI / 2 : 0;
      rail.castShadow = quality !== 'low';
      group.add(rail);
    });
  });

  // Scatter helper: ring positions outside the fence, south side kept low
  function ringPos(minGap, maxGap, allowSouthTall) {
    for (let tries = 0; tries < 24; tries++) {
      const side = Math.floor(rng() * 4); // 0 north,1 east,2 south,3 west
      if (side === 2 && !allowSouthTall && rng() < 0.85) continue;
      const gap = minGap + rng() * (maxGap - minGap);
      const along = (rng() - 0.5) * 2;
      if (side === 0) return [along * (fx + 8), -fz - gap];
      if (side === 2) return [along * (fx + 8), fz + gap];
      if (side === 1) return [fx + gap, along * (fz + 8)];
      return [-fx - gap, along * (fz + 8)];
    }
    return [fx + 6, -fz - 6];
  }

  // Pine trees: instanced trunks + 3 stacked cones each
  const treeN = quality === 'low' ? 26 : 52;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1.6, 8);
  const trunkMat = enhanceMaterial(new THREE.MeshStandardMaterial({ color: 0x5d3f24, roughness: 0.95 }),
    { grain: 0.5, groove: 0.8, rim: 0.15, ao: 0.5 });
  const coneGeo = new THREE.ConeGeometry(1, 1, 10);
  const leafMat = enhanceMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }),
    { grain: 0.55, groove: 0.5, rim: 0.28, rimColor: 'vec3(0.35,0.7,0.55)', ao: 0.45 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeN);
  const cones = new THREE.InstancedMesh(coneGeo, leafMat, treeN * 3);
  const pineA = new THREE.Color(0x143d2b), pineB = new THREE.Color(0x1f5c3d);
  for (let i = 0; i < treeN; i++) {
    const [x, z] = ringPos(4.5, 22, false);
    const s = 0.75 + rng() * 1.15;
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.position.set(x, 0.8 * s, z); dummy.scale.set(s, s, s);
    dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    for (let k = 0; k < 3; k++) {
      const r = (1.55 - k * 0.42) * s, h = 2.1 * s;
      dummy.position.set(x, (1.5 + k * 1.15) * s + h / 2 - 0.4 * s, z);
      dummy.scale.set(r, h, r);
      dummy.updateMatrix(); cones.setMatrixAt(i * 3 + k, dummy.matrix);
      tmpC.copy(pineA).lerp(pineB, rng());
      cones.setColorAt(i * 3 + k, tmpC);
    }
  }
  trunks.castShadow = cones.castShadow = quality !== 'low';
  cones.receiveShadow = true;
  group.add(trunks); group.add(cones);

  // Bamboo clusters (thin green stalks with node rings via colour banding)
  const bambooN = quality === 'low' ? 22 : 48;
  const bambooGeo = new THREE.CylinderGeometry(0.085, 0.1, 1, 7);
  const bambooMat = enhanceMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
    { grain: 0.3, groove: 0.4, rim: 0.35, rimColor: 'vec3(0.4,0.8,0.5)', ao: 0.4 });
  const bamboo = new THREE.InstancedMesh(bambooGeo, bambooMat, bambooN);
  const bamA = new THREE.Color(0x2c5f36), bamB = new THREE.Color(0x4a8548);
  for (let i = 0; i < bambooN; i++) {
    const [x, z] = ringPos(3.5, 13, false);
    const h = 2.4 + rng() * 2.2;
    dummy.position.set(x + (rng() - 0.5) * 1.4, h / 2, z + (rng() - 0.5) * 1.4);
    dummy.rotation.set((rng() - 0.5) * 0.07, 0, (rng() - 0.5) * 0.07);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix(); bamboo.setMatrixAt(i, dummy.matrix);
    tmpC.copy(bamA).lerp(bamB, rng());
    bamboo.setColorAt(i, tmpC);
  }
  bamboo.castShadow = quality !== 'low';
  group.add(bamboo);

  // Bushes + rocks (south side gets these low ones too)
  const bushN = quality === 'low' ? 30 : 64;
  const bushGeo = new THREE.IcosahedronGeometry(0.55, 1);
  const bushes = new THREE.InstancedMesh(bushGeo, leafMat, bushN);
  for (let i = 0; i < bushN; i++) {
    const [x, z] = ringPos(0.7, 7, true);
    const s = 0.7 + rng() * 1.3;
    dummy.position.set(x, 0.32 * s, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(s, s * 0.72, s);
    dummy.updateMatrix(); bushes.setMatrixAt(i, dummy.matrix);
    tmpC.copy(pineA).lerp(pineB, rng()).offsetHSL(0.02, 0, 0.02);
    bushes.setColorAt(i, tmpC);
  }
  bushes.castShadow = quality !== 'low'; bushes.receiveShadow = true;
  group.add(bushes);

  const rockN = 34;
  const rockGeo = new THREE.DodecahedronGeometry(0.5, 0);
  const rockMat = enhanceMaterial(new THREE.MeshStandardMaterial({ color: 0x77839c, roughness: 0.95 }),
    { grain: 0.55, groove: 0.8, rim: 0.2, ao: 0.5 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockN);
  for (let i = 0; i < rockN; i++) {
    const [x, z] = ringPos(0.5, 12, true);
    const s = 0.35 + rng() * 1.1;
    dummy.position.set(x, 0.18 * s, z);
    dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    dummy.scale.set(s, s * 0.75, s);
    dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.castShadow = quality !== 'low'; rocks.receiveShadow = true;
  group.add(rocks);

  // Grass tufts: small crossed cones scattered near the maze
  const tuftN = quality === 'low' ? 120 : 320;
  const tuftGeo = new THREE.ConeGeometry(0.16, 0.5, 5);
  const tufts = new THREE.InstancedMesh(tuftGeo, bambooMat, tuftN);
  for (let i = 0; i < tuftN; i++) {
    const [x, z] = ringPos(-1.6, 14, true);
    const s = 0.7 + rng() * 1.2;
    dummy.position.set(x, 0.22 * s, z);
    dummy.rotation.set((rng() - 0.5) * 0.35, rng() * 3, (rng() - 0.5) * 0.35);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix(); tufts.setMatrixAt(i, dummy.matrix);
    tmpC.copy(bamA).lerp(bamB, rng());
    tufts.setColorAt(i, tmpC);
  }
  group.add(tufts);

  // Distant hill silhouettes in the fog (north + sides)
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x1a2c4e, roughness: 1 });
  for (let i = 0; i < 9; i++) {
    const ang = Math.PI * (0.95 + i * 0.14) + rng() * 0.1; // behind maze (north arc)
    const dist = 62 + rng() * 26;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(16 + rng() * 14, 13 + rng() * 12, 7), hillMat);
    hill.position.set(Math.cos(ang) * dist, 2.5, Math.sin(ang) * dist - 14);
    hill.rotation.y = rng() * 3;
    group.add(hill);
  }

  // Perimeter standing lanterns along the fence (warm pools, no extra lights)
  const perim = [];
  for (let x = -fx; x <= fx; x += 7.5) { perim.push([x, -fz - 0.9]); perim.push([x, fz + 0.9]); }
  for (let z = -fz + 7.5; z <= fz - 7.5; z += 7.5) { perim.push([-fx - 0.9, z]); perim.push([fx + 0.9, z]); }
  perim.forEach(([x, z]) => {
    const lantern = makeLantern();
    lantern.position.set(x, 0, z);
    lantern.scale.setScalar(1.15);
    group.add(lantern);
  });

  return group;
}

function buildWorld(maze, keys, exit, rng) {
  if (world) {
    scene.remove(world.group);
    world.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.isInstancedMesh && o.dispose) o.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((mt) => {
        if (mt.map) mt.map.dispose();
        mt.dispose();
      });
    });
    if (world.reflector && world.reflector.dispose) world.reflector.dispose();
  }
  const group = new THREE.Group();
  group.add(makeEnvironment(maze, rng));
  group.add(makeFloor(maze));
  group.add(makeWalls(maze));

  // Lanterns at spread-out cells (limited point lights for performance)
  const lanternCells = [];
  const shuffled = maze.cells.slice().sort(() => rng() - 0.5);
  for (const c of shuffled) {
    if (lanternCells.length >= Math.min(16, Math.floor(maze.cols * maze.rows / 15))) break;
    if (lanternCells.some((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < 4)) continue;
    lanternCells.push(c);
  }
  const lanternLights = [];
  // Warm light-pool discs under lanterns (cheap glow, no extra lights)
  const poolCv = document.createElement('canvas'); poolCv.width = poolCv.height = 128;
  const pctx = poolCv.getContext('2d');
  const pgrad = pctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  pgrad.addColorStop(0, 'rgba(255,176,92,0.55)');
  pgrad.addColorStop(0.55, 'rgba(255,150,70,0.20)');
  pgrad.addColorStop(1, 'rgba(255,140,60,0)');
  pctx.fillStyle = pgrad; pctx.fillRect(0, 0, 128, 128);
  const poolTex = new THREE.CanvasTexture(poolCv);
  const poolGeo = new THREE.PlaneGeometry(4.6, 4.6);
  lanternCells.forEach((c, i) => {
    const lantern = makeLantern();
    const p = cellToWorld(c.x, c.y, maze);
    lantern.position.set(p.x + 0.62, 0, p.z + 0.62);
    group.add(lantern);
    const pool = new THREE.Mesh(poolGeo, new THREE.MeshBasicMaterial({
      map: poolTex, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: 0.85 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(p.x + 0.62, 0.045, p.z + 0.62);
    pool.renderOrder = 2;
    group.add(pool);
    if (i < (quality === 'high' ? 5 : 3)) {
      const light = new THREE.PointLight(0xffa64d, 6.0, 9, 1.9);
      light.position.set(p.x + 0.62, 1.9, p.z + 0.62);
      group.add(light);
      lanternLights.push(light);
    }
  });

  // Planar reflection: water channel plane through the maze centre (quality-gated)
  let reflector = null;
  if (quality !== 'low') {
    try {
      reflector = new Reflector(new THREE.PlaneGeometry(maze.cols * CELL * 0.92, 0.72), {
        clipBias: 0.003,
        textureWidth: quality === 'high' ? 1024 : 512,
        textureHeight: quality === 'high' ? 1024 : 512,
        color: 0x22385a,
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.y = 0.035;
      reflector.material.transparent = true;
      reflector.material.opacity = 0.26;
      group.add(reflector);
    } catch (e) { reflector = null; }
  }

  // Volumetric-style fog: soft drifting mist sprites (no hard-edged planes)
  const fogPlanes = [];
  if (quality !== 'low') {
    const mistCanvas = document.createElement('canvas');
    mistCanvas.width = mistCanvas.height = 128;
    const mctx = mistCanvas.getContext('2d');
    const mgrad = mctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    mgrad.addColorStop(0, 'rgba(200,214,255,0.85)');
    mgrad.addColorStop(0.55, 'rgba(170,190,240,0.35)');
    mgrad.addColorStop(1, 'rgba(160,185,235,0)');
    mctx.fillStyle = mgrad;
    mctx.fillRect(0, 0, 128, 128);
    const mistTex = new THREE.CanvasTexture(mistCanvas);
    const mistCount = quality === 'high' ? 42 : 26;
    for (let i = 0; i < mistCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: mistTex, transparent: true, depthWrite: false,
        opacity: 0.05 + rng() * 0.06,
      });
      const sprite = new THREE.Sprite(mat);
      const sc = 3.2 + rng() * 4.5;
      sprite.scale.set(sc, sc * 0.42, 1);
      sprite.position.set(
        (rng() - 0.5) * maze.cols * CELL * 0.95,
        0.35 + rng() * 0.8,
        (rng() - 0.5) * maze.rows * CELL * 0.95);
      sprite.userData.baseX = sprite.position.x;
      sprite.userData.phase = rng() * Math.PI * 2;
      group.add(sprite);
      fogPlanes.push(sprite);
    }
  }

  const keyMeshes = keys.map((k) => {
    const mesh = makeKey();
    const p = cellToWorld(k.x, k.y, maze);
    mesh.position.set(p.x, 1.0, p.z);
    mesh.scale.setScalar(1.2);
    group.add(mesh);
    return { ...k, mesh, taken: false };
  });

  const exitMesh = makeExitSign();
  const ep = cellToWorld(exit.x, exit.y, maze);
  exitMesh.position.copy(ep);
  group.add(exitMesh);

  // Fireflies drifting over the night garden around the maze
  {
    const n = quality === 'low' ? 40 : 110;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (rng() - 0.5) * (maze.cols * CELL + 26);
      pos[i * 3 + 1] = 0.6 + rng() * 3.4;
      pos[i * 3 + 2] = (rng() - 0.5) * (maze.rows * CELL + 26);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const flies = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffd98a, size: 0.14, transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    flies.userData.isFireflies = true;
    group.add(flies);
  }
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
    brainPathLine.material.dispose();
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
    brainHeat.material.dispose();
    if (brainHeat.dispose) brainHeat.dispose();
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
  levelTime: 0,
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
  levelSeed: null,
  levelSnapshot: null,
};
const player = { cell: { x: 0, y: 0 }, from: null, to: null, t: 0, dir: 'right', queued: null, queuedAt: 0, intent: false, wasMoving: false, pos: new THREE.Vector3() };
const ghost = { cell: { x: 0, y: 0 }, from: null, to: null, t: 0, dir: 'left', pos: new THREE.Vector3(), replanIn: 0 };
const playerMesh = makePlayer();
const ghostMesh = makeGhost();
playerMesh.scale.setScalar(1.45); // readable at gameplay zoom, taller than walls
ghostMesh.scale.setScalar(1.4);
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

function startLevel(level, mode, seedOverride, snapshot) {
  game.mode = mode;
  game.level = level;
  const cfg = mode === 'daily' ? L.levelConfig(3) : L.levelConfig(level);
  game.cfg = cfg;
  let seed;
  if (mode === 'daily') {
    const today = new Date(); // UTC date: same daily maze for everyone worldwide
    game.dailySeed = 'ghost-daily-' + today.getUTCFullYear() + '-' +
      String(today.getUTCMonth() + 1).padStart(2, '0') + '-' + String(today.getUTCDate()).padStart(2, '0');
    seed = game.dailySeed;
  } else {
    seed = seedOverride || ('ghost-level-' + level + '-' + Math.floor(Math.random() * 1e9));
  }
  game.levelSeed = seed;
  if (snapshot) { game.score = snapshot.score; game.lives = snapshot.lives; game.time = snapshot.time; }
  game.levelSnapshot = { score: game.score, lives: game.lives, time: game.time };
  const rng = L.makeRng(seed);
  game.maze = L.generateMaze(cfg.cols, cfg.rows, rng);
  const { exit, keys } = placeKeysAndExit(game.maze, cfg, rng);
  game.exit = exit;
  game.keysTotal = keys.length;
  game.keysGot = 0;
  game.heat = new Map();
  game.levelTime = 0;
  buildWorld(game.maze, keys, exit, rng);

  player.cell = { x: 0, y: 0 };
  player.from = player.to = null;
  player.dir = 'right';
  player.queued = null;
  player.intent = false; player.wasMoving = false;
  ghost.cell = { x: cfg.cols - 1, y: 0 };
  ghost.from = ghost.to = null;
  ghost.replanIn = 0;
  game.ghostPath = null;
  game.predicted = null;
  game.invulnUntil = game.time + 1.2;
  setCharState('player', 'idle');
  setCharState('ghost', 'hunting');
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
  resetPauseBtn();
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
  playerMesh.position.set(player.pos.x, 0, player.pos.z);
  const dirAngle = { right: Math.PI / 2, left: -Math.PI / 2, down: 0, up: Math.PI }[player.dir];
  playerMesh.rotation.y += ((dirAngle - playerMesh.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * 0.25;
  const invuln = game.time < game.invulnUntil;
  playerMesh.visible = !invuln || Math.floor(game.time / 0.14) % 2 === 0;
  ghostMesh.position.set(ghost.pos.x, 0.10, ghost.pos.z);
  const gAngle = { right: Math.PI / 2, left: -Math.PI / 2, down: 0, up: Math.PI }[ghost.dir];
  ghostMesh.rotation.y += ((gAngle - ghostMesh.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * 0.18;
}

function tryStartPlayerMove() {
  if (player.to || !player.intent) return; // never auto-move before first input
  const fresh = performance.now() - player.queuedAt < 350;
  // From standstill only the pressed direction counts (no wrong-way fallback);
  // while running, a fresh buffered turn wins, else keep heading.
  const order = player.wasMoving
    ? (fresh ? [player.queued, player.dir] : [player.dir]).filter(Boolean)
    : [player.queued].filter(Boolean);
  for (const dir of order) {
    if (L.canMove(game.maze, player.cell.x, player.cell.y, dir)) {
      const d = L.DIR_BY_NAME[dir];
      player.from = { ...player.cell };
      player.to = { x: player.cell.x + d.dx, y: player.cell.y + d.dy };
      player.t = 0;
      player.prevDir = player.wasMoving ? player.dir : dir;
      player.dir = dir;
      player.wasMoving = true;
      if (dir === player.queued) player.queued = null;
      return;
    }
  }
  player.intent = false; player.wasMoving = false; player.queued = null; // blocked: stop until next input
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
  if (cell.x === game.exit.x && cell.y === game.exit.y) {
    if (game.keysGot >= game.keysTotal) completeLevel();
    else toast(`🔒 Exit locked — collect ${game.keysTotal - game.keysGot} more key${game.keysTotal - game.keysGot > 1 ? 's' : ''} first.`);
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

function flash(color) {
  const f = $('flash');
  f.style.background = color;
  f.style.transition = 'none';
  f.style.opacity = '0.34';
  requestAnimationFrame(() => {
    f.style.transition = 'opacity .5s ease';
    f.style.opacity = '0';
  });
}
function caught() {
  if (game.time < game.invulnUntil || game.state !== 'playing') return;
  setCharState('player', 'caught');
  setCharState('ghost', 'triumphant');
  game.lives--;
  sfx.caught();
  flash('radial-gradient(circle, transparent 40%, rgba(255,60,90,.85) 100%)');
  updateHUD();
  if (game.lives <= 0) {
    gameOver();
    return;
  }
  toast(`Caught! ${game.lives} ${game.lives === 1 ? 'life' : 'lives'} left. It predicted you…`);
  player.cell = { x: 0, y: 0 };
  player.from = player.to = null;
  player.queued = null;
  player.intent = false; player.wasMoving = false;
  ghost.cell = { x: game.cfg.cols - 1, y: 0 };
  ghost.from = ghost.to = null;
  game.ghostPath = null;
  game.predicted = null; game.strategy = 'chasing you';
  game.invulnUntil = game.time + 2.2;
  syncEntityPositions(0);
  snapCamera();
}

function completeLevel() {
  setCharState('player', 'celebrate');
  const timeBonus = Math.max(0, 300 - Math.floor(game.levelTime) * 2);
  game.score += 250 + timeBonus;
  sfx.win();
  flash('radial-gradient(circle, transparent 40%, rgba(42,255,213,.8) 100%)');
  store.set('gly-learner', learner.serialize());
  if (game.score > best.score) {
    best = { score: game.score, level: game.level };
    store.set('gly-best', best);
  }
  if (game.mode === 'daily') {
    game.state = 'dailyComplete';
    updateHUD();
    showOverlay('Daily maze cleared! 🏆',
      `Score ${game.score} · Time ${formatTime(game.levelTime)} · Ghost learning ${learner.learningPercent()}%. ` +
      'Copy your score and challenge a friend — same maze for everyone today.',
      [{ label: '📋 Copy score', action: shareScore },
       { label: '▶ Play levels', action: () => startRun('levels') }]);
  } else {
    game.state = 'levelComplete';
    game.lives = Math.min(3, game.lives + 1);
    updateHUD();
    showOverlay(`Level ${game.level} cleared! 🎉`,
      `Score ${game.score} (time bonus +${timeBonus}) · Ghost learning ${learner.learningPercent()}% — ` +
      `it knows your favourite turn is “${learner.favouriteTurn()}”. Next maze is bigger, and it predicts further ahead.`,
      [{ label: `▶ Level ${game.level + 1}`, action: () => {
          startLevel(game.level + 1, 'levels');
          game.state = 'playing';
          hideOverlay();
          toast(`Level ${game.level} — collect ${game.keysTotal} key${game.keysTotal > 1 ? 's' : ''}. The ghost predicts further now…`);
          canvas.focus();
        } },
       { label: '📋 Copy score', action: shareScore }]);
  }
}

function gameOver() {
  setCharState('player', 'caught');
  setCharState('ghost', 'triumphant');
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
  const pct = learner.learningPercent();
  $('hudLearn').textContent = pct + '%';
  if (pct !== updateHUD._lastPct || learner.model.observations !== updateHUD._lastObs) {
    updateHUD._lastPct = pct; updateHUD._lastObs = learner.model.observations; updateLearnPanel();
  }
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
  $('hudLearn').textContent = pct + '%';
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
    ? `daily maze ${(game.dailySeed || '').replace('ghost-daily-', '')}`
    : `level ${game.level}`;
  const text = `👻 Ghost Learns You — score ${game.score} on ${where}, ` +
    `time ${formatTime(game.levelTime)}, ghost learning ${learner.learningPercent()}%. ` +
    `Can you outsmart a ghost that learns your habits? https://navjot07x-dev.github.io/ghost-learns-you/`;
  try {
    await navigator.clipboard.writeText(text);
    toast('Score copied — paste it anywhere to challenge a friend!');
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.readOnly = true;
    ta.style.cssText = 'position:fixed;inset:auto 12px 12px 12px;z-index:99;padding:10px;border-radius:10px;';
    document.body.appendChild(ta);
    ta.focus(); ta.select();
    toast('Copy your score from the box below.');
    setTimeout(() => ta.remove(), 12000);
  }
}

// ---------------- Input ----------------
const KEY_DIRS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
window.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (KEY_DIRS[e.code]) {
    e.preventDefault();
    player.queued = KEY_DIRS[e.code]; player.intent = true; player.queuedAt = performance.now();
    if (game.state === 'playing') tryStartPlayerMove();
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    togglePause();
  } else if (e.code === 'Space' && game.state === 'menu' && tag !== 'BUTTON') {
    e.preventDefault();
    startRun('levels');
  }
});
document.querySelectorAll('.dpad button').forEach((btn) => {
  const set = (e) => {
    e.preventDefault();
    player.queued = btn.dataset.dir; player.intent = true; player.queuedAt = performance.now();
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
  player.queued = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); player.intent = true; player.queuedAt = performance.now();
  if (game.state === 'playing') tryStartPlayerMove();
  touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  e.preventDefault();
}, { passive: false });

function resetPauseBtn() {
  $('btnPause').textContent = '⏸ Pause';
  $('btnPause').setAttribute('aria-pressed', 'false');
}
function togglePause() {
  if (game.state === 'playing') {
    game.state = 'paused';
    $('btnPause').textContent = '▶ Resume';
    $('btnPause').setAttribute('aria-pressed', 'true');
    showOverlay('Paused ⏸', 'The ghost waits. It is patient. It is learning.',
      [{ label: '▶ Resume', action: togglePause },
       { label: '↻ Restart level', action: () => { startLevel(game.level, game.mode, game.levelSeed, game.levelSnapshot); game.state = 'playing'; hideOverlay(); resetPauseBtn(); } }]);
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
  if (!game.maze || (game.state !== 'playing' && game.state !== 'paused')) { startRun(game.mode); return; }
  startLevel(game.level, game.mode, game.levelSeed, game.levelSnapshot);
  game.state = 'playing';
  hideOverlay();
  resetPauseBtn();
  canvas.focus();
});
$('btnShare').addEventListener('click', shareScore);
$('btnMute').addEventListener('click', () => {
  muted = !muted;
  store.set('gly-muted', muted);
  $('btnMute').textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
$('btnMute').setAttribute('aria-pressed', String(muted));
  $('btnMute').setAttribute('aria-pressed', String(muted));
});
$('chkBrain').addEventListener('change', (e) => {
  brainGroup.visible = e.target.checked;
  if (brainGroup.visible) updateBrainOverlay();
});
$('btnResetLearn').addEventListener('click', () => {
  learner.reset();
  store.set('gly-learner', learner.serialize());
  game.predicted = null; game.strategy = 'chasing you';
  $('statStrategy').textContent = game.strategy;
  updateLearnPanel(); updateHUD();
  toast('Ghost memory wiped. It knows nothing about you… for now.');
});

// ---------------- Graphics quality / toggles ----------------
function applyGraphicsToggles() {
  const low = quality === 'low';
  ['chkBloom', 'chkReflect', 'chkShadows'].forEach((id) => { $(id).disabled = low; });
  const bloomOn = $('chkBloom').checked && quality !== 'low';
  if (bloomPass) bloomPass.enabled = bloomOn;
  if (world && world.reflector) world.reflector.visible = $('chkReflect').checked && quality !== 'low';
  const shadowsOn = $('chkShadows').checked && quality !== 'low';
  if (renderer.shadowMap.enabled !== shadowsOn) {
    renderer.shadowMap.enabled = shadowsOn;
    scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  }
  moon.castShadow = shadowsOn;
  scene.fog.density = $('chkFog').checked ? (quality === 'low' ? 0.006 : 0.010) : 0.0;
  if (world) world.fogPlanes.forEach((p) => { p.visible = $('chkFog').checked; });
}
['chkBloom', 'chkReflect', 'chkShadows', 'chkFog'].forEach((id) =>
  $(id).addEventListener('change', applyGraphicsToggles));
$('selQuality').value = qualityPref;
$('selQuality').addEventListener('change', (e) => {
  qualityPref = e.target.value;
  store.set('gly-quality', qualityPref);
  quality = detectQuality();
  renderer.shadowMap.enabled = quality !== 'low' && $('chkShadows').checked;
  moon.castShadow = renderer.shadowMap.enabled;
  moon.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; }
  setupComposer();
  applyGraphicsToggles();
  resize();
  toast('Graphics quality applied: ' + quality + ' (water reflection rebuilds next level).');
});

let _lastResize = '';
function resize() {
  const wrap = canvas.parentElement;
  const w = Math.max(200, wrap.clientWidth);
  const h = Math.max(140, wrap.clientHeight);
  const sig = w + 'x' + h + '@' + quality;
  if (sig === _lastResize) return;
  _lastResize = sig;
  const dpr = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 0.75 ? 62 : camera.aspect < 1.05 ? 56 : 48;
  camera.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(dpr); composer.setSize(w, h); }
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));
document.addEventListener('fullscreenchange', () => setTimeout(resize, 60));
if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(canvas.parentElement);

// Zoom + fullscreen + info drawer
$('btnZoomIn').addEventListener('click', () => { userZoom = Math.max(0.65, userZoom * 0.85); });
$('btnZoomOut').addEventListener('click', () => { userZoom = Math.min(1.5, userZoom * 1.18); });
canvas.addEventListener('wheel', (e) => {
  if (game.state !== 'playing') return;
  e.preventDefault();
  userZoom = Math.max(0.65, Math.min(1.5, userZoom * (e.deltaY > 0 ? 1.08 : 0.93)));
}, { passive: false });
$('btnFullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (e) { toast('Fullscreen is not available in this browser.'); }
  setTimeout(resize, 80);
});
document.querySelectorAll('.controls .btn').forEach((b) => b.addEventListener('click', () => b.blur()));
function setInfoOpen(open) {
  $('sidePanel').classList.toggle('open', open);
  $('btnInfo').setAttribute('aria-expanded', String(open));
}
$('btnInfo').addEventListener('click', () => setInfoOpen(!$('sidePanel').classList.contains('open')));
$('btnCloseInfo').addEventListener('click', () => setInfoOpen(false));
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && $('sidePanel').classList.contains('open')) setInfoOpen(false);
});

// ---------------- Minimap ----------------
const minimap = $('minimap');
const mmCtx = minimap.getContext('2d');
function drawMinimap() {
  if (!game.maze || !world || !game.exit) return;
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
const CAM_H = 8.1, CAM_BACK = 8.5; // closer follow: characters large, maze fills frame
let userZoom = 1; // +/- buttons, 0.65 (close) .. 1.5 (far)
function camDist() {
  const aspect = camera.aspect || 1.3;
  const aspectFactor = aspect < 0.75 ? 1.38 : aspect < 1.05 ? 1.2 : aspect < 1.35 ? 1.07 : 1;
  return aspectFactor * userZoom;
}
function snapCamera() {
  camTarget.copy(player.pos);
  const d = camDist();
  camera.position.set(player.pos.x, CAM_H * d, player.pos.z + CAM_BACK * d);
  camera.lookAt(player.pos.x, 0.4, player.pos.z - 1.0);
}
function updateCamera(dt) {
  if (game.state === 'menu' && game.maze) {
    // Title-screen orbit: whole lantern maze + both characters in frame
    const t = performance.now() / 1000;
    const r = Math.max(game.maze.cols, game.maze.rows) * CELL * 0.62;
    camera.position.set(Math.sin(t * 0.07) * r * 0.35, r * 0.95, r * 0.85);
    camera.lookAt(0, 0.3, 0);
    moon.position.set(14, 26, 8);
    moon.target.position.set(0, 0, 0);
    return;
  }
  // Look-ahead: bias the follow target toward the player's heading
  const ahead = player.pos.clone();
  if (player.to && game.maze) {
    const tp = cellToWorld(player.to.x, player.to.y, game.maze);
    ahead.lerp(tp, 0.55);
  }
  camTarget.lerp(ahead, 1 - Math.pow(0.002, dt));
  if (game.maze) {
    const mx = Math.max(0, game.maze.cols * CELL / 2 - 3.2);
    const mz = Math.max(0, game.maze.rows * CELL / 2 - 2.4);
    camTarget.x = Math.max(-mx, Math.min(mx, camTarget.x));
    camTarget.z = Math.max(-mz, Math.min(mz, camTarget.z));
  }
  const d = camDist();
  const desired = new THREE.Vector3(camTarget.x, CAM_H * d, camTarget.z + CAM_BACK * d);
  camera.position.lerp(desired, 1 - Math.pow(0.002, dt));
  camera.lookAt(camTarget.x, 0.4, camTarget.z - 1.0);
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
  if (new URLSearchParams(location.search).has('debug')) {
  window.GLY = { game, player, ghost, learner, startRun, startLevel, togglePause, THREE, scene, camera };
}
requestAnimationFrame(animate);
  const dt = Math.min(0.08, (ts - lastTs) / 1000); // cap avoids spiral; 0.08 keeps low-FPS devices near real-time
  lastTs = ts;
  const elapsed = ts / 1000;
  timeUniform.value = reducedMotion ? 0 : elapsed;

  if (game.state === 'playing') {
    game.time += dt;
    game.levelTime += dt;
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
    const swapped = player.to && ghost.to &&
      player.to.x === ghost.cell.x && player.to.y === ghost.cell.y &&
      ghost.to.x === player.cell.x && ghost.to.y === player.cell.y;
    if (dist < 0.72 || (swapped && dist < 1.1)) caught();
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
        km.mesh.position.y = 1.0 + Math.sin(elapsed * 3 + i * 1.7) * 0.1;
      }
    });
    const ex = world.exitMesh.userData;
    if (ex && !reducedMotion) {
      ex.portal.rotation.z = elapsed * 0.7;
      ex.disc.material.opacity = 0.16 + 0.1 * Math.sin(elapsed * 2.6);
      ex.sign.position.y = 2.15 + Math.sin(elapsed * 1.8) * 0.06;
    }
    if (!reducedMotion) {
      world.fogPlanes.forEach((p) => {
        p.position.x = p.userData.baseX + Math.sin(elapsed * 0.14 + p.userData.phase) * 0.9;
      });
      if (predictMarker.visible) {
        const s = 1 + Math.sin(elapsed * 6) * 0.14;
        predictMarker.scale.set(s, 1, s);
      }
    }
  }

  const charDist = game.maze ? player.pos.distanceTo(ghost.pos) : 99;
  if (playerMesh.visible || game.state !== 'playing') animatePlayer(dt, elapsed, charDist);
  animateGhost(dt, elapsed, charDist);
  updateCamera(dt);
  drawMinimap();
  if (composer && bloomPass && bloomPass.enabled) composer.render();
  else renderer.render(scene, camera);
}

// ---------------- Init: preview maze behind menu ----------------
$('btnMute').textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
startLevel(1, 'levels');
game.state = 'menu';
$('overlayTitle').textContent = 'The ghost is watching…';
$('btnPlay').disabled = false;
$('btnDaily').disabled = false;
resize();
updateHUD();
updateLearnPanel();
requestAnimationFrame(animate);
