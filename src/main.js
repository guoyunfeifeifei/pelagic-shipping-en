import '@fontsource/rajdhani/500.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource-variable/inter/index.css';
import './styles.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { N8AOPass } from 'n8ao';
import { SkySystem } from './world/sky.js';
import { Ocean } from './world/ocean.js';
import { createShip } from './world/ship.js';
import { ContainerSystem } from './world/containers.js';
import { ShipEffects, RainSystem, GullFlock } from './world/effects.js';
import { TugSystem } from './world/tugs.js';
import { makeContainerAtlas, makeWaveNoiseTexture } from './textures/textures.js';
import { Game } from './game/game.js';
import { UI } from './ui/ui.js';
import { AudioEngine } from './core/audio.js';
import { PORTS, PORT_ORDER } from './game/data.js';
import { HARBOR } from './world/port.js';
import { clamp, lerp, damp, smoothstep, DEG, TAU, easeInOut, fmtMoney } from './core/utils.js';

const params = new URLSearchParams(location.search);
const QUALITY_NAMES = ['Low · LOW', 'Medium · MEDIUM', 'High · HIGH', 'Ultra · ULTRA'];
const qParam = params.get('q') || params.get('quality');
let quality = 2;
if (qParam !== null) { const map = { low: 0, medium: 1, high: 2, ultra: 3, 0: 0, 1: 1, 2: 2, 3: 3 }; if (map[qParam] !== undefined) quality = map[qParam]; }
const noSave = params.get('nosave') === '1';

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.24 }, uGrain: { value: 0.018 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uVignette; uniform float uGrain; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 q = vUv - 0.5; float v = smoothstep(0.86, 0.28, length(q * vec2(1.0, 1.12)));
      c.rgb *= mix(1.0, v, uVignette);
      // gentle saturation & contrast curve for a cinematic finish
      float luma = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(luma), c.rgb, 1.12);
      c.rgb = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), 0.16);
      float n = fract(sin(dot(vUv * vec2(12.9898, 78.233) + fract(uTime) * 17.0, vec2(43.7585, 19.19))) * 43758.5453);
      c.rgb += (n - 0.5) * uGrain;
      gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), 1.0);
    }`,
};

// Sanitises the HDR scene buffer before bloom: a single NaN / negative / runaway pixel from any shader would
// otherwise be smeared across the UnrealBloomPass blur mips and black out the whole canvas for a frame (flicker).
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    float fix(float x) { return (x >= 0.0 && x <= 400.0) ? x : (x > 400.0 ? 400.0 : 0.0); }
    void main() { vec4 c = texture2D(tDiffuse, vUv); gl_FragColor = vec4(fix(c.r), fix(c.g), fix(c.b), 1.0); }`,
};

const bootFill = document.getElementById('boot-bar-fill'), bootText = document.getElementById('boot-text');
function boot(p, text) { if (bootFill) bootFill.style.width = p + '%'; if (text && bootText) bootText.textContent = text; }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, timeout = 60000) => { const t0 = performance.now(); while (!fn()) { if (performance.now() - t0 > timeout) return false; await wait(50); } return true; };

async function ensureFonts() {
  try {
    const sample = 'PELAGIC HORIZON SHANGHAI 0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz';
    const tasks = [
      document.fonts.load('700 120px "Barlow Condensed"', sample), document.fonts.load('600 40px "Barlow Condensed"', sample),
      document.fonts.load('700 40px "Rajdhani"', sample), document.fonts.load('600 40px "Rajdhani"', sample), document.fonts.load('500 40px "Rajdhani"', sample),
      document.fonts.load('600 28px "JetBrains Mono"', sample), document.fonts.load('500 20px "JetBrains Mono"', sample),
      document.fonts.load('400 24px "Inter Variable"', sample), document.fonts.load('600 24px "Inter Variable"', sample), document.fonts.load('800 24px "Inter Variable"', sample),
    ];
    await Promise.race([Promise.all(tasks), wait(6000)]);
    await Promise.race([document.fonts.ready, wait(2500)]);
  } catch (e) { /* fonts may still be usable */ }
}

// ================================================================ Camera rig
class CameraRig {
  constructor(app) {
    this.app = app; this.camera = app.camera; this.mode = 'cinema'; this.ctx = 'title'; this.blendT = 0; this.blendDur = 0;
    this.prevPos = new THREE.Vector3(); this.prevQuat = new THREE.Quaternion(); this.prevFov = 46;
    this.orb = { th: 0.48, ph: 0.25, r: 260, x: 0, y: 9, z: 0 }; this.orbT = { ...this.orb };
    this.time = 0; this.cine = { list: [], i: 0, t: 0, key: '' }; this.shake = 0; this.focus = new THREE.Vector3(0, 8, 20);
    this._pos = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._mat = new THREE.Matrix4(); this._eye = new THREE.Vector3(); this._tgt = new THREE.Vector3(); this._up = new THREE.Vector3(0, 1, 0);
    this.timeInMode = 0; this.photoSaved = null;
  }
  getContext() {
    const g = this.app.game; if (!g || !g.s.started) return 'title';
    const st = g.s.stage; if (st === 'voyage') return 'voyage';
    if (st === 'harbor_sail' || st === 'harbor_arrive' || st === 'unberthing' || st === 'berthing') return 'sail';
    return 'harbor';
  }
  orbitDefaults(ctx) {
    if (ctx === 'voyage') return { th: 0.62, ph: 0.2, r: 185, x: 0, y: 12, z: 0 };
    if (ctx === 'sail') return { th: 0.92, ph: 0.22, r: 250, x: 0, y: 10, z: 0 };
    return { th: 0.95, ph: 0.21, r: 252, x: 0, y: 11, z: 0 };
  }
  cinemaShots(ctx) {
    if (ctx === 'title') return [
      { dur: 13, th0: 1.34, th1: 1.08, ph0: 0.17, ph1: 0.2, r0: 336, r1: 296, tx: -22, ty: 15, tz: -8, fov: 43 },
      { dur: 10, th0: 2.12, th1: 1.78, ph0: 0.15, ph1: 0.11, r0: 195, r1: 172, tx: 10, ty: 18, fov: 46 },
      { dur: 9, th0: 1.28, th1: 1.08, ph0: -0.07, ph1: -0.052, r0: 165, r1: 178, tx: 42, ty: 22, fov: 38 },
      { dur: 11, th0: 2.58, th1: 2.22, ph0: 0.3, ph1: 0.26, r0: 350, r1: 320, ty: 16, tz: -40, fov: 40 },
    ];
    if (ctx === 'voyage') return [
      { dur: 9, th0: 0.62, th1: 0.4, ph0: 0.2, ph1: 0.17, r0: 195, r1: 172, ty: 12, fov: 46 },
      { dur: 8, th0: 0.12, th1: 0.03, ph0: -0.06, ph1: -0.05, r0: 122, r1: 115, tx: 28, ty: 17, fov: 48 },
      { dur: 8, th0: 1.42, th1: 1.16, ph0: 0.12, ph1: 0.1, r0: 158, r1: 170, ty: 14, fov: 44 },
      { dur: 9, th0: 0.3, th1: 0.52, ph0: 0.34, ph1: 0.28, r0: 230, r1: 212, ty: 10, fov: 46 },
    ];
    if (ctx === 'sail') return [
      { dur: 9, th0: 1.25, th1: 1.0, ph0: 0.2, ph1: 0.17, r0: 258, r1: 242, ty: 10, fov: 46 },
      { dur: 8, th0: 0.95, th1: 0.8, ph0: -0.06, ph1: -0.045, r0: 152, r1: 144, tx: 30, ty: 18, fov: 44 },
      { dur: 9, th0: 2.1, th1: 1.85, ph0: 0.16, ph1: 0.14, r0: 215, r1: 202, ty: 12, fov: 44 },
      { dur: 8, th0: 0.5, th1: 0.62, ph0: 0.27, ph1: 0.23, r0: 268, r1: 250, ty: 8, fov: 46 },
    ];
    return [
      { dur: 10, th0: 1.35, th1: 1.02, ph0: 0.2, ph1: 0.2, r0: 285, r1: 262, ty: 12, fov: 44 },
      { dur: 9, th0: 2.25, th1: 1.95, ph0: 0.12, ph1: 0.1, r0: 190, r1: 175, ty: 18, fov: 44 },
      { dur: 9, th0: 0.78, th1: 0.56, ph0: 0.1, ph1: 0.12, r0: 165, r1: 185, ty: 22, fov: 42 },
      { dur: 10, th0: 2.8, th1: 2.45, ph0: 0.34, ph1: 0.28, r0: 305, r1: 282, ty: 12, fov: 44 },
    ];
  }
  onContextChange(ctx) {
    this.ctx = ctx; const d = this.orbitDefaults(ctx); const o = this.orbT;
    // only reset orbit targets if they are far from defaults (context switch)
    o.th = d.th; o.ph = d.ph; o.r = d.r; o.y = d.y; o.x = d.x; o.z = d.z;
    const key = ctx + (this.app.game.s.stage === 'loading' || this.app.game.s.stage === 'unloading' ? '-ops' : '');
    if (this.cine.key.split('|')[0] !== ctx) { this.cine.list = this.cinemaShots(ctx); this.cine.i = 0; this.cine.t = 0; this.cine.key = ctx + '|'; }
  }
  setMode(mode, snap = false) {
    if (this.mode === mode && !snap) return;
    this.prevPos.copy(this.camera.position); this.prevQuat.copy(this.camera.quaternion); this.prevFov = this.camera.fov;
    if (mode === 'orbit' && this.mode === 'cinema') { const d = this.orbitDefaults(this.ctx); Object.assign(this.orbT, d); }
    this.mode = mode; this.blendT = 0; this.blendDur = snap ? 0 : 0.9; this.timeInMode = 0;
    if (mode === 'cinema') { this.cine.i = 0; this.cine.t = 0; }
    if (snap) { this.blendDur = 0; }
  }
  cycle() { const order = ['orbit', 'bridge', 'cinema', 'pano']; const i = order.indexOf(this.mode); this.setMode(order[(i + 1) % order.length]); }
  drag(dx, dy) {
    if (this.mode !== 'orbit') { this.setMode('orbit'); }
    this.orbT.th -= dx * 0.0048; this.orbT.ph = clamp(this.orbT.ph + dy * 0.0036, -0.08, 1.32);
  }
  wheel(delta) { if (this.mode !== 'orbit') this.setMode('orbit'); this.orbT.r = clamp(this.orbT.r * Math.exp(delta * 0.0011), 34, 1100); }
  addShake(s) { this.shake = Math.min(2.4, Math.max(this.shake, s)); }

  shipPos(out) { const r = this.app.game.ship.root.position; return out.set(r.x, r.y, r.z); }
  orbitCam(prm, outPos, outTgt) {
    const sp = this.shipPos(this._shipP || (this._shipP = new THREE.Vector3()));
    outTgt.set(sp.x + prm.x, sp.y + prm.y, sp.z + prm.z);
    const cp = Math.cos(prm.ph), sphi = Math.sin(prm.ph);
    outPos.set(outTgt.x + Math.sin(prm.th) * cp * prm.r, outTgt.y + sphi * prm.r, outTgt.z + Math.cos(prm.th) * cp * prm.r);
  }
  clampWater(pos, clearance = 2.2) { const o = this.app.ocean; const h = o.heightAt(pos.x, pos.z); const min = h + clearance; if (pos.y < min) pos.y = min; }

  update(dt) {
    this.time += dt; this.timeInMode += dt; const cam = this.camera, app = this.app, g = app.game;
    const ctx = this.getContext(); if (ctx !== this.ctx) this.onContextChange(ctx);
    if (this.mode === 'cinema' && this.cine.list.length) {
      const shots = this.cine.list; this.cine.t += dt; let sh = shots[this.cine.i];
      if (this.cine.t >= sh.dur) { this.cine.t = 0; this.cine.i = (this.cine.i + 1) % shots.length; sh = shots[this.cine.i]; this.prevPos.copy(cam.position); this.prevQuat.copy(cam.quaternion); this.prevFov = cam.fov; this.blendT = 0; this.blendDur = 0; }
      const k = easeInOut(clamp(this.cine.t / sh.dur, 0, 1));
      const prm = { th: lerp(sh.th0, sh.th1, k), ph: lerp(sh.ph0, sh.ph1, k), r: lerp(sh.r0, sh.r1, k), x: sh.tx || 0, y: sh.ty ?? 10, z: sh.tz || 0 };
      this.orbitCam(prm, this._pos, this._tgt); this.clampWater(this._pos, sh.ph < 0 ? 2.4 : 3.0);
      this._mat.lookAt(this._pos, this._tgt, this._up); this._q.setFromRotationMatrix(this._mat);
      cam.position.copy(this._pos); cam.quaternion.copy(this._q); cam.fov = sh.fov || 44; cam.updateProjectionMatrix();
      this.orbitCam(prm, this._eye, this._tgt); // keep focus
      this.applyShake(dt); return;
    }
    let wantPos = this._pos, wantTgt = this._tgt, wantFov = 46, blendThis = true;
    if (this.mode === 'orbit') {
      // smooth parameters
      const o = this.orb, t = this.orbT; o.th = damp(o.th, t.th, 8, dt); o.ph = damp(o.ph, t.ph, 8, dt); o.r = damp(o.r, t.r, 5.5, dt); o.x = damp(o.x, t.x, 4, dt); o.y = damp(o.y, t.y, 4, dt); o.z = damp(o.z, t.z, 4, dt);
      this.orbitCam(o, wantPos, wantTgt); this.clampWater(wantPos, 2.0); wantFov = 46;
      this._mat.lookAt(wantPos, wantTgt, this._up); this._q.setFromRotationMatrix(this._mat);
      if (this.prevPos.distanceTo(wantPos) < 0.01 && this.blendT >= this.blendDur) { cam.position.copy(wantPos); cam.quaternion.copy(this._q); cam.fov = wantFov; cam.updateProjectionMatrix(); this.applyShake(dt); return; }
    } else if (this.mode === 'bridge') {
      // ensure ship matrices current
      app.game.ship.root.updateMatrixWorld(true);
      const bc = app.game.ship.bridgeCam; app.game.ship.tilt.localToWorld(wantPos.copy(bc.local));
      const lt = this._tgt2 || (this._tgt2 = new THREE.Vector3()); app.game.ship.tilt.localToWorld(lt.copy(bc.look));
      this._tgt.copy(lt); wantTgt = this._tgt; wantFov = 58;
      this._mat.lookAt(wantPos, wantTgt, this._up); this._q.setFromRotationMatrix(this._mat);
    } else if (this.mode === 'pano') {
      const sp = this.shipPos(this._shipP2 || (this._shipP2 = new THREE.Vector3()));
      if (this.ctx === 'voyage') { wantPos.set(sp.x + 85, sp.y + 125, sp.z + 250); wantTgt.set(sp.x, sp.y + 8, sp.z - 20); wantFov = 42; }
      else { wantPos.set(sp.x - 40, 128, sp.z + 555); wantTgt.set(sp.x + 125, 62, sp.z - 300); wantFov = 44; }
      this._mat.lookAt(wantPos, wantTgt, this._up); this._q.setFromRotationMatrix(this._mat);
    } else { this.orbitCam(this.orbT, wantPos, wantTgt); wantFov = 46; this._mat.lookAt(wantPos, wantTgt, this._up); this._q.setFromRotationMatrix(this._mat); }
    if (this.blendT < this.blendDur) {
      this.blendT += dt; const k = easeInOut(clamp(this.blendT / this.blendDur, 0, 1));
      cam.position.lerpVectors(this.prevPos, wantPos, k); cam.quaternion.slerpQuaternions(this.prevQuat, this._q, k); cam.fov = lerp(this.prevFov, wantFov, k);
    } else { cam.position.copy(wantPos); cam.quaternion.copy(this._q); cam.fov = wantFov; }
    cam.updateProjectionMatrix(); this.applyShake(dt);
  }
  applyShake(dt) {
    if (this.shake <= 0.001) { this.shake = 0; return; }
    const t = this.time, s = this.shake * 0.5; this.camera.position.x += Math.sin(t * 73.1) * s; this.camera.position.y += Math.sin(t * 91.7 + 1.3) * s * 0.8; this.camera.position.z += Math.cos(t * 67.3) * s; this.camera.rotateZ(Math.sin(t * 53.0) * s * 0.004);
    this.shake = Math.max(0, this.shake - dt * 2.2);
  }
}

// ================================================================ App bootstrap
async function bootAll() {
  boot(6, 'Loading fonts & typography…'); await ensureFonts();
  boot(16, 'Initialising render pipeline…');
  const canvas = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x7f97b0, 0.00016);
  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.45, 15000); camera.position.set(180, 90, 330);

  boot(26, 'Building sky and ocean…');
  const sky = new SkySystem(scene, renderer);
  const noiseTex = makeWaveNoiseTexture();
  const ocean = new Ocean(scene, noiseTex, quality);
  sky.onEnv = (cube) => ocean.setEnv(cube);

  boot(44, 'Building PELAGIC HORIZON & containers…');
  const atlas = makeContainerAtlas();
  const cs = new ContainerSystem(scene, atlas.map, 1700);
  const ship = createShip(scene);
  const effects = new ShipEffects(scene); const rain = new RainSystem(scene); const gulls = new GullFlock(scene); const tugs = new TugSystem(scene);
  const audio = new AudioEngine();
  ship.root.position.set(0, 0.8, 23); ship.root.rotation.y = 0; // yaw for heading 90° = 0
  const world = { scene, camera, renderer, sky, ocean, ship, cs, effects, rain, gulls, tugs, audio, quality, noSave };

  boot(62, 'Generating port, city & quay cranes…');
  const game = new Game(world);
  game.prepareAttract();
  sky.setShadowSize(quality >= 3 ? 4096 : quality >= 1 ? 2048 : 1024);
  boot(82, 'Starting bridge systems…');
  const ui = new UI(game, {});
  const app = {
    game, ui, renderer, scene, camera, sky, ocean, ship, cs, effects, rain, gulls, tugs, audio, quality, qualityNames: QUALITY_NAMES, composer: null, passes: {},
    hasSave() { return Game.hasSave(); },
    startNewGame() { this.audio.start(); this.audio.play('horn'); game.startNewGame(); this.ui.hideTitle(); this.rig.onContextChange('harbor'); this.rig.setMode('orbit', false); this.ui.setPhotoMode(false); this.photo = false; },
    continueGame() { this.audio.start(); if (game.loadSave()) { this.ui.hideTitle(); const ctx = this.rig.getContext(); this.rig.ctx = ctx; this.rig.onContextChange(ctx); this.rig.setMode('orbit', false); if (ctx === 'voyage') this.world_forcePortNull(); } },
    cycleQuality() { this.setQuality((this.quality + 1) % 4); },
    setQuality(q) { this.quality = q; world.quality = q; game.quality = q; applyComposer(); sky.setShadowSize(q >= 3 ? 4096 : q >= 1 ? 2048 : 1024); ocean.setQuality(q); this.quality = q; quality = q; this.ui.updateTitle(); try { localStorage.setItem('pelagic-quality', String(q)); } catch (e) { } if (this.ui) this.ui.toast('Graphics quality: ' + QUALITY_NAMES[q], 'info'); },
    setVolume(v) { this.audio.setVolume(v); },
    setPhotoMode(on) { this.photo = on; this.ui.setPhotoMode(on); if (on) { this.rig.photoSaved = this.rig.mode; this.rig.setMode('orbit', false); } else if (this.rig.photoSaved) { this.rig.setMode(this.rig.photoSaved, false); this.rig.photoSaved = null; } },
    addShake(s) { this.rig?.addShake(s); },
    resetSave() { Game.clearSave(); try { sessionStorage.setItem('pelagic-autostart', '1'); } catch (e) { } location.reload(); },
    world_forcePortNull() { },
  };
  ui.app = app; window.__app = app;
  const rig = new CameraRig(app); app.rig = rig;
  if (params.get('cam')) { const m = params.get('cam'); if (['orbit', 'bridge', 'cinema', 'pano'].includes(m)) rig.mode = m; }
  rig.ctx = rig.getContext(); rig.onContextChange(rig.ctx);
  applyComposer();
  game.bus.on('arrival', () => { ui.setFade(0.82); setTimeout(() => ui.setFade(0), 140); });
  game.bus.on('voyage-start', () => { ui.setFade(0.72); setTimeout(() => ui.setFade(0), 140); });
  game.bus.on('game-start', () => { ui.setFade(0.7); setTimeout(() => ui.setFade(0), 160); });

  // ---------------- composer
  function pixelRatioFor(q) {
    const dpr = window.devicePixelRatio || 1;
    return q >= 3 ? Math.min(dpr, 2) : q >= 2 ? Math.min(dpr, 1.6) : q >= 1 ? Math.min(dpr, 1.25) : Math.min(dpr, 1);
  }
  function applyComposer() {
    const w = window.innerWidth, h = window.innerHeight; const pr = pixelRatioFor(quality);
    renderer.setPixelRatio(pr); renderer.setSize(w, h, false); renderer.shadowMap.enabled = true;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const fx = params.get('fx') || (quality >= 2 ? 'full' : quality === 1 ? 'bloom' : 'rp');
    if (app.composer) { try { app.composer.dispose(); } catch (e) { } }
    const comp = new EffectComposer(renderer); comp.setPixelRatio(pr); comp.setSize(w, h);
    const passes = { fx };
    const doAO = fx === 'full' || fx === 'ao'; const doBloom = fx === 'full' || fx === 'bloom' || (fx === 'aobloom'); const doSMAA = fx === 'full' || fx === 'smaa';
    if (doAO) {
      const ao = new N8AOPass(scene, camera, Math.round(w * pr), Math.round(h * pr));
      try { ao.setQualityMode(quality >= 3 ? 'High' : 'Medium'); } catch (e) { }
      const cfg = ao.configuration; cfg.gammaCorrection = false; cfg.halfRes = quality < 3; cfg.aoRadius = 2.2; cfg.distanceFalloff = 1.0; cfg.intensity = 2.0; cfg.color = new THREE.Color(0x04070c); cfg.transparencyAware = false;
      comp.addPass(ao); passes.ao = ao;
    } else { comp.addPass(new RenderPass(scene, camera)); }
    comp.addPass(new ShaderPass(SanitizeShader));
    if (doBloom) { const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), quality >= 3 ? 0.32 : 0.26, 0.6, 0.88); comp.addPass(bloom); passes.bloom = bloom; }
    comp.addPass(new OutputPass());
    if (doSMAA) { const smaa = new SMAAPass(); comp.addPass(smaa); passes.smaa = smaa; }
    if (fx !== 'out') { const grade = new ShaderPass(GradeShader); comp.addPass(grade); passes.grade = grade; }
    app.composer = comp; app.passes = passes; world.composer = comp;
  }
  world.composer = null;

  // ---------------- UI & events
  window.addEventListener('resize', () => { const w = window.innerWidth, h = window.innerHeight; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false); if (app.composer) app.composer.setSize(w, h); });

  // ---------------- input
  const keys = new Set(); let dragging = false, lastX = 0, lastY = 0, pointerId = null;
  const titleVisible = () => !ui.title.classList.contains('hidden');
  window.addEventListener('pointerdown', () => { audio.start(); }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => {
    if (titleVisible()) return; dragging = true; pointerId = e.pointerId; lastX = e.clientX; lastY = e.clientY; try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
    audio.start();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== pointerId) return; const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY;
    if (dx || dy) rig.drag(dx, dy);
  });
  const endDrag = (e) => { if (e.pointerId === pointerId) { dragging = false; pointerId = null; } };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => { if (titleVisible() || ui.panel) return; e.preventDefault(); rig.wheel(e.deltaY); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const steerActive = () => !titleVisible() && !ui.panel && !app.photo && game.s.started && (game.s.stage === 'harbor_sail' || game.s.stage === 'harbor_arrive') && !game.cutscene;
  window.addEventListener('keydown', (e) => {
    audio.start();
    const code = e.code;
    // modals first
    if (game.activeEvent) {
      if (!game.activeEvent.resolved) { const n = parseInt(e.key, 10); if (n >= 1 && n <= game.activeEvent.def.options.length) { game.resolveEvent(n - 1); e.preventDefault(); return; } }
      else if (code === 'Enter' || code === 'Space' || code === 'Escape') { game.closeEvent(); e.preventDefault(); return; }
      return;
    }
    if (ui.settleOpen) { if (code === 'Enter' || code === 'Space' || code === 'Escape') { ui.closeSettlement(); e.preventDefault(); } return; }
    if (['Space', 'Tab', 'F1', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) { if (!titleVisible()) e.preventDefault(); }
    if (titleVisible()) { if (code === 'Enter') app.startNewGame(); return; }
    if (code === 'Escape') { if (ui.panel) { ui.closePanel(); return; } if (app.photo) { app.setPhotoMode(false); return; } return; }
    if (code === 'KeyB') { ui.panel === 'market' ? ui.closePanel() : ui.openPanel('market'); return; }
    if (code === 'KeyU') { ui.panel === 'shipyard' ? ui.closePanel() : ui.openPanel('shipyard'); return; }
    if (code === 'KeyL') { ui.panel === 'log' ? ui.closePanel() : ui.openPanel('log'); return; }
    if (code === 'F1') { ui.panel === 'help' ? ui.closePanel() : ui.openPanel('help'); return; }
    if (code === 'KeyH') { app.setPhotoMode(!app.photo); return; }
    if (code === 'Digit1') { rig.setMode('orbit'); return; } if (code === 'Digit2') { rig.setMode('bridge'); return; }
    if (code === 'Digit3') { rig.setMode('cinema'); return; } if (code === 'Digit4') { rig.setMode('pano'); return; }
    if (code === 'KeyC') { rig.cycle(); return; }
    if (ui.panel) return;
    if (app.photo) return;
    keys.add(code);
    if (!steerActive()) {
      if (game.s.stage === 'voyage' && (code === 'KeyW' || code === 'KeyS')) {
        const v = game.s.voyage; const nl = clamp(v.speedLevel + (code === 'KeyW' ? 1 : -1), 0, 2); if (nl !== v.speedLevel) { v.speedLevel = nl; game.s.speedLevel = nl; audio.play('click'); ui.refresh(); }
      }
      return;
    }
    const nav = game.nav;
    if (['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'Space'].includes(code)) { if (nav.auto) game.takeManual(); }
    if (code === 'KeyW') game.setThrottle(nav.throttleIdx + 1);
    else if (code === 'KeyS') game.setThrottle(nav.throttleIdx - 1);
    else if (code === 'Space') game.setThrottle(1);
    else if (code === 'KeyP') { nav.auto ? game.takeManual() : game.engageAutopilot(); }
    else if (code === 'KeyR') audio.play('horn');
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); });
  window.addEventListener('blur', () => keys.clear());

  // ---------------- title / flow
  if (params.get('fresh') === '1') { try { Game.clearSave(); } catch (e) { } }
  let savedQ = null; try { savedQ = localStorage.getItem('pelagic-quality'); } catch (e) { }
  boot(93, 'Calibrating ambient light…');
  if (qParam === null && savedQ !== null && ['0', '1', '2', '3'].includes(savedQ) && +savedQ !== quality) { app.setQuality(+savedQ); } else { sky.setShadowSize(quality >= 3 ? 4096 : quality >= 1 ? 2048 : 1024); }
  sky.refreshEnv();
  // pre-compile a frame to avoid first-frame hitches
  rig.update(0.016);
  render();
  boot(100, 'Ready');
  await wait(120);
  document.getElementById('boot').classList.add('done');
  setTimeout(() => { const b = document.getElementById('boot'); if (b) b.remove(); }, 900);

  let autoStart = params.get('autostart') === '1';
  try { if (sessionStorage.getItem('pelagic-autostart') === '1') { sessionStorage.removeItem('pelagic-autostart'); autoStart = true; } } catch (e) { }
  if (autoStart) { app.ui.hideTitle(); game.startNewGame(); rig.ctx = 'harbor'; rig.onContextChange('harbor'); rig.setMode(params.get('cam') || 'orbit', true); }
  else { ui.showTitle(Game.hasSave()); if (!params.get('cam')) rig.setMode('cinema', true); else rig.setMode(params.get('cam'), true); }
  if (params.get('photo') === '1') app.setPhotoMode(true);

  // ---------------- loop
  let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0; const fpsEl = document.getElementById('fps'), perfEl = document.getElementById('perf');
  function render() { if (params.get('direct') === '1') { renderer.setRenderTarget(null); renderer.render(scene, camera); return; } const comp = app.composer; if (app.passes.grade) app.passes.grade.uniforms.uTime.value = rig.time; comp.render(); }
  function step(dt) {
    const time = rig.time;
    // manual helm input smoothing
    if (steerActive() && !game.nav.auto) {
      const rin = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0); game.nav.rudder = damp(game.nav.rudder, rin, 4.5, dt);
      game.nav.bow = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    } else { game.nav.bow = 0; if (game.nav.auto || !steerActive()) game.nav.rudder = game.nav.rudder || 0; }
    game.update(dt, time);
    rig.update(dt);
    const focus = ship.root.position;
    sky.update(dt, camera, focus);
    ocean.update(dt, camera, sky, game.wakeInfo || { x: ship.root.position.x, z: ship.root.position.z, fx: 1, fz: 0 });
    // synchronize scene fog with ocean's fog density
    scene.fog.color.copy(sky.fogColor); scene.fog.density = ocean.fogDensity;
    // audio mix
    const st = game.s.stage; const speed = game.dispSpeed || 0;
    const voyage = st === 'voyage'; const wind = sky.cur.storm * 0.8 + sky.cur.rain * 0.35 + sky.cur.cloud * 0.12;
    audio.setScene({ engine: voyage ? 0.5 + 0.25 * (game.s.voyage?.speedLevel ?? 1) : 0.1 + clamp(speed / 10, 0, 1) * 0.5, enginePitch: voyage ? 0.55 + 0.22 * (game.s.voyage?.speedLevel ?? 1) : 0.18 + clamp(speed / 10, 0, 1) * 0.55, sea: voyage ? 0.55 + sky.cur.storm * 0.6 : 0.32 + sky.cur.storm * 0.4, wind: (voyage ? 0.45 : 0.16) + wind * 0.6 });
    audio.update(dt);
    if (ui.hudVisible) ui.update(dt);
    cs.flush();
  }
  let acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000; last = now; if (!(dt > 0)) dt = 0.016; if (dt > 0.1) dt = 0.1;
    // fps meter
    fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { const fps = Math.round(fpsN / fpsAcc); if (fpsEl) fpsEl.textContent = fps; if (perfEl) perfEl.classList.toggle('warn', fps < 26); fpsAcc = 0; fpsN = 0; }
    step(dt);
    render();
  }
  requestAnimationFrame(frame);
  app.ready = true;
}

bootAll().catch((e) => { console.error(e); const t = document.getElementById('boot-text'); if (t) { t.textContent = 'Initialisation failed: ' + (e && e.message ? e.message : e); t.style.color = '#ff8f8f'; } });