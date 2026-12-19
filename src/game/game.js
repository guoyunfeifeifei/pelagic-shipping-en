// Core game logic: contracts, cargo operations, pilotage, voyage simulation, events, economy and persistence.
import * as THREE from 'three';
import { clamp, lerp, damp, smoothstep, mod, angleDeltaDeg, headingToXZ, xzToHeading, haversineNm, easeInOut, fmtMoney, fmtDur, Emitter, makeRng } from '../core/utils.js';
import { PORTS, PORT_ORDER, WEATHERS, CARGO_TYPES, SHIPPERS, UPGRADES, upgradeCost, levelForXp } from './data.js';
import { HARBOR, Port } from '../world/port.js';
import { CARGO_SLOTS, BAY_X } from '../world/ship.js';

const SAVE_KEY = 'pelagic-save-v2';
const VOYAGE_TIME_BASE = 2000;
const REF_SPEED = 17.5;
export const TIME_MULS = [1, 2, 4];
const HULL_PTS = [[-90, 0], [-86, -11], [-86, 11], [-60, -14.5], [-60, 14.5], [-20, -14.8], [-20, 14.8], [20, -14.8], [20, 14.8], [52, -13.2], [52, 13.2], [76, -8.2], [76, 8.2], [90, 0]];

function crPath(pts, t) {
  const n = pts.length - 1; const f = clamp(t, 0, 1) * n; const i = Math.min(Math.floor(f), n - 1); const u = f - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
  const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
  return { x: cr(p0.x, p1.x, p2.x, p3.x), z: cr(p0.z, p1.z, p2.z, p3.z), h: cr(p0.h, p1.h, p2.h, p3.h) };
}

// ---------------------------------------------------------------- voyage events
const EVENTS = {
  storm_warning: {
    title: 'Tropical Storm Warning', tag: 'WEATHER BULLETIN · WEATHER ALERT', icon: 'storm', accent: '#ffb347',
    text: 'Weather fax shows a tropical storm developing 180 nm ahead, mean wind force 10, expected within a few hours. Slowing down stretches the passage; forcing through may damage the hull.',
    options: [
      { label: 'Slow Down & Ride It Out', sub: 'Max 12 kn · +5 h · fuel -10%', apply(v) { v.speedLimitMul = Math.min(v.speedLimitMul, 12 / REF_SPEED); v.extraHours += 5; v.fuelMul *= 0.9; return { text: 'The master orders reduced speed and the bow slices cleanly through the swell. Lashings creak, but everything holds fast.', fx: ['Time +5 h', 'Max 12 kn', 'Fuel -10%'] }; } },
      { label: 'Force Through at Full Speed', sub: 'Keep speed · fuel +12% · risk of hull damage', apply(v, g) { v.fuelMul *= 1.12; const dmg = Math.round(7 * (1 - g.s.upgrades.nav * 0.07) + g.rand() * 7); g.s.hull = Math.max(8, g.s.hull - dmg); g.bus.emit('shake', { strength: 1.5 }); return { text: 'The ship rolls violently in the storm as successive waves crash over the forecastle and the hull shudders under the impact.', fx: ['Hull damage -' + dmg + '%', 'Fuel +12%'] }; } },
      { label: 'Detour Around the Storm', sub: 'Steer clear of the centre · +12 h · fuel +5%', apply(v) { v.extraHours += 12; v.fuelMul *= 1.05; return { text: 'You choose the safer track, spending extra fuel and time, but ship and cargo come through unharmed.', fx: ['Time +12 h', 'Fuel +5%'] }; } },
    ],
  },
  engine_hot: {
    title: 'Engine Cooling Water Running Hot', tag: 'ENGINE ROOM · ENGINE ALARM', icon: 'engine', accent: '#ff7a59',
    text: 'No. 3 cylinder cooling-water outlet temperature keeps climbing. The chief engineer suspects a blocked seawater cooler strainer. The main engine note sounds heavier than usual.',
    options: [
      { label: 'Slow Down & Overhaul', sub: '+4 h · fix it properly', apply(v) { v.extraHours += 4; return { text: 'The engine drops to half ahead while the crew strip and clean the cooler in the hot engine room. Temperatures fall back to normal and the engine picks up cleanly.', fx: ['Time +4 h'] }; } },
      { label: 'Hold Speed', sub: 'No delay · 50% chance of power reduction', apply(v, g) { if (g.rand() < 0.5) { v.speedLimitMul = Math.min(v.speedLimitMul, 13 / REF_SPEED); v.extraHours += 3; return { text: 'Cooling water keeps rising until the engine protection cuts power. You limp toward port with the schedule slipping away.', fx: ['Max 13 kn', 'Time +3 h'] }; } return { text: 'The chief doubles the rounds and the seawater strainer just copes with the load. A close call.', fx: ['No breakdown'] }; } },
    ],
  },
  pirate_zone: {
    title: 'Piracy Warning Area', tag: 'MARITIME SECURITY · SECURITY', icon: 'alert', accent: '#ff5470',
    text: 'UKMTO advisory: several merchant ships have been attacked in these waters recently, and an unidentified speedboat shadowed a passing freighter 40 nm away. The master asks you to choose between three options.',
    options: [
      { label: 'Request Naval Escort', sub: '+6 h · safe passage', apply(v) { v.extraHours += 6; return { text: 'A naval escort arrives at the rendezvous and accompanies the ship through the warning area. The sight of the warship on the horizon lets everyone breathe again.', fx: ['Time +6 h'] }; } },
      { label: 'Run at Full Speed', sub: 'Fuel +8% · 30% chance of attack damage', apply(v, g) { v.fuelMul *= 1.08; if (g.rand() < 0.3) { g.s.hull = Math.max(8, g.s.hull - 6); g.pay(12000, 'Security incident'); return { text: 'A speedboat closes on the starboard side and opens fire, damaging deck equipment. You order hard rudder and sound the alarm until the attackers break off.', fx: ['Hull damage -6%', 'Cost $12,000'] }; } return { text: 'You order full speed through the warning area. Lookouts spot a suspicious speedboat in the distance, but it turns away into the night, wary of your speed.', fx: ['Fuel +8%'] }; } },
      { label: 'Detour Farther Offshore', sub: '+10 h · fuel +6%', apply(v) { v.extraHours += 10; v.fuelMul *= 1.06; return { text: 'You steer well clear of the usual track, adding hundreds of miles. Fuel and schedule both suffer, but the ship is safe.', fx: ['Time +10 h', 'Fuel +6%'] }; } },
    ],
  },
  lashing_loose: {
    title: 'Container Lashings Working Loose', tag: 'DECK REPORT · CARGO SECURITY', icon: 'box', accent: '#4cc9f0',
    text: 'The duty seaman reports that after the heavy swell, lashing rods on an outboard stack at Bay 5 have slackened and boxes are shifting slightly in the wind.',
    options: [
      { label: 'Send Crew to Re-secure', sub: '+2 h · overtime $1,200', apply(v, g) { v.extraHours += 2; g.pay(1200, 'Crew overtime'); return { text: 'The bosun and his team work their way along the deck and re-tighten twistlocks and lashing rods on safety lines. The danger is cleared.', fx: ['Time +2 h', 'Cost $1,200'] }; } },
      { label: 'Leave It for Now', sub: 'No delay · 45% chance of cargo claim', apply(v, g) { if (g.rand() < 0.45) { const loss = Math.min(Math.round(g.s.contract.revenue * 0.07 / 100) * 100, Math.max(0, Math.round(g.s.cash - 500))); g.pay(loss, 'Cargo claim'); return { text: 'After one heavy wave, two container doors are forced open and part of the cargo is damaged by water. The shipper files a claim.', fx: ['Cargo claim -' + fmtMoney(loss)] }; } return { text: 'Nothing shifts again before arrival. You make a mental note to deal with such reports immediately next time.', fx: ['No loss'] }; } },
    ],
  },
  reefer_alarm: {
    title: 'Reefer Temperature Alarm', tag: 'CARGO WATCH · REEFER ALARM', icon: 'snow', accent: '#43d9a3',
    text: 'Cargo monitoring shows the temperature rising slowly in three reefer boxes — likely the refrigeration units tripped because of voltage fluctuation on the ship’s grid.',
    options: [
      { label: 'Switch to Emergency Power & Service', sub: '+1.5 h · repair $800', apply(v, g) { v.extraHours += 1.5; g.pay(800, 'Reefer repair'); return { text: 'The electrician redistributes the switchboard load and replaces a protection module. Compressors restart on all three reefers and temperatures begin to fall.', fx: ['Time +1.5 h', 'Cost $800'] }; } },
      { label: 'Deal With It in Port', sub: 'No delay · 50% chance of cargo loss', apply(v, g) { if (g.rand() < 0.5) { const loss = Math.min(Math.round(g.s.contract.revenue * 0.09 / 100) * 100, Math.max(0, Math.round(g.s.cash - 500))); g.pay(loss, 'Cargo claim'); return { text: 'Inspection on arrival finds part of the perishable cargo spoiled. After talks with the shipper and insurers, the owner pays a share of the claim.', fx: ['Cargo claim -' + fmtMoney(loss)] }; } return { text: 'The refrigeration units restart on their own a few minutes later and box temperatures return to set point.', fx: ['No loss'] }; } },
    ],
  },
  filter: {
    title: 'Fuel Filter Differential Pressure High', tag: 'ENGINE ROOM · FUEL SYSTEM', icon: 'filter', accent: '#ffb347',
    text: 'Differential pressure across the fine fuel filter after the purifier keeps rising and engine fuel pressure is fluctuating. The usual cause is dirt or sludge in the fuel.',
    options: [
      { label: 'Switch to Standby Filter', sub: '+1 h · solved for good', apply(v) { v.extraHours += 1; return { text: 'The engine crew switch to the standby filter and clean the element. Fuel pressure returns to normal and the main engine settles into a smooth note.', fx: ['Time +1 h'] }; } },
      { label: 'Keep a Close Watch', sub: 'No delay · fuel +9%', apply(v) { v.fuelMul *= 1.09; return { text: 'The engine keeps running, but combustion efficiency drops noticeably and the funnel puts out darker smoke than usual.', fx: ['Fuel +9%'] }; } },
    ],
  },
  rescue: {
    title: 'Distress Call Received at Sea', tag: 'GMDSS · DISTRESS', icon: 'lifebuoy', accent: '#5fd0e0',
    text: 'Channel 16 VHF carries a broken distress call: a small fishing boat has lost power and is taking water, with six fishermen on board, about 35 nm away.',
    options: [
      { label: 'Alter Course to Assist', sub: '+5 h · maritime award $18,000 · +120 XP', apply(v, g) { v.extraHours += 5; g.pay(-18000, 'Salvage award'); g.s.xp += 120; return { text: 'You turn the freighter toward the position and launch the rescue boat; all six fishermen are recovered. The maritime authority sends a commendation and the crew walks a little taller.', fx: ['Time +5 h', 'Award +$18,000', 'XP +120'] }; } },
      { label: 'Report to MRCC and Continue', sub: 'Professional SAR units take over', apply() { return { text: 'You relay the distress position to the rescue centre and keep a listening watch. The ship resumes its passage, though the bridge stays quiet for a while.', fx: ['No impact'] }; } },
    ],
  },
  favorable: {
    title: 'Favourable Current Band', tag: 'WEATHER ROUTING · ROUTING', icon: 'wind', accent: '#90be6d',
    text: 'Weather routing advises a favourable current band ahead streaming at 1.8 kn; adjusting course to join it will save fuel and cut passage time.',
    options: [
      { label: 'Join the Current Band', sub: 'Fuel -8% · time -2 h', apply(v) { v.fuelMul *= 0.92; v.extraHours = Math.max(0, v.extraHours - 2); return { text: 'The ship rides the current smoothly; GPS shows nearly a knot more speed over the ground while the engine load eases.', fx: ['Fuel -8%', 'Time -2 h'] }; } },
    ],
  },
  congestion: {
    title: 'Berth Congestion at Destination', tag: 'PORT AGENT · BERTH BOOKING', icon: 'anchor', accent: '#ffb347',
    text: 'The port agent calls: container berths at the destination are congested after a delayed previous vessel. On the normal queue the ship will wait about 4 hours at anchor on arrival.',
    options: [
      { label: 'Join the Queue at Anchor', sub: '+4 h', apply(v) { v.extraHours += 4; return { text: 'The freighter anchors in the roads while quay cranes blaze in the distance. Four hours later the pilot finally comes aboard.', fx: ['Time +4 h'] }; } },
      { label: 'Pay for Priority Berthing', sub: 'Cost $8,500 · straight alongside', apply(v, g) { if (g.s.cash < 8500) { v.extraHours += 4; return { text: 'The company lacks the cash, so the ship takes its place in the normal queue.', fx: ['Time +4 h'] }; } g.pay(8500, 'Priority berthing fee'); return { text: 'The agent quickly fixes a berth window: the ship goes straight alongside on arrival and wins back precious schedule.', fx: ['Cost $8,500'] }; } },
    ],
  },
};

export class Game {
  constructor(world) {
    this.world = world; this.scene = world.scene; this.sky = world.sky; this.ocean = world.ocean; this.ship = world.ship; this.cs = world.cs;
    this.bus = new Emitter(); this.events = this.bus;
    this.port = null; this.quality = world.quality ?? 2; this.debugNoSave = world.noSave === true;
    this.s = this.defaultState(); this.nav = this.defaultNav(); this.activeEvent = null; this.cutscene = null; this.lastVoyage = null; this.lastResult = null;
    this.collisionCooldown = 0; this.saveTimer = 8; this.dispSpeed = 0; this.rainAmount = 0; this.rainSpeedMul = 1;
    this.shipDyn = { y: 0, pitch: 0, roll: 0, loaded: false }; this.harborWeather = { cloud: 0.3, storm: 0, rain: 0, haze: 0.3 };
    this.uiTime = 0; this.radioMsg = null; this.radioTimer = 0;
    this.shipBound = new Map(); this._m1 = new THREE.Matrix4(); this._m2 = new THREE.Matrix4(); this._v1 = new THREE.Vector3();
  }
  _slotWorld(slot, out) { out = out || this._v1; out.set(slot.x, slot.y, slot.z); return this.ship.tilt.localToWorld(out); }
  _slotWorldCopy(slot) { const v = this._slotWorld(slot, new THREE.Vector3()); return { x: v.x, y: v.y, z: v.z }; }

  defaultState() {
    return {
      cash: 260000, xp: 0, fuel: 340, hull: 100, upgrades: { engine: 0, hull: 0, eco: 0, nav: 0 },
      portId: 'shanghai', stage: 'moored', direction: null, contract: null, cargoLoaded: false, loadedBoxes: 0, totalBoxes: 0, opsKind: null,
      gameHours: 0, acceptedAt: 0, voyages: 0, totalProfit: 0, totalRevenue: 0, seed: 20261219, rngState: 20261219,
      offers: [], offersPort: null, log: [], timeMul: 1, speedLevel: 1, justArrived: false, started: false,
      stats: { events: 0, storms: 0, rescues: 0, boxes: 0 },
    };
  }
  defaultNav() { return { x: 0, z: HARBOR.berthZ, heading: HARBOR.berthHeading, speed: 0, speedTarget: 0, rudder: 0, yawRate: 0, throttleIdx: 1, auto: false, wpIndex: 0, bow: 0 }; }

  // deterministic RNG stored in state
  rand() { let t = this.s.rngState = (this.s.rngState + 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

  get def() { return PORTS[this.s.portId]; }
  get capacityTeu() { return 200 + this.s.upgrades.hull * 40; }
  get capacityBoxes() { return Math.min(192, this.capacityTeu / 2); }
  get fuelCap() { return 420; }
  get levelInfo() { return levelForXp(this.s.xp); }
  voyageSpeed(level) { return [14.5, 17.5, 21.0][level] + this.s.upgrades.engine * 0.6; }
  tonsPerDay(speed) { return 11.5 * (1 - this.s.upgrades.eco * 0.08) * Math.pow(Math.max(0, speed) / REF_SPEED, 3); }

  pay(amount, reason) { this.s.cash -= amount; if (this.s.voyage) this.s.voyage.cashDelta -= amount; return amount; }
  addLog(text, type = 'info') { this.s.log.unshift({ t: this.s.gameHours, text, type }); if (this.s.log.length > 80) this.s.log.length = 80; this.bus.emit('log', this.s.log[0]); }
  radio(text, speaker = 'Pilot') { this.radioMsg = { text, speaker }; this.radioTimer = 7; this.bus.emit('radio', this.radioMsg); }
  toast(text, type = 'info') { this.bus.emit('toast', { text, type }); }
  emitChange(reason = '') { this.bus.emit('change', reason); }

  // ------------------------------------------------------------ contract market
  refreshOffers(force = false) {
    if (!force && this.s.offersPort === this.s.portId && this.s.offers.length) return;
    this.s.offers = []; const originId = this.s.portId;
    for (let i = 0; i < 5; i++) this.s.offers.push(this.makeOffer(originId));
    this.s.offersPort = originId;
    this.emitChange('offers');
  }

  makeWeatherPlan(distNm) {
    const r = this.rand(); let risk = r < 0.42 ? 'calm' : r < 0.78 ? 'squall' : 'storm';
    if (distNm < 900) risk = r < 0.6 ? 'calm' : 'squall';
    const j = () => (this.rand() - 0.5) * 0.06;
    let plan;
    if (risk === 'calm') plan = [{ t: 0, w: 'clear' }, { t: clamp(0.34 + j(), 0.2, 0.5), w: this.rand() < 0.55 ? 'partly' : 'overcast' }, { t: 0.74 + j(), w: 'clear' }];
    else if (risk === 'squall') plan = [{ t: 0, w: this.rand() < 0.5 ? 'partly' : 'overcast' }, { t: 0.3 + j(), w: 'overcast' }, { t: 0.42 + j(), w: 'rain' }, { t: 0.6 + j(), w: 'overcast' }, { t: 0.74 + j(), w: 'partly' }];
    else plan = [{ t: 0, w: 'partly' }, { t: 0.2 + j(), w: 'overcast' }, { t: 0.31 + j(), w: 'rain' }, { t: 0.41 + j(), w: 'storm' }, { t: 0.56 + j(), w: 'storm' }, { t: 0.65 + j(), w: 'rain' }, { t: 0.76 + j(), w: 'overcast' }, { t: 0.87 + j(), w: 'partly' }];
    plan = plan.map((p) => ({ t: clamp(p.t, 0, 0.98), w: p.w })).sort((a, b) => a.t - b.t); plan[0].t = 0;
    const label = risk === 'calm' ? 'Calm' : risk === 'squall' ? 'Squalls' : 'Storm';
    return { plan, risk, riskLabel: label };
  }

  makeEventSchedule(distNm, risk, cargo) {
    const ev = [];
    if (risk === 'storm') ev.push({ t: 0.27, id: 'storm_warning', done: false });
    if (risk === 'storm' || risk === 'squall') { if (cargo.id === 'reefer') ev.push({ t: 0.5, id: 'reefer_alarm', done: false }); else ev.push({ t: 0.52, id: 'lashing_loose', done: false }); }
    const pool = ['filter', 'rescue', 'favorable'];
    if (distNm > 2400) pool.push('pirate_zone');
    if (risk === 'calm' || this.rand() < 0.5) pool.push('engine_hot');
    const id2 = pool[Math.floor(this.rand() * pool.length)];
    ev.push({ t: 0.36 + this.rand() * 0.2, id: id2, done: false });
    if (this.rand() < 0.42) ev.push({ t: 0.89, id: 'congestion', done: false });
    ev.sort((a, b) => a.t - b.t);
    const seen = new Set(), out = [];
    for (const e of ev) { if (seen.has(e.id)) continue; seen.add(e.id); out.push(e); }
    return out.slice(0, 3);
  }

  makeOffer(originId) {
    const origin = PORTS[originId];
    const dests = PORT_ORDER.filter((id) => id !== originId);
    const destId = dests[Math.floor(this.rand() * dests.length)]; const dest = PORTS[destId];
    const distNm = Math.round(haversineNm(origin, dest) * 1.13 + 28);
    const cargo = CARGO_TYPES[Math.floor(this.rand() * CARGO_TYPES.length)];
    const level = this.levelInfo.level; const cap = this.capacityTeu;
    let maxTeu = Math.min(cap, 64 + level * 26 + Math.min(40, this.s.voyages * 4)); maxTeu = Math.max(48, Math.floor(maxTeu / 2) * 2);
    let teu;
    if (maxTeu >= 120 && this.rand() < 0.28) teu = Math.min(cap, maxTeu) - Math.floor(this.rand() * 3) * 2;
    else teu = 2 * Math.floor(lerp(18, maxTeu / 2, Math.pow(this.rand(), 0.8)));
    teu = clamp(teu, 24, cap); if (teu % 2) teu -= 1;
    const { plan, risk, riskLabel } = this.makeWeatherPlan(distNm);
    const rateBase = 480 + this.rand() * 95;
    const riskMult = 1 + (risk === 'storm' ? 0.22 : risk === 'squall' ? 0.1 : 0);
    const navTier = this.s.upgrades.nav;
    const revenue = Math.round(teu * (distNm / 1000) * rateBase * cargo.rate * riskMult * (1 + navTier * 0.05) / 10) * 10 + teu * 30;
    const stdSpeed = this.voyageSpeed(1);
    const transitH = distNm / stdSpeed;
    const deadlineHours = Math.round(transitH * 1.38 + 8);
    const portFees = Math.round(2200 + teu * 5.2 + distNm * 0.42);
    const fuelEst = Math.round(this.tonsPerDay(REF_SPEED) * (transitH * 1.06 / 24) * 10) / 10;
    const fuelCost = Math.round(fuelEst * origin.fuelPrice);
    const xp = Math.round(40 + teu * 1.1 + distNm / 55 + (risk === 'storm' ? 40 : 0));
    const shipper = SHIPPERS[Math.floor(this.rand() * SHIPPERS.length)];
    const events = this.makeEventSchedule(distNm, risk, cargo);
    return { id: 'C' + Math.floor(this.rand() * 1e9).toString(36).toUpperCase(), origin: originId, dest: destId, cargoId: cargo.id, teu, boxes: teu / 2, shipper, distNm, revenue, deadlineHours, portFees, fuelEst, fuelCost, xp, risk, riskLabel, weatherPlan: plan, events, fuelBought: 0, estProfit: revenue - portFees - fuelCost };
  }

  acceptOffer(id) {
    const s = this.s; if (s.stage !== 'moored' || s.contract) return false;
    const o = s.offers.find((x) => x.id === id); if (!o) return false;
    if (o.teu > this.capacityTeu) { this.toast('Cargo volume exceeds the ship’s capacity', 'warn'); return false; }
    s.contract = JSON.parse(JSON.stringify(o)); s.contract.fuelBought = 0; s.acceptedAt = s.gameHours; s.cargoLoaded = false; s.loadedBoxes = 0; s.totalBoxes = o.boxes; s.justArrived = false;
    this.addLog('Contract signed with ' + o.shipper + ': ' + o.teu + ' TEU of ' + CARGO_TYPES.find((c) => c.id === o.cargoId).name + ', ' + PORTS[o.origin].short + ' → ' + PORTS[o.dest].short, 'contract');
    this.radio(o.shipper + ': Contract signed — please arrange loading as soon as possible.', 'Dispatch');
    this.world.audio?.play('accept');
    this.emitChange('accepted'); this.save(); return true;
  }
  cancelContract() {
    const s = this.s; if (s.stage !== 'moored' || !s.contract || s.cargoLoaded) return;
    s.cash = Math.max(0, s.cash - 2500); s.contract = null; s.loadedBoxes = 0; s.totalBoxes = 0;
    this.addLog('Contract cancelled — cancellation fee $2,500', 'warn'); this.toast('Contract cancelled — $2,500 fee deducted', 'warn'); this.emitChange('cancel'); this.save();
  }

  // ------------------------------------------------------------ cargo operations
  _tileFor() { const r = this.rand(); return r < 0.3 ? 0 : r < 0.5 ? 1 : r < 0.68 ? 2 : r < 0.84 ? 3 : 4; }

  startLoading() {
    const s = this.s; if (s.stage !== 'moored' || !s.contract || s.cargoLoaded || !this.port) return;
    const c = s.contract; const jobs = []; s.cargoIds = [];
    this.ship.root.updateMatrixWorld(true);
    for (let i = 0; i < c.boxes; i++) {
      const slot = CARGO_SLOTS[i];
      const id = this.cs.alloc({ x: -999, y: -200, z: -999, tile: this._tileFor(), bright: 0.88 + this.rand() * 0.12 });
      s.cargoIds[i] = id;
      jobs.push({ csId: id, bay: slot.bay, bayX: BAY_X[slot.bay], slot: this._slotWorldCopy(slot), local: { x: slot.x, y: slot.y, z: slot.z }, index: i });
    }
    s.stage = 'loading'; s.opsKind = 'load'; s.loadedBoxes = 0;
    this.port.cargo.startCargo({ mode: 'load', jobs, cs: this.cs, onBoxPlaced: (job) => { this.shipBound.set(job.csId, job.local); }, onBoxDone: () => { s.loadedBoxes++; this.world.audio?.play('craneBeep'); this.bus.emit('cargo-progress'); }, onDone: () => this.finishLoading() });
    this.addLog('Quay cranes begin loading: ' + c.boxes + ' slots (' + c.teu + ' TEU)', 'ops'); this.radio('Cargo superintendent: All four quay cranes are working — mind safety on the ship-shore interface.', 'Terminal Control');
    this.world.audio?.play('crane'); this.emitChange('loading'); this.save();
  }
  finishLoading() {
    const s = this.s; if (s.stage !== 'loading') return;
    s.stage = 'moored'; s.opsKind = null; s.cargoLoaded = true; s.loadedBoxes = s.contract.boxes;
    this.addLog('Loading complete: ' + s.contract.teu + ' TEU loaded and lashed', 'ops');
    this.radio('Chief Officer: All slots loaded and lashings checked — ready to request departure.', 'Chief Officer'); this.world.audio?.play('success');
    this.emitChange('loaded'); this.save();
  }
  get opsProgress() { const c = this.port?.cargo?.ops; if (!c) return 0; return c.total ? c.done / c.total : 0; }

  requestDeparture() {
    const s = this.s; if (s.stage !== 'moored' || !s.cargoLoaded || !s.contract) return;
    const c = s.contract; s.cash -= c.portFees;
    this.addLog('Departure formalities cleared — port dues ' + fmtMoney(c.portFees) + ' paid', 'port');
    s.stage = 'unberthing'; this.nav.auto = false; this.nav.speed = 0; this.nav.rudder = 0;
    this.cutscene = { mode: 'unberth', t: 0, dur: 9.5 };
    this.radio('Pilot: Tugs are made fast fore and aft. Let go the spring lines — PELAGIC HORIZON, stand by to unberth.', 'Pilot');
    this.world.audio?.play('horn');
    this.emitChange('unberth'); this.save();
  }

  startVoyage() {
    const s = this.s, c = s.contract;
    const v = {
      origin: c.origin, dest: c.dest, distNm: c.distNm, baseHours: c.distNm / REF_SPEED, extraHours: 0, elapsedH: 0, progress: 0,
      speedLevel: s.speedLevel, speedLimitMul: 1, fuelMul: 1, speedMul: 1, timeMul: s.timeMul, weatherPlan: c.weatherPlan,
      events: c.events.map((e) => ({ ...e })), fuelStart: s.fuel, fuelBurned: 0, cashDelta: 0, visualHours: 0,
      startSkyHours: this.sky.hours, emergency: false, wx: null, speedKn: 0,
    };
    s.voyage = v; s.stage = 'voyage'; s.direction = null; this.cutscene = null; this.world.tugs?.hideAll();
    if (this.port) { this.port.dispose(); this.port = null; }
    this.cs.reset(); this.cs.dirty = true; this.spawnShipCargoVisual(c.boxes);
    this.ocean.setMode('ocean');
    this.addLog('PELAGIC HORIZON clears the harbor for open sea — destination ' + PORTS[c.dest].name + ', ' + Math.round(c.distNm).toLocaleString('en-US') + ' nm ahead', 'voyage');
    this.radio('Master: Engines at sea speed, weather routing switched on. Stations for sea passage.', 'Master');
    this.world.audio?.play('horn'); this.world.audio?.play('success');
    this.bus.emit('voyage-start', null);
    this.emitChange('voyage'); this.save();
  }

  sampleWeather(plan, p) {
    let i = 0; for (let k = 0; k < plan.length; k++) if (p >= plan[k].t) i = k;
    const cur = WEATHERS[plan[i].w]; const next = plan[i + 1] ? WEATHERS[plan[i + 1].w] : cur;
    const segEnd = plan[i + 1] ? plan[i + 1].t : 1.02; const segStart = plan[i].t; const span = Math.max(0.02, segEnd - segStart);
    const k = plan[i + 1] ? smoothstep(segEnd - span * 0.22, segEnd, p) : 0;
    const mix = (key) => lerp(cur[key], next[key], k);
    return { id: k > 0.5 ? next.id : cur.id, label: k > 0.5 ? next.label : cur.label, cloud: mix('cloud'), storm: mix('storm'), rain: mix('rain'), haze: mix('haze'), amp: mix('amp'), chop: mix('chop'), k };
  }

  updateVoyage(dt, time) {
    const s = this.s, v = s.voyage; if (!v) return;
    const w = this.sampleWeather(v.weatherPlan, v.progress); v.wx = w;
    const baseSp = this.voyageSpeed(v.speedLevel) * v.speedLimitMul * v.speedMul;
    const effSp = baseSp * (1 - 0.10 * w.storm);
    v.speedKn = effSp;
    const activeEvent = !!this.activeEvent;
    if (!activeEvent) {
      const dh = (dt * VOYAGE_TIME_BASE * v.timeMul) / 3600;
      v.elapsedH += dh; s.gameHours += dh;
      v.progress += (effSp * dh) / (v.distNm + REF_SPEED * v.extraHours);
      const burn = 11.5 * (1 - s.upgrades.eco * 0.08) * Math.pow(baseSp / REF_SPEED, 3) * v.fuelMul * (dh / 24);
      s.fuel -= burn; v.fuelBurned += burn;
      if (s.fuel <= 0.5 && !v.emergency) {
        v.emergency = true; s.fuel = 12; s.cash -= 45000; v.cashDelta -= 45000; v.extraHours += 10;
        this.addLog('Fuel exhausted! Emergency bunker tanker called — $45,000 and 10 hours lost', 'warn');
        this.toast('Out of fuel! Emergency bunkering $45,000', 'danger'); this.radio('Chief Engineer: Main engine stopped! Tanks are dry — requesting emergency bunkers!', 'Chief Engineer');
      }
      for (const ev of v.events) { if (!ev.done && v.progress >= ev.t) { ev.done = true; this.openEvent(ev.id); break; } }
      if (v.progress >= 1 && !this.activeEvent) { this.beginArrival(); return; }
    }
    v.visualHours += dt * 0.03;
    this.sky.setTimeOfDay((v.startSkyHours + v.visualHours) % 24, { maxElev: 56, sunrise: 6, sunset: 18, southern: false, moonAz: 210, moonEl: 34 });
    this.sky.setWeather({ cloud: w.cloud, storm: w.storm, rain: w.rain, haze: w.haze });
    this.ocean.setMode('ocean');
    this.ocean.setSeaState({ amp: w.amp, storm: w.storm, rain: w.rain, chop: w.chop, wake: clamp(effSp / 18, 0.35, 1), spec: 1 });
    this.rainAmount = w.rain; this.rainSpeedMul = 1 + w.storm * 0.6;
    this.harborWeather = { cloud: w.cloud, storm: w.storm, rain: w.rain, haze: w.haze };
    this.dispSpeed = effSp;
  }

  openEvent(id) {
    const def = EVENTS[id]; if (!def) return;
    this.activeEvent = { id, def, resolved: false, outcome: null, effects: [], chosen: null };
    this.s.stats.events++; this.bus.emit('event-open', this.activeEvent);
    this.world.audio?.play('alarm');
  }
  resolveEvent(optIndex) {
    const ae = this.activeEvent; if (!ae || ae.resolved) return;
    const opt = ae.def.options[optIndex]; if (!opt) return;
    const res = opt.apply(this.s.voyage, this) || { text: '', fx: [] };
    ae.resolved = true; ae.outcome = res.text; ae.effects = res.fx || []; ae.chosen = opt.label;
    this.addLog('[' + ae.def.title + '] Chose “' + opt.label + '” — ' + res.text, 'event');
    this.world.audio?.play('click'); this.bus.emit('event-resolved', ae); this.emitChange('event');
  }
  closeEvent() { if (!this.activeEvent || !this.activeEvent.resolved) return; this.activeEvent = null; this.bus.emit('event-close'); this.emitChange('event'); }

  beginArrival() {
    const s = this.s, v = s.voyage; this.lastVoyage = v;
    const destDef = PORTS[v.dest]; s.offers = []; s.offersPort = null;
    this.loadPort(v.dest, { mood: false });
    s.stage = 'harbor_arrive'; s.direction = 'in'; s.voyage = null; s.timeMul = 1; s.speedLevel = 1;
    this.nav = { x: 0, z: 880, heading: 0, speed: 7.8, speedTarget: 7.8, rudder: 0, yawRate: 0, throttleIdx: 2, auto: true, wpIndex: 0, bow: 0 };
    this.applyPortMood();
    const hours = v.elapsedH + v.extraHours;
    this.addLog('After ' + fmtDur(hours) + ' under way, arrived at ' + destDef.name + ' pilot station', 'voyage');
    this.radio('Pilot: PELAGIC HORIZON, welcome to ' + destDef.short + '. Pilot is aboard — keep to mid-channel.', 'Pilot');
    this.world.audio?.play('horn');
    this.bus.emit('arrival', { portId: v.dest, def: destDef });
    this.emitChange('arrival'); this.save();
  }

  // ------------------------------------------------------------ environment & ports
  applyPortMood() {
    const def = this.def, mood = def.mood, w = mood.weather;
    this.sky.setTimeOfDay(mood.hours, { maxElev: mood.maxElev, sunrise: mood.sunrise, sunset: mood.sunset, southern: mood.southern, moonAz: mood.moonAz, moonEl: mood.moonEl });
    this.sky.setWeather({ cloud: w.cloud, storm: w.storm, rain: w.rain, haze: w.haze });
    this.harborWeather = { ...w };
    this.ocean.setMode('harbor');
    this.ocean.setSeaState({ amp: 0.1 + w.storm * 0.55 + w.rain * 0.1, storm: w.storm, rain: w.rain, chop: 0.62, wake: 0, spec: 1 });
    this.rainAmount = w.rain; this.rainSpeedMul = 1;
  }

  loadPort(portId, opts = {}) {
    if (this.port) { this.port.dispose(); this.port = null; }
    this.cs.reset(); this.cs.dirty = true; this.shipBound.clear();
    const def = PORTS[portId];
    this.port = new Port(this.scene, this.cs, def, this.quality);
    this.world.portDef = def; this.s.portId = portId;
    if (this.s.contract && this.s.cargoLoaded && this.s.loadedBoxes > 0) this.spawnShipCargoVisual(this.s.loadedBoxes);
    if (opts.mood !== false) this.applyPortMood();
  }

  spawnShipCargoVisual(nBoxes) {
    const rng = makeRng(4211 + Math.floor(nBoxes));
    this.s.cargoIds = []; this.shipBound.clear();
    for (let i = 0; i < nBoxes; i++) {
      const slot = CARGO_SLOTS[i];
      const id = this.cs.alloc({ x: 0, y: -500, z: 0, tile: Math.floor(rng() * 5), bright: 0.86 + rng() * 0.14 });
      this.s.cargoIds[i] = id; this.shipBound.set(id, { x: slot.x, y: slot.y, z: slot.z });
    }
  }

  // ------------------------------------------------------------ cutscenes (tugs)
  updateCutscene(dt) {
    const cs = this.cutscene; if (!cs) return;
    cs.t += dt; const u = clamp(cs.t / cs.dur, 0, 1);
    const path = cs.mode === 'unberth' ? HARBOR.unberthPath : HARBOR.berthPath;
    const p = crPath(path, cs.mode === 'unberth' ? u : easeInOut(u));
    this.nav.x = p.x; this.nav.z = p.z; this.nav.heading = mod(p.h, 360); this.nav.speed = 0.6; this.nav.yawRate = 0; this.nav.rudder = 0;
    const H = p.h * Math.PI / 180, dirx = Math.sin(H), dirz = -Math.cos(H), rx = Math.cos(H), rz = Math.sin(H);
    const local = (lx, lz) => ({ x: p.x + lx * dirx + lz * rx, z: p.z + lx * dirz + lz * rz });
    const tugs = this.world.tugs;
    if (tugs) {
      const a = local(cs.mode === 'unberth' ? 48 : 54, cs.mode === 'unberth' ? 34 : 27), b = local(cs.mode === 'unberth' ? -46 : -50, cs.mode === 'unberth' ? 34 : 29);
      tugs.setTarget(0, a.x, a.z, p.h + (cs.mode === 'unberth' ? -108 : -74), this.ocean.heightAt(a.x, a.z) + 0.05);
      tugs.setTarget(1, b.x, b.z, p.h + (cs.mode === 'unberth' ? 112 : 72), this.ocean.heightAt(b.x, b.z) + 0.05);
    }
    if (cs.t >= cs.dur) {
      if (cs.mode === 'unberth') {
        this.cutscene = null; this.s.stage = 'harbor_sail'; this.s.direction = 'out';
        this.nav.x = HARBOR.unberthTo.x; this.nav.z = HARBOR.unberthTo.z; this.nav.heading = 90; this.nav.speed = 3.2; this.nav.auto = true; this.nav.wpIndex = 0; this.nav.throttleIdx = 2;
        tugs?.hideAll();
        this.radio('Pilot: Tugs singled up — PELAGIC HORIZON is yours. Follow the buoyed channel to the harbor limit.', 'Pilot');
        this.addLog('Tugs have unberthed the ship — entering the outbound channel', 'ops'); this.emitChange('harbor_sail');
      } else { this.cutscene = null; this.finishBerthing(); }
    }
  }

  finishBerthing() {
    const s = this.s; s.stage = 'moored'; s.direction = null; s.justArrived = true; s.opsKind = null;
    this.nav = { x: HARBOR.berthTo.x, z: HARBOR.berthTo.z, heading: 90, speed: 0, speedTarget: 0, rudder: 0, yawRate: 0, throttleIdx: 1, auto: false, wpIndex: 0, bow: 0 };
    this.world.tugs?.hideAll();
    this.addLog('Berthing complete — all lines secured and gangway in place', 'ops');
    this.radio('Chief Officer: Fore and aft lines are fast, rigging the gangway. Requesting discharge from the terminal.', 'Chief Officer'); this.world.audio?.play('horn');
    this.emitChange('berthed'); this.save();
  }

  // ------------------------------------------------------------ harbor navigation
  engageAutopilot() {
    const s = this.s; if (s.stage !== 'harbor_sail' && s.stage !== 'harbor_arrive') return;
    const wps = s.direction === 'out' ? HARBOR.outbound : HARBOR.inbound;
    let best = 0, bd = 1e9; for (let i = 0; i < wps.length; i++) { const d = Math.hypot(wps[i].x - this.nav.x, wps[i].z - this.nav.z); if (d < bd) { bd = d; best = i; } }
    this.nav.wpIndex = Math.min(best, wps.length - 1); this.nav.auto = true; this.nav.rudder = 0;
    this.toast('Pilot autopilot engaged', 'info'); this.radio('Pilot: I have the conn — keep a listening watch.', 'Pilot'); this.emitChange('auto-on');
  }
  takeManual() {
    if (!this.nav.auto) return; this.nav.auto = false; this.nav.throttleIdx = clamp(Math.round(Math.abs(this.nav.speed) / 2.2), 1, 4); this.nav.speedTarget = this._targetSpeed(this.nav.throttleIdx);
    this.toast('Manual helm engaged · WASD controls', 'info'); this.emitChange('auto-off');
  }
  _targetSpeed(idx) {
    const eng = this.s.upgrades.engine * 0.22;
    const arr = [-2.4, 0, 4.2, 6.9, 9.8 + eng];
    return arr[clamp(idx, 0, 4)];
  }
  setThrottle(idx) { const nav = this.nav; idx = clamp(idx, 0, 4); if (nav.throttleIdx === idx) return; nav.throttleIdx = idx; if (!nav.auto) nav.speedTarget = this._targetSpeed(idx); this.world.audio?.play('click'); this.emitChange('telegraph'); }
  currentSpeedLevelKn() {
    const s = this.s;
    if (s.stage === 'voyage' && s.voyage) return s.voyage.speedKn || this.voyageSpeed(s.voyage.speedLevel);
    if (s.stage === 'harbor_sail' || s.stage === 'harbor_arrive') return Math.abs(this.nav.speed);
    if (this.cutscene) return 0.8; return 0;
  }

  updateHarborNav(dt) {
    const nav = this.nav, s = this.s, H = HARBOR, out = s.direction === 'out';
    const wps = out ? H.outbound : H.inbound;
    const engBonus = s.upgrades.engine;
    if (nav.auto) {
      const wp = wps[Math.min(nav.wpIndex, wps.length - 1)];
      let dist = Math.hypot(wp.x - nav.x, wp.z - nav.z);
      let isLast = nav.wpIndex >= wps.length - 1;
      if (dist < 58 && !isLast) { nav.wpIndex++; isLast = nav.wpIndex >= wps.length - 1; }
      const twp = wps[Math.min(nav.wpIndex, wps.length - 1)];
      dist = Math.hypot(twp.x - nav.x, twp.z - nav.z);
      const bearing = xzToHeading(twp.x - nav.x, twp.z - nav.z); const err = angleDeltaDeg(nav.heading, bearing);
      const desiredRud = clamp(err * 0.055 - nav.yawRate * 0.38, -1, 1);
      const turnF = smoothstep(6, 42, Math.abs(err));
      let ts = lerp(12.0 + engBonus * 0.35, 5.4 + engBonus * 0.2, turnF);
      if (!isLast && dist < 110) ts = Math.min(ts, lerp(5.6, 8.2, clamp(dist / 110, 0, 1)));
      if (isLast && !out) ts = Math.min(ts, lerp(4.8, 10.0, clamp((dist - 40) / 150, 0, 1)));
      if (isLast && out) ts = 11.5;
      nav.speedTarget = ts;
      nav.rudder = damp(nav.rudder, desiredRud, 2.6, dt);
      const speedF = clamp(Math.abs(nav.speed) / 4.8, 0.18, 1.12);
      nav.yawRate = damp(nav.yawRate, desiredRud * 3.15 * speedF * (nav.speed >= 0 ? 1 : -1), 2.4, dt);
    } else {
      const ts = this._targetSpeed(nav.throttleIdx); nav.speedTarget = ts;
      const speedF = clamp(Math.abs(nav.speed) / 4.8, 0.1, 1.12);
      const targetYaw = (nav.rudder * 3.1 + nav.bow * 1.25) * speedF * (nav.speed >= -0.3 ? 1 : -1);
      nav.yawRate = damp(nav.yawRate, targetYaw, 2.2, dt);
    }
    const ds = nav.speedTarget - nav.speed;
    const rate = ds > 0 ? 0.55 : 1.25; nav.speed += clamp(ds, -rate * dt, rate * dt);
    nav.heading = mod(nav.heading + nav.yawRate * dt, 360);
    const dir = headingToXZ(nav.heading);
    const v = 0.5144 * H.speedup;
    let nx = nav.x + dir.x * nav.speed * v * dt, nz = nav.z + dir.z * nav.speed * v * dt;
    if (this.collisionCooldown > 0) this.collisionCooldown -= dt;
    const hRad = nav.heading * Math.PI / 180, rightX = Math.cos(hRad), rightZ = Math.sin(hRad);
    let hit = null; const fx = dir.x, fz = dir.z;
    for (const [lx, lz] of HULL_PTS) {
      const wx = nx + lx * fx + lz * rightX, wz = nz + lx * fz + lz * rightZ;
      const ax = Math.abs(wx);
      if (wz < 5.8) { hit = { type: 'quay', pushX: 0, pushZ: 5.8 - wz }; break; }
      if (wz > H.breakZ - 33 && wz < H.breakZ + 33 && ax > H.gapHalf - 2 && ax < H.gapHalf + 205) { hit = { type: 'breakwater', pushX: -Math.sign(wx) * (ax - (H.gapHalf - 2)), pushZ: 0 }; break; }
      const hdx = wx - Math.sign(wx) * (H.gapHalf + 16), hdz = wz - H.breakZ; const hd = Math.hypot(hdx, hdz);
      if (hd < 23) { hit = { type: 'head', pushX: -hdx / (hd + 0.01) * (23 - hd), pushZ: -hdz / (hd + 0.01) * (23 - hd) }; break; }
      if (ax > H.boundX - 40 || wz > H.boundZ - 40) { hit = { type: 'bound' }; break; }
    }
    if (hit) {
      if (hit.type === 'quay') nz += hit.pushZ + 0.05;
      else if (hit.type === 'breakwater' || hit.type === 'head') { nx += hit.pushX * 1.05; nz += hit.pushZ * 1.05; }
      else if (hit.type === 'bound') { nx = clamp(nx, -(H.boundX - 45), H.boundX - 45); nz = Math.min(nz, H.boundZ - 45); }
      const impact = Math.abs(nav.speed);
      if (this.collisionCooldown <= 0 && impact > 1.2) {
        const dmg = clamp(Math.round(impact * 1.15), 2, 14);
        s.hull = Math.max(5, s.hull - dmg); this.collisionCooldown = 2.0; nav.speed *= -0.15;
        const label = hit.type === 'quay' ? 'Quay fenders struck' : hit.type === 'bound' ? 'Exercise area boundary reached' : 'Breakwater struck';
        this.addLog(label + '! Hull integrity -' + dmg + '%', 'warn'); this.toast(label + '! Hull integrity -' + dmg + '%', 'danger');
        this.bus.emit('shake', { strength: 1.3 }); this.world.audio?.play('thud');
        if (nav.auto) { nav.auto = false; this.toast('Autopilot disengaged — take the manual helm', 'warn'); }
        this.emitChange('collision');
      } else if (hit.type === 'bound') nav.speed = Math.min(nav.speed, 0);
      if (hit.type === 'quay') { nav.z += Math.max(0, hit.pushZ) * 0.6; }
    }
    nx = clamp(nx, -(H.boundX - 20), H.boundX - 20); nz = clamp(nz, 8.5, H.boundZ - 20);
    nav.x = nx; nav.z = nz;
    this.dispSpeed = Math.abs(nav.speed);
  }

  // ------------------------------------------------------------ unloading & settlement
  startUnloading() {
    const s = this.s; if (s.stage !== 'moored' || !s.contract || !s.cargoLoaded || !s.justArrived) return;
    const c = s.contract; const jobs = [];
    this.ship.root.updateMatrixWorld(true);
    for (let i = c.boxes - 1; i >= 0; i--) {
      const slot = CARGO_SLOTS[i]; const id = s.cargoIds[i]; if (id === undefined) continue;
      jobs.push({ csId: id, bay: slot.bay, bayX: BAY_X[slot.bay], slot: this._slotWorldCopy(slot), local: { x: slot.x, y: slot.y, z: slot.z }, index: i });
    }
    s.stage = 'unloading'; s.opsKind = 'unload'; s.loadedBoxes = 0;
    this.port.cargo.startCargo({ mode: 'unload', jobs, cs: this.cs, onBoxPick: (job) => { this.shipBound.delete(job.csId); }, onBoxDone: () => { s.loadedBoxes++; this.world.audio?.play('craneBeep'); this.bus.emit('cargo-progress'); }, onDone: () => { s.loadedBoxes = c.boxes; this.finishVoyageSettlement(); } });
    this.addLog('Discharge begins: ' + c.boxes + ' slots, shuttle trucks feeding the yard', 'ops'); this.radio('Terminal Control: Quay cranes in position — starting discharge.', 'Terminal Control');
    this.world.audio?.play('crane'); this.emitChange('unloading'); this.save();
  }

  finishVoyageSettlement() {
    const s = this.s, c = s.contract; if (!c) return;
    const v = this.lastVoyage || {};
    const elapsed = s.gameHours - s.acceptedAt + (v.extraHours || 0); const onTime = elapsed <= c.deadlineHours;
    const bonus = onTime ? Math.round(c.revenue * 0.05) : 0;
    const special = v.cashDelta || 0;
    const income = c.revenue + bonus;
    s.cash += income + special;
    const xpGain = c.xp; const beforeLv = this.levelInfo.level; s.xp += xpGain; const after = this.levelInfo;
    const net = income + special - c.portFees - (c.fuelBought || 0);
    s.totalProfit += net; s.totalRevenue += income; s.voyages++; s.stats.boxes += c.teu;
    const cargo = CARGO_TYPES.find((x) => x.id === c.cargoId);
    const result = {
      revenue: c.revenue, bonus, onTime, special, income, total: income + special, xp: xpGain, portFees: c.portFees, fuelCost: c.fuelBought || 0, net,
      elapsedH: elapsed, deadlineH: c.deadlineHours, cargoName: cargo.name, cargoColor: cargo.color, teu: c.teu, shipper: c.shipper,
      originName: PORTS[c.origin].name, destName: PORTS[c.dest].name, distNm: c.distNm, fuelBurned: v.fuelBurned || 0, timePenalty: v.extraHours || 0,
      levelUp: after.level > beforeLv ? after : null, levelTitle: after.title,
    };
    s.contract = null; s.cargoLoaded = false; s.loadedBoxes = 0; s.totalBoxes = 0; s.cargoIds = []; s.opsKind = null; s.stage = 'moored'; s.justArrived = false; s.offers = []; s.offersPort = null; this.lastVoyage = null; this.lastResult = result; this.shipBound.clear();
    this.addLog('Voyage settled: income ' + fmtMoney(income) + (onTime ? ' (incl. on-time bonus)' : '') + ', net profit ' + fmtMoney(net) + ', +' + xpGain + ' XP', 'money');
    if (result.levelUp) { this.addLog('Promotion! New rank: ' + result.levelUp.title, 'level'); this.toast('Promoted: ' + result.levelUp.title, 'gold'); }
    this.refreshOffers(true);
    this.world.audio?.play('success');
    this.bus.emit('settled', result); this.emitChange('settled'); this.save();
  }

  // ------------------------------------------------------------ economy actions
  refuel(tons) {
    const s = this.s; if (s.stage === 'voyage') return 0;
    const price = this.def.fuelPrice; let t = Math.min(tons, this.fuelCap - s.fuel); if (t <= 0.01) { this.toast('Fuel tanks are full', 'info'); return 0; }
    let cost = Math.round(t * price); if (cost > s.cash) { t = Math.floor(s.cash / price * 10) / 10; cost = Math.round(t * price); }
    if (t <= 0.1) { this.toast('Not enough cash to bunker fuel', 'warn'); return 0; }
    s.fuel = Math.min(this.fuelCap, s.fuel + t); s.cash -= cost; if (s.contract) s.contract.fuelBought = (s.contract.fuelBought || 0) + cost;
    this.addLog('Bunkered ' + t.toFixed(1) + ' t of fuel for ' + fmtMoney(cost) + ' (' + this.def.short + ' at $' + price + '/t)', 'money');
    this.toast('Bunkered ' + t.toFixed(1) + ' t of fuel · ' + fmtMoney(cost), 'success'); this.emitChange('refuel'); this.save(); return t;
  }
  repairHull() {
    const s = this.s; if (s.stage === 'voyage') return; const miss = 100 - s.hull; if (miss < 0.5) { this.toast('Hull is in good condition — no repair needed', 'info'); return; }
    const cost = Math.round(miss * 1400); if (s.cash < cost) { this.toast('Not enough cash to pay for repairs', 'warn'); return; }
    s.cash -= cost; s.hull = 100; this.addLog('Dry-dock repair: hull damage of ' + miss.toFixed(0) + '% repaired for ' + fmtMoney(cost), 'money');
    this.toast('Hull restored to 100% · ' + fmtMoney(cost), 'success'); this.emitChange('repair'); this.save();
  }
  buyUpgrade(id) {
    const s = this.s; const u = UPGRADES.find((x) => x.id === id); if (!u) return;
    const tier = s.upgrades[id]; if (tier >= u.max) return;
    const cost = upgradeCost(u, tier); if (s.cash < cost) { this.toast('Not enough cash', 'warn'); return; }
    s.cash -= cost; s.upgrades[id]++; this.addLog('Ship refit: ' + u.name + ' upgraded to Lv.' + s.upgrades[id] + ' (cost ' + fmtMoney(cost) + ')', 'money');
    this.toast(u.name + ' upgraded to Lv.' + s.upgrades[id], 'gold'); this.world.audio?.play('upgrade'); this.emitChange('upgrade'); this.save();
  }

  // ------------------------------------------------------------ ship visual dynamics
  updateShipDynamics(dt, time) {
    const s = this.s, ship = this.ship, ocean = this.ocean, nav = this.nav, stage = s.stage;
    let px = nav.x, pz = nav.z, heading = nav.heading, speedKn = 0, throttle = 0;
    if (stage === 'voyage') { px = 0; pz = 0; heading = 0; speedKn = s.voyage?.speedKn || 0; throttle = 0.55 + 0.25 * (s.voyage?.speedLevel ?? 1); }
    else if (stage === 'harbor_sail' || stage === 'harbor_arrive') { speedKn = nav.speed; throttle = clamp(Math.abs(nav.speed) / 6, 0, 1) * Math.sign(nav.speed || 1); }
    else if (this.cutscene) { speedKn = 0.8; throttle = 0.25; }
    else { speedKn = 0; throttle = 0.12; }
    const hRad = heading * Math.PI / 180; const dirx = Math.sin(hRad), dirz = -Math.cos(hRad), rx = Math.cos(hRad), rz = Math.sin(hRad);
    const waveAt = (lx, lz) => ocean.heightAt(px + lx * dirx + lz * rx, pz + lx * dirz + lz * rz);
    const hb = waveAt(74, 0), hs = waveAt(-74, 0), hp = waveAt(0, -11), hst = waveAt(0, 11);
    const avg = (hb + hs + hp + hst) / 4;
    let onboard = 0;
    if (s.contract) { if (s.stage === 'unloading') onboard = Math.max(0, s.totalBoxes - s.loadedBoxes); else if (s.cargoLoaded || s.stage === 'loading') onboard = s.loadedBoxes; }
    const loadFrac = clamp(onboard / 150, 0, 1); const rideOffset = 0.78 * (1 - loadFrac);
    const targetY = avg + rideOffset;
    const rough = 1 + ocean.cur.storm * 0.45;
    const pitchT = Math.atan2(hb - hs, 148) * 0.9 * (1 + ocean.cur.storm * 0.25) + (stage === 'voyage' ? 0.004 : 0);
    const rollT = Math.atan2(hp - hst, 22) * 0.85 * rough + (-nav.yawRate * clamp(Math.abs(nav.speed) / 8, 0, 1) * 0.016);
    const d = this.shipDyn;
    if (!d.loaded || Math.abs(px - (d.px ?? 0)) > 60 || Math.abs(pz - (d.pz ?? 0)) > 60) { d.y = targetY; d.pitch = pitchT; d.roll = rollT; d.loaded = true; }
    d.y = damp(d.y, targetY, 3.0, dt); d.pitch = damp(d.pitch, pitchT, 2.0, dt); d.roll = damp(d.roll, rollT, 1.7, dt);
    d.px = px; d.pz = pz;
    ship.root.position.set(px, d.y, pz); ship.root.rotation.y = Math.PI / 2 - heading * Math.PI / 180;
    ship.tilt.rotation.z = d.pitch; ship.tilt.rotation.x = d.roll;
    ship.root.updateMatrixWorld(true);
    if (this.shipBound.size) {
      const m = this._m1, t = this._m2;
      for (const [cid, ls] of this.shipBound) { m.makeTranslation(ls.x, ls.y, ls.z); t.multiplyMatrices(ship.tilt.matrixWorld, m); this.cs.setMatrixAt(cid, t); }
    }
    ship._fwdXZ = { x: dirx, z: dirz };
    this.wakeInfo = { x: px, z: pz, fx: dirx, fz: dirz };
    const night = this.sky.nightFactor || 0;
    ship.update(dt, Math.abs(speedKn), night, time);
    ship.setRudder(nav.rudder * 0.6);
    const fx = this.world.effects;
    if (fx) fx.update(dt, ship, { speedKn: Math.abs(speedKn) + (stage === 'voyage' ? speedKn * 0.9 : 0), throttle, day: this.sky.dayFactor, ambient: this.sky.hemi.intensity, storm: this.sky.cur.storm, wind: [ocean.windDir.x, ocean.windDir.y], viewH: this.world.renderer.domElement.height, fov: this.world.camera.fov, time, camera: this.world.camera });
    this.dispSpeed = Math.abs(speedKn);
  }

  // ------------------------------------------------------------ main update
  update(dt, time) {
    if (!this.s.started) {
      if (this.port) { this.ocean.setMode('harbor'); }
      this.updateShipDynamics(dt, time);
      if (this.port) this.port.update(dt, time, { night: this.sky.nightFactor || 0, ocean: this.ocean });
      this.world.tugs?.update(dt, time, this.sky.nightFactor || 0);
      this.world.rain?.update(dt, this.world.camera, this.rainAmount, [this.ocean.windDir.x, this.ocean.windDir.y], 1);
      this.world.gulls?.update(dt, time, { day: this.sky.dayFactor, storm: this.sky.cur.storm, rain: this.sky.cur.rain, harbor: 1, camera: this.world.camera });
      return;
    }
    this.uiTime += dt;
    const s = this.s, stage = s.stage;
    if (stage === 'voyage') {
      this.updateVoyage(dt, time);
    } else {
      s.gameHours += dt / 60;
      if (this.cutscene) this.updateCutscene(dt);
      else if (s.stage === 'harbor_sail' || s.stage === 'harbor_arrive') this.updateHarborNav(dt);
      else { this.nav.x = HARBOR.berthTo.x; this.nav.z = HARBOR.berthTo.z; this.nav.heading = 90; this.nav.speed = 0; this.nav.yawRate = 0; this.nav.rudder = 0; }
      if (s.stage === 'harbor_sail' && !this.cutscene) {
        if (this.nav.z >= HARBOR.seaGateZ - 30 && Math.abs(this.nav.x) < 340) { this.startVoyage(); }
      } else if (s.stage === 'harbor_arrive' && !this.cutscene) {
        const last = HARBOR.inbound[HARBOR.inbound.length - 1]; const dd = Math.hypot(this.nav.x - last.x, this.nav.z - last.z);
        if (dd < 48) {
          s.stage = 'berthing'; this.nav.auto = false; this.cutscene = { mode: 'berth', t: 0, dur: 11.5 };
          this.radio('Pilot: Tugs are made fast — commencing berthing. All deck hands to stations.', 'Pilot');
          this.addLog('At the berth approach — tugs assisting the ship alongside', 'ops'); this.emitChange('berthing');
        }
      }
      if (s.stage !== 'voyage') {
        const w = this.harborWeather || { cloud: 0.3, storm: 0, rain: 0, haze: 0.3 };
        this.sky.setWeather({ cloud: w.cloud, storm: w.storm, rain: w.rain, haze: w.haze });
        this.ocean.setMode('harbor');
        this.ocean.setSeaState({ amp: 0.1 + w.storm * 0.55 + w.rain * 0.1, storm: w.storm, rain: w.rain, chop: 0.62, wake: clamp(Math.abs(this.nav.speed) / 14, 0, 0.95), spec: 1 });
        this.rainAmount = w.rain; this.rainSpeedMul = 1 + w.storm * 0.5;
      }
    }
    this.updateShipDynamics(dt, time);
    if (this.port) this.port.update(dt, time, { night: this.sky.nightFactor || 0, ocean: this.ocean });
    this.world.tugs?.update(dt, time, this.sky.nightFactor || 0);
    this.world.rain?.update(dt, this.world.camera, this.rainAmount, [this.ocean.windDir.x, this.ocean.windDir.y], this.rainSpeedMul);
    this.world.gulls?.update(dt, time, { day: this.sky.dayFactor, storm: this.sky.cur.storm, rain: this.sky.cur.rain, harbor: this.port ? 1 : 0, camera: this.world.camera });
    if (this.radioTimer > 0) { this.radioTimer -= dt; if (this.radioTimer <= 0) { this.radioMsg = null; this.bus.emit('radio', null); } }
    this.saveTimer -= dt; if (this.saveTimer <= 0) { this.saveTimer = 8; this.save(); }
  }

  // ------------------------------------------------------------ lifecycle
  prepareAttract() {
    this.s = this.defaultState(); this.nav = this.defaultNav(); this.cutscene = null; this.activeEvent = null;
    this.loadPort('shanghai');
    this.spawnShipCargoVisual(128);
    this.s.loadedBoxes = 128; this.s.totalBoxes = 160; this.s.cargoLoaded = true; this.s.contract = { boxes: 160, teu: 320, cargoId: 'goods', origin: 'shanghai', dest: 'singapore', revenue: 0, distNm: 0, deadlineHours: 999, portFees: 0, xp: 0, shipper: '', risk: 'calm', riskLabel: 'Calm', weatherPlan: [], events: [], fuelBought: 0, id: 'attract' };
    this.nav.x = 0; this.nav.z = 23; this.nav.heading = 90;
  }
  startNewGame() {
    this.s = this.defaultState(); this.s.started = true; this.nav = this.defaultNav(); this.activeEvent = null; this.cutscene = null; this.lastVoyage = null; this.lastResult = null;
    this.shipDyn.loaded = false;
    this.loadPort(this.s.portId);
    this.refreshOffers(true);
    this.addLog('MV PELAGIC HORIZON is berthed at Yangshan Deep-Water Terminal, Shanghai — awaiting your first voyage orders.', 'info');
    this.radio('Dispatch: Welcome aboard, Captain. Start by picking a contract in the cargo market.', 'Dispatch');
    this.bus.emit('game-start'); this.emitChange('start'); this.save();
  }
  serialize() {
    const s = { ...this.s }; s.cargoIds = []; s.started = true;
    return { v: 2, s, nav: { ...this.nav }, lastVoyage: this.lastVoyage, skyHours: this.sky.hours, savedAt: Date.now() };
  }
  save() {
    if (!this.s.started || this.debugNoSave) return;
    if (['loading', 'unloading', 'unberthing', 'berthing'].includes(this.s.stage)) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.serialize())); } catch (e) { /* ignore */ }
  }
  static hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
  static clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } }
  loadSave() {
    let data; try { data = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return false; }
    if (!data || !data.s) return false;
    const base = this.defaultState(); this.s = { ...base, ...data.s, upgrades: { ...base.upgrades, ...(data.s.upgrades || {}) }, stats: { ...base.stats, ...(data.s.stats || {}) }, started: true, timeMul: 1 };
    this.nav = { ...this.defaultNav(), ...(data.nav || {}) }; this.cutscene = null; this.activeEvent = null; this.lastVoyage = data.lastVoyage || null; this.lastResult = null; this.shipDyn.loaded = false;
    if (this.s.stage === 'voyage' && this.s.voyage) {
      if (this.port) { this.port.dispose(); this.port = null; }
      this.cs.reset(); this.cs.dirty = true; this.spawnShipCargoVisual(this.s.contract ? this.s.contract.boxes : 0);
      this.ocean.setMode('ocean'); this.s.voyage.timeMul = 1; this.nav = this.defaultNav(); this.s.portId = this.s.voyage.dest;
      this.world.portDef = null;
      this.bus.emit('voyage-start', null); this.emitChange('restored');
    } else {
      if (this.s.stage === 'berthing' || this.s.stage === 'unberthing') this.s.stage = 'moored';
      this.loadPort(this.s.portId);
      if (!(this.s.stage === 'harbor_sail' || this.s.stage === 'harbor_arrive')) { this.s.stage = 'moored'; this.nav.x = 0; this.nav.z = 23; this.nav.heading = 90; this.nav.speed = 0; }
      this.refreshOffers(false);
      this.bus.emit('restored'); this.emitChange('restored');
      this.save();
    }
    return true;
  }
}
