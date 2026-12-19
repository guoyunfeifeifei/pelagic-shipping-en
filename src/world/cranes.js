// Ship-to-shore gantry cranes, animated lifting cycles, shuttle trucks and rubber-tyred yard gantries.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smoothstep, easeInOut, TAU } from '../core/utils.js';
import { makeTextTexture, FONT_COND } from '../textures/textures.js';

export const CRANE = { LANE_Z: -34.0, LANE_Y: 5.05, LANE_TOP: 6.345, Y_TOP: 40.6, BASE_Y: 2.2, CYCLE: 1.14 };
const { LANE_Z, LANE_Y, LANE_TOP, Y_TOP, BASE_Y, CYCLE } = CRANE;

class Batch {
  constructor() { this.geos = []; }
  add(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(m); this.geos.push(geo.index ? geo.toNonIndexed() : geo);
  }
  strut(ax, ay, az, bx, by, bz, w, d) {
    const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz); const dir = b.clone().sub(a); const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const g = new THREE.BoxGeometry(w, len, d); g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
    this.geos.push(g.toNonIndexed());
  }
  build(mat, parent, cast = true, receive = true) {
    if (!this.geos.length) return null;
    const g = mergeGeometries(this.geos, false); this.geos.forEach((x) => x.dispose()); this.geos = [];
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = receive; parent.add(m); return m;
  }
}

function buildCraneRig(port, index, def) {
  const C = def.crane;
  const pMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(C.primary), roughness: 0.42, metalness: 0.35 });
  const sMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(C.secondary), roughness: 0.48, metalness: 0.22 });
  const aMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(C.accent), roughness: 0.5, metalness: 0.4 });
  const dark = port.mats.darkSteel, glass = port.mats.craneGlass, yellow = port.mats.yellow, hazard = port.mats.hazard;
  const g = new THREE.Group(); g.position.set(0, BASE_Y, 0); port.group.add(g);
  const P = new Batch(), S = new Batch(), D = new Batch(), Dk = new Batch(), Blk = new Batch();

  const LEX = 8.6, zW = -4.0, zL = -24.0;
  // bogies + wheels
  for (const sx of [-1, 1]) for (const zz of [zW, zL]) {
    Dk.add(new THREE.BoxGeometry(2.8, 1.0, 7.0), sx * LEX, 1.25, zz);
    for (const dz of [-2.5, -0.9, 0.9, 2.5]) D.add(new THREE.CylinderGeometry(0.52, 0.52, 0.85, 12), sx * LEX, 0.52, zz + dz, 0, 0, Math.PI / 2);
    // legs
    P.add(new THREE.BoxGeometry(1.25, 38.0, 1.25), sx * LEX, 20.7, zz);
    // portal beam along X and braces
    P.add(new THREE.BoxGeometry(2 * LEX + 1.25, 1.5, 1.1), 0, 19.2, zz);
    P.strut(sx * LEX, 8.5, zz, sx * (LEX - 5.4), 18.5, zz, 0.5, 0.5);
    P.strut(sx * LEX, 30.5, zz, sx * (LEX - 5.0), 20.0, zz, 0.5, 0.5);
    // upper cross beam
    P.add(new THREE.BoxGeometry(2 * LEX + 1.25, 1.3, 1.15), 0, 39.65, zz);
    S.add(new THREE.BoxGeometry(2 * LEX + 1.6, 0.32, 1.45), 0, 40.35, zz);
  }
  for (const sx of [-1, 1]) {
    Dk.add(new THREE.BoxGeometry(1.15, 1.35, zW - zL + 1.3), sx * LEX, 22.2, (zW + zL) / 2);
    P.add(new THREE.BoxGeometry(1.15, 1.25, zW - zL + 1.3), sx * LEX, 39.65, (zW + zL) / 2);
    S.add(new THREE.BoxGeometry(1.5, 0.3, zW - zL + 1.6), sx * LEX, 40.35, (zW + zL) / 2);
    // sill beams connecting bogies
    Dk.add(new THREE.BoxGeometry(0.7, 0.8, zW - zL - 2), sx * LEX, 1.0, (zW + zL) / 2);
  }
  // sill / portal walkway rails
  for (const zz of [zW, zL]) { S.add(new THREE.BoxGeometry(2 * LEX, 0.1, 0.1), 0, 20.7, zz + 0.75); S.add(new THREE.BoxGeometry(2 * LEX, 0.1, 0.1), 0, 20.15, zz + 0.75); }

  // boom
  for (const sx of [-1, 1]) P.add(new THREE.BoxGeometry(1.05, 2.5, 102), sx * 3.3, 46.2, 12.5);
  Dk.add(new THREE.BoxGeometry(7.6, 0.22, 101), 0, 44.85, 12.5);
  for (let z = -38; z <= 63; z += 8.4) P.add(new THREE.BoxGeometry(6.6, 0.62, 0.4), 0, 46.2, z);
  for (const sx of [-1, 1]) {
    S.add(new THREE.BoxGeometry(0.08, 1.05, 100), sx * 4.55, 47.75, 12.5);
    S.add(new THREE.BoxGeometry(0.08, 0.08, 100), sx * 4.55, 47.25, 12.5);
    for (let z = -36; z <= 62; z += 6) D.add(new THREE.BoxGeometry(0.09, 0.9, 0.09), sx * 4.55, 47.25, z);
  }
  S.add(new THREE.BoxGeometry(7.4, 0.9, 0.65), 0, 46.3, 63.7);
  Dk.add(new THREE.BoxGeometry(8.2, 0.35, 1.2), 0, 45.0, -38.7);

  // A-frame and stays
  const AX = 6.8, AY = 64.8, AZ = -11.0;
  P.add(new THREE.BoxGeometry(AX * 2 + 1.1, 1.15, 1.15), 0, AY, AZ);
  for (const sx of [-1, 1]) {
    P.strut(sx * LEX, 40.3, zW, sx * AX, AY - 0.3, AZ, 1.05, 1.05);
    P.strut(sx * LEX, 40.3, zL, sx * AX, AY - 0.3, AZ, 1.05, 1.05);
    for (const [bz, by] of [[56, 47.9], [28, 47.9], [-20, 47.9], [-34.0, 47.9]]) S.strut(sx * AX, AY + 0.35, AZ, sx * 3.9, by, bz, 0.28, 0.28);
  }
  P.add(new THREE.BoxGeometry(AX * 2, 0.6, 0.6), 0, 52.4, -7.45);
  P.add(new THREE.BoxGeometry(AX * 2, 0.6, 0.6), 0, 52.4, -17.6);
  S.add(new THREE.BoxGeometry(AX * 2 + 0.6, 0.3, 0.9), 0, AY + 0.72, AZ);

  // machinery house
  S.add(new THREE.BoxGeometry(8.4, 4.8, 11.4), 0, 42.3, -28.6);
  Dk.add(new THREE.BoxGeometry(8.8, 0.3, 11.8), 0, 44.75, -28.6);
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) D.add(new THREE.BoxGeometry(0.12, 0.34, 6.5), sx * 4.24, 41.1 + k * 0.75 + 0.2, -28.6);
  D.add(new THREE.BoxGeometry(1.3, 2.3, 0.12), 0, 41.6, -22.85);
  // aircon vents on top deck
  for (const x of [-5.5, 5.5]) { S.add(new THREE.BoxGeometry(1.6, 1.3, 2.4), x, 41.1, -28); D.add(new THREE.BoxGeometry(1.2, 0.25, 2.0), x, 41.85, -28); }

  P.build(pMat, g); S.build(sMat, g); D.build(aMat, g); Dk.build(dark, g); Blk.build(port.mats.rubber || dark, g, true, true);

  // hazard strip on spreader and boom tips is added to spreader child
  // trolley
  const trolley = new THREE.Group(); trolley.position.set(0, 45.55, LANE_Z); g.add(trolley);
  const tf = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.75, 3.3), aMat); tf.position.y = 0.15; tf.castShadow = true; trolley.add(tf);
  for (const sx of [-1, 1]) for (const dz of [-0.95, 0.95]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.65, 10), dark); w.rotation.z = Math.PI / 2; w.position.set(sx * 3.3, 0.7, dz); trolley.add(w); }
  const cab = new THREE.Group(); cab.position.set(0, -5.2, -1.5); trolley.add(cab);
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.8, 3.8), sMat); cabBody.castShadow = true; cab.add(cabBody);
  const cabGlassF = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.2, 0.12), glass); cabGlassF.position.set(0, 0.35, 1.92); cab.add(cabGlassF);
  const cabGlassB = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.0, 0.1), glass); cabGlassB.position.set(0, 0.35, -1.92); cab.add(cabGlassB);
  for (const sx of [-1, 1]) { const cg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 2.8), glass); cg.position.set(sx * 1.52, 0.35, 0.2); cab.add(cg); }
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 4.0), dark); cabRoof.position.y = 1.5; cab.add(cabRoof);

  // spreader
  const spreader = new THREE.Group(); spreader.position.set(0, 14, LANE_Z); g.add(spreader);
  const spFrame = new THREE.Mesh(new THREE.BoxGeometry(12.75, 0.46, 2.8), yellow); spFrame.position.y = 0.23; spFrame.castShadow = true; spreader.add(spFrame);
  const spHaz = new THREE.Mesh(new THREE.BoxGeometry(12.82, 0.16, 2.87), hazard); spHaz.position.y = 0.25; spreader.add(spHaz);
  const spHead = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 1.3), aMat); spHead.position.y = 0.88; spreader.add(spHead);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const gd = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.55), dark); gd.position.set(sx * 6.05, 0.04, sz * 1.12); spreader.add(gd); }

  // cables
  const cables = [];
  for (const sx of [-1, 1]) for (const sz of [-0.95, 0.95]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1, 0.085), dark); c.position.x = sx * 4.25; g.add(c); cables.push({ mesh: c, zOff: sz }); }

  // glow sprites attached to crane
  const glowTex = port.tex.glow; const glows = [];
  const addLocalGlow = (x, y, z, color, size, base, blink = null) => {
    const mat = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const sp = new THREE.Sprite(mat); sp.position.set(x, y, z); sp.scale.setScalar(size); g.add(sp); const o = { sp, base, blink, phase: Math.random() * 9 }; glows.push(o); return o;
  };
  for (const z of [-8, 16, 38, 58]) {
    addLocalGlow(0, 44.55, z, 0xffe4bc, 24, 0.9);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.26, 1.5), port.mats.lampWarm); lamp.position.set(0, 44.7, z); g.add(lamp);
  }
  addLocalGlow(0, 66.2, AZ, 0xff3020, 6.5, 1.0, { speed: 2.2 });
  addLocalGlow(0, 49.3, 63.6, 0xff3020, 6.5, 1.0, { speed: 2.2 });

  // text decals
  const label = C.label + '  ·  QC-0' + (index + 1);
  const tLabel = makeTextTexture({ w: 1024, h: 128, transparent: true, lines: [{ text: label, size: 72, weight: 700, font: FONT_COND, color: '#ffffff', x: 512, y: 68, spacing: 3, stroke: { color: 'rgba(0,0,0,0.5)', width: 6 } }] });
  const dm = new THREE.MeshStandardMaterial({ map: tLabel, transparent: true, roughness: 0.5, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide });
  const p1 = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 1.15), dm); p1.position.set(0, 19.2, zW + 0.58); g.add(p1);
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 1.15), dm); p2.position.set(0, 19.2, zL - 0.58); p2.rotation.y = Math.PI; g.add(p2);
  const tNum = makeTextTexture({ w: 512, h: 128, transparent: true, lines: [{ text: 'QC 0' + (index + 1), size: 92, weight: 700, font: FONT_COND, color: '#ffffff', x: 256, y: 68, spacing: 4, stroke: { color: 'rgba(0,0,0,0.45)', width: 5 } }] });
  const nm = new THREE.MeshStandardMaterial({ map: tNum, transparent: true, roughness: 0.5, depthWrite: false });
  const n1 = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 2.1), nm); n1.position.set(3.86, 46.25, 16); n1.rotation.y = Math.PI / 2; g.add(n1);
  const n2 = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 2.1), nm); n2.position.set(-3.86, 46.25, 16); n2.rotation.y = -Math.PI / 2; g.add(n2);

  return { index, group: g, trolley, spreader, cables, glows, x: index * 22 - 33, prevX: index * 22 - 33, restX: index * 22 - 33, z: LANE_Z, sY: 14.5, jobs: [], job: null, t: 0, delay: 0, nextStaged: false };
}

function makeTruck(port) {
  const g = new THREE.Group(); port.group.add(g); g.visible = false;
  const cabMat = port.mats.truckCab, dark = port.mats.darkSteel;
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.5, 2.55), dark); chassis.position.set(0, 3.5, 0); chassis.castShadow = true; g.add(chassis);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.4, 2.3), dark); neck.position.set(6.6, 3.7, 0); g.add(neck);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.65, 2.6), cabMat); cab.position.set(7.6, 2.75, 0); cab.castShadow = true; g.add(cab);
  const ws = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 2.3), port.mats.craneGlass); ws.position.set(9.07, 3.15, 0); g.add(ws);
  for (const sz of [-1, 1]) { const sw = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.95, 0.1), port.mats.craneGlass); sw.position.set(8.1, 3.15, sz * 1.32); g.add(sw); }
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.34), port.mats.yellow); beacon.position.set(8.2, 4.25, 0); g.add(beacon);
  for (const wx of [7.9, -3.2, -4.8]) for (const sz of [-1.05, 1.05]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 12), port.mats.rubber); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.55, sz); g.add(w); }
  for (const sz of [-0.8, 0.8]) { const hl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.4), port.mats.lampWarm); hl.position.set(9.08, 2.1, sz); g.add(hl); }
  return g;
}

function buildRTG(port, x, z, phase) {
  const g = new THREE.Group(); g.position.set(x, BASE_Y, z); port.group.add(g);
  const y = port.mats.rtgYellow, d = port.mats.darkSteel;
  const B = new Batch(), B2 = new Batch();
  const WX = 6.2, WZ = 9.4, H = 24.5;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B.add(new THREE.BoxGeometry(0.65, H, 0.65), sx * WX, H / 2 + 1.3, sz * WZ);
    B2.add(new THREE.CylinderGeometry(0.95, 0.95, 1.3, 12), sx * WX, 0.95, sz * WZ, 0, 0, Math.PI / 2);
  }
  for (const sx of [-1, 1]) { B.add(new THREE.BoxGeometry(0.75, 1.0, WZ * 2 + 0.8), sx * WX, H + 1.3, 0); B.add(new THREE.BoxGeometry(0.6, 0.8, WZ * 2 + 0.4), sx * WX, 1.5, 0); }
  for (const sz of [-1, 1]) { B.add(new THREE.BoxGeometry(WX * 2 + 0.8, 1.0, 0.75), 0, H + 1.3, sz * WZ); }
  B.add(new THREE.BoxGeometry(WX * 2, 0.9, 2.0), 0, H + 2.2, 0);
  B.add(new THREE.BoxGeometry(2.6, 2.4, 3.0), WX + 1.5, H - 0.6, -3.2);
  B2.add(new THREE.BoxGeometry(2.6, 2.0, 2.8), -WX + 1.6, H - 0.4, 4.0);
  B.build(y, g); B2.build(d, g);
  const sp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 12.4), port.mats.yellow); sp.position.set(0, H - 1.4, 0); g.add(sp);
  g.userData = { baseX: x, phase, range: 26 + (phase % 9) };
  return g;
}

export class CraneSystem {
  constructor(port) {
    this.port = port; this.def = port.def;
    this.cranes = []; for (let i = 0; i < 4; i++) { const c = buildCraneRig(port, i, this.def); this.cranes.push(c); port.group.add(c.group); }
    this.ops = { active: false, mode: 'load', total: 0, done: 0, onBoxDone: null, onDone: null, onBoxPick: null, onBoxPlaced: null };
    this.speed = 1;
    this.shuttles = []; this.trucks = [makeTruck(port), makeTruck(port), makeTruck(port), makeTruck(port)];
    this.shuttleRound = 0;
    this.rtgs = [buildRTG(port, -300, -104, 0), buildRTG(port, 190, -212, 2.2), buildRTG(port, -250, -293, 4.1)];
    this.cs = null; this._applyPose(this.cranes[0]);
  }

  get craneWidth() { return 4; }

  startCargo({ mode, jobs, cs, onBoxDone, onDone, onBoxPick, onBoxPlaced }) {
    this.cs = cs; const ops = this.ops;
    ops.active = true; ops.mode = mode; ops.total = jobs.length; ops.done = 0; ops.onBoxDone = onBoxDone; ops.onDone = onDone; ops.onBoxPick = onBoxPick || null; ops.onBoxPlaced = onBoxPlaced || null;
    for (const c of this.cranes) { c.jobs = []; c.job = null; c.t = 0; c.delay = 0; }
    for (const j of jobs) this.cranes[((j.bay % 4) + 4) % 4].jobs.push(j);
    for (const c of this.cranes) {
      if (c.jobs.length) {
        c.x = c.jobs[0].bayX; c.prevX = c.x; c.z = LANE_Z; c.sY = Y_TOP; c.t = 0; c.delay = c.index * 0.09;
        this._nextJob(c);
      }
    }
  }

  _nextJob(c) {
    c.job = c.jobs.shift() || null; c.t = 0; c.picked = false;
    if (c.job && this.ops.mode === 'load') {
      // stage this container and preview the next one at its lane
      this.cs.set(c.job.csId, c.job.bayX, LANE_Y, LANE_Z, 0);
      if (c.jobs[0]) this.cs.set(c.jobs[0].csId, c.jobs[0].bayX, LANE_Y, LANE_Z, 0);
    }
  }

  _finishJob(c) {
    const job = c.job; if (!job) return;
    const cs = this.cs;
    if (this.ops.mode === 'load') { cs.set(job.csId, job.slot.x, job.slot.y, job.slot.z, 0); try { if (this.ops.onBoxPlaced) this.ops.onBoxPlaced(job); } catch (e) { console.error(e); } }
    else { cs.set(job.csId, job.bayX, LANE_Y, LANE_Z, 0); this._enqueueShuttle(job); }
    c.prevX = job.bayX; c.x = job.bayX; c.job = null;
    this.ops.done++;
    if (c.jobs.length) this._nextJob(c);
    try { if (this.ops.onBoxDone) this.ops.onBoxDone(job); } catch (e) { console.error(e); }
    if (this.ops.active && this.ops.done >= this.ops.total) {
      this.ops.active = false; const cb = this.ops.onDone; if (cb) cb();
    }
  }

  _enqueueShuttle(job) {
    const port = this.port; const slots = port.dropSlots; const slot = slots[port.dropUsed % slots.length]; port.dropUsed++;
    this.shuttles.push({ csId: job.csId, phase: 'wait', t: 0, truck: null, x0: job.bayX, z0: LANE_Z, tx: slot.x, tz: slot.z, ty: slot.y, dur: 2.1 + Math.random() * 0.5 });
  }

  _updateShuttles(dt) {
    const cs = this.cs;
    // assign trucks
    for (const s of this.shuttles) {
      if (s.phase !== 'wait') continue;
      const free = this.trucks.find((t) => !t.userData.busy);
      if (!free) break;
      free.userData.busy = true; s.truck = free; s.phase = 'run'; s.t = 0;
      s.path = [[s.x0, LANE_Z], [s.x0, -66], [s.tx, -66], [s.tx, s.tz]];
      s.lens = []; let tot = 0; for (let i = 0; i < 3; i++) { const l = Math.hypot(s.path[i + 1][0] - s.path[i][0], s.path[i + 1][1] - s.path[i][1]); s.lens.push(l); tot += Math.max(l, 0.001); }
      s.total = tot; free.visible = true; free.position.set(s.x0, 0, LANE_Z);
    }
    for (let i = this.shuttles.length - 1; i >= 0; i--) {
      const s = this.shuttles[i]; if (s.phase !== 'run') continue;
      s.t += dt / s.dur; const k = clamp(s.t, 0, 1); let d = k * s.total, seg = 0, u = 0;
      for (let j = 0; j < 3; j++) { if (d <= s.lens[j] || j === 2) { seg = j; u = clamp(d / Math.max(s.lens[j], 0.001), 0, 1); break; } d -= s.lens[j]; }
      const a = s.path[seg], b = s.path[seg + 1]; const x = lerp(a[0], b[0], u), z = lerp(a[1], b[1], u);
      const dx = b[0] - a[0], dz = b[1] - a[1]; const ry = Math.atan2(-dz, dx);
      s.truck.position.set(x, 0, z); s.truck.rotation.y = ry;
      cs.set(s.csId, x, LANE_Y, z, ry);
      if (s.t >= 1) {
        cs.set(s.csId, s.tx, s.ty, s.tz, 0); s.truck.visible = false; s.truck.userData.busy = false; s.truck.position.set(s.tx, 0, -80);
        s.phase = 'done'; this.shuttles.splice(i, 1);
      }
    }
  }

  _applyPose(c) {
    c.group.position.x = c.x; c.trolley.position.z = c.z; c.spreader.position.set(0, c.sY - BASE_Y, c.z);
    const top = 45.35, bot = c.sY - BASE_Y + 0.86;
    const h = Math.max(0.2, top - bot);
    for (const cb of c.cables) { cb.mesh.position.y = bot + h / 2; cb.mesh.position.z = c.z + cb.zOff; cb.mesh.scale.y = h; }
  }

  _updateCrane(c, dt) {
    const cs = this.cs; const ops = this.ops;
    if (c.delay > 0) { c.delay -= dt; this._applyPose(c); return; }
    if (!c.job) {
      // idle: return to rest pose
      const k = 1 - Math.exp(-1.6 * dt);
      c.z = lerp(c.z, LANE_Z, k); c.sY = lerp(c.sY, 15.5, k); c.x = lerp(c.x, c.restX, k * 0.7); c.prevX = c.x;
      this._applyPose(c); return;
    }
    c.t += dt * this.speed; const U = CYCLE;
    if (c.t >= U) { this._finishJob(c); if (!c.job) { this._applyPose(c); return; } }
    const u = Math.min(c.t, U); const job = c.job; const slot = job.slot; const bayX = job.bayX; const e = easeInOut;
    const gx = lerp(c.prevX, bayX, e(clamp(u / 0.10, 0, 1))); c.x = gx;
    const placeY = slot.y + 1.295, pickShipY = slot.y + 1.295;
    if (ops.mode === 'load') {
      let z = LANE_Z, sY = Y_TOP, attached = false, placed = false;
      if (u < 0.10) { z = LANE_Z; sY = Y_TOP; }
      else if (u < 0.22) { z = LANE_Z; sY = lerp(Y_TOP, LANE_TOP, e((u - 0.10) / 0.12)); }
      else if (u < 0.25) { z = LANE_Z; sY = LANE_TOP; }
      else if (u < 0.36) { z = LANE_Z; sY = lerp(LANE_TOP, Y_TOP, e((u - 0.25) / 0.11)); attached = true; }
      else if (u < 0.56) { z = lerp(LANE_Z, slot.z, e((u - 0.36) / 0.20)); sY = Y_TOP; attached = true; }
      else if (u < 0.70) { z = slot.z; sY = lerp(Y_TOP, placeY, e((u - 0.56) / 0.14)); attached = true; }
      else if (u < 0.73) { z = slot.z; sY = placeY; attached = true; placed = true; }
      else if (u < 0.84) { z = slot.z; sY = lerp(placeY, Y_TOP, e((u - 0.73) / 0.11)); placed = true; }
      else if (u < 1.04) { z = lerp(slot.z, LANE_Z, e((u - 0.84) / 0.20)); sY = Y_TOP; placed = true; }
      else { z = LANE_Z; sY = Y_TOP; placed = true; }
      c.z = z; c.sY = sY;
      if (attached) { if (placed && u >= 0.73) cs.set(job.csId, slot.x, slot.y, slot.z, 0); else cs.set(job.csId, gx, sY - 1.295, z, 0); }
      else cs.set(job.csId, bayX, LANE_Y, LANE_Z, 0);
    } else {
      let z = LANE_Z, sY = Y_TOP, attached = false, landed = false;
      if (u < 0.10) { z = LANE_Z; sY = Y_TOP; }
      else if (u < 0.24) { z = lerp(LANE_Z, slot.z, e((u - 0.10) / 0.14)); sY = Y_TOP; }
      else if (u < 0.38) { z = slot.z; sY = lerp(Y_TOP, pickShipY, e((u - 0.24) / 0.14)); }
      else if (u < 0.41) { z = slot.z; sY = pickShipY; }
      else if (u < 0.52) { z = slot.z; sY = lerp(pickShipY, Y_TOP, e((u - 0.41) / 0.11)); attached = true; }
      else if (u < 0.72) { z = lerp(slot.z, LANE_Z, e((u - 0.52) / 0.20)); sY = Y_TOP; attached = true; }
      else if (u < 0.86) { z = LANE_Z; sY = lerp(Y_TOP, LANE_TOP, e((u - 0.72) / 0.14)); attached = true; }
      else if (u < 0.89) { z = LANE_Z; sY = LANE_TOP; attached = true; landed = true; }
      else if (u < 1.00) { z = LANE_Z; sY = lerp(LANE_TOP, Y_TOP, e((u - 0.89) / 0.11)); landed = true; }
      else { z = LANE_Z; sY = Y_TOP; landed = true; }
      c.z = z; c.sY = sY;
      if (attached && !c.picked) { c.picked = true; if (this.ops.onBoxPick) { try { this.ops.onBoxPick(job); } catch (e) { console.error(e); } } }
      if (attached && !landed) cs.set(job.csId, gx, sY - 1.295, z, 0);
      else if (landed) cs.set(job.csId, bayX, LANE_Y, LANE_Z, 0);
    }
    this._applyPose(c);
  }

  update(dt, time, night) {
    // crane glows
    for (const c of this.cranes) {
      for (const g of c.glows) {
        let o = night * g.base * 0.62; if (g.blink) { const s = Math.sin(time * g.blink.speed * Math.PI + g.phase + c.index); o *= s > -0.15 ? 1 : 0.04; }
        g.sp.material.opacity = o; g.sp.visible = o > 0.01;
      }
      this._updateCrane(c, dt);
    }
    this._updateShuttles(dt);
    // ambient RTGs
    for (const r of this.rtgs) { const u = r.userData; const x = u.baseX + Math.sin(time * 0.045 + u.phase) * u.range; r.position.x = x; }
  }
}
