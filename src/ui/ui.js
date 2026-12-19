import { PORTS, CARGO_TYPES, UPGRADES, upgradeCost, LEVELS, WEATHERS, PORT_ORDER } from '../game/data.js';
import { HARBOR } from '../world/port.js';
import { clamp, lerp, mod, DEG, TAU, fmtMoney, fmtInt, fmtDur, fmtClock, fmt1, headingToXZ, xzToHeading, haversineNm } from '../core/utils.js';

const STEPS = [
  { id: 'order', label: 'Book Cargo' }, { id: 'load', label: 'Load Cargo' }, { id: 'depart', label: 'Depart & Pilot' },
  { id: 'voyage', label: 'Ocean Passage' }, { id: 'arrive', label: 'Arrive & Berth' }, { id: 'unload', label: 'Discharge & Settle' },
];
const STAGE_LABEL = { moored: 'Moored', loading: 'Loading', unberthing: 'Unberthing', harbor_sail: 'Outbound', voyage: 'At Sea', harbor_arrive: 'Inbound', berthing: 'Berthing', unloading: 'Discharging' };
const WX_LABEL = { clear: 'Clear', partly: 'Partly Cloudy', overcast: 'Overcast', rain: 'Rain Squalls', storm: 'Storm' };
const WX_CLASS = { clear: 'calm', partly: 'calm', overcast: '', rain: 'rain', storm: 'storm' };
const CARGO_ICON = { electronics: 'chip', reefer: 'snow', machinery: 'gear', textile: 'shirt', auto: 'car', solar: 'sun', goods: 'box', chem: 'flask' };

const ICONS = {
  chip: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9 4l3 3 3-3M9 20l3-3 3 3"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M4.2 7.5l2.6 1.5M17.2 15l2.6 1.5M4.2 16.5l2.6-1.5M17.2 9l2.6-1.5"/>',
  shirt: '<path d="M8 4l4 2 4-2 4 4-3 3v9H7v-9L4 8z"/>',
  car: '<path d="M4 15l2-6h12l2 6v4h-3M4 19h3M9 19h6"/><circle cx="7.5" cy="16.5" r="1.5"/><circle cx="16.5" cy="16.5" r="1.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  box: '<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',
  flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9"/>',
  storm: '<path d="M6 15a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.5 1.5A3.5 3.5 0 0 1 17 16H8M12 11l-2 4h3l-2 4"/>',
  engine: '<path d="M6 9h3l2-3h6v3h3l2 2v6h-3l-2 3H9l-2-3H4v-3H2v-3h4zM10 9v8M14 9v8"/>',
  alert: '<path d="M12 3l10 18H2zM12 10v5M12 18h.01"/>',
  filter: '<path d="M3 5h18l-7 8v6H10v-6z"/>',
  lifebuoy: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M5.6 5.6l3.6 3.6M18.4 5.6l-3.6 3.6M5.6 18.4l3.6-3.6M18.4 18.4l-3.6-3.6"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8a2.5 2.5 0 1 1-2.5 2.5"/>',
  anchor: '<circle cx="12" cy="5" r="2.2"/><path d="M12 7.2V21M5 13H3a9 9 0 0 0 18 0h-2M8 10h8"/>',
  briefcase: '<path d="M3 8h18v12H3zM8 8V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  wrench: '<path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L3 18l3 3 6.2-6.2a4 4 0 0 0 5.3-5.3l-2.5 2.5-2.5-2.5 2-2.5z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="M4 12.5l5 5L20 6.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  fuel: '<path d="M4 20V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15M2 20h14M5 9h8M14 8l3 2v7a2 2 0 0 0 4 0V9l-3-3"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
};
const ico = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24">${ICONS[n] || ICONS.box}</svg>`;
const NAV_SHIP = '<svg viewBox="0 0 24 24"><path d="M12 2l6 18-6-3-6 3z"/></svg>';

function phaseLabel(hours) { if (hours < 8.6) return 'Dawn'; if (hours < 16.2) return 'Daytime'; if (hours < 18.85) return 'Golden Hour'; return 'Blue Hour'; }
function cargoOf(id) { return CARGO_TYPES.find((c) => c.id === id) || CARGO_TYPES[0]; }
function riskTag(o) {
  if (o.risk === 'storm') return `<span class="tag red">High risk · Storm</span>`;
  if (o.risk === 'squall') return `<span class="tag amber">Medium risk · Squalls</span>`;
  return `<span class="tag green">Low risk · Calm</span>`;
}
function wxStrip(plan) {
  const seq = []; for (const p of plan) if (!seq.length || seq[seq.length - 1] !== p.w) seq.push(p.w);
  return seq.map((w) => `<span class="wx-pill ${WX_CLASS[w]}">${WX_LABEL[w]}</span>`).join('<span style="color:var(--dim);font-size:10px;align-self:center">→</span>');
}

export class UI {
  constructor(game, app) {
    this.game = game; this.app = app; this.time = 0; this.panel = null; this.panelDirty = true; this.photo = false;
    this.radioVisible = 0; this.hudVisible = false; this.settleOpen = false;
    this.$ = (id) => document.getElementById(id);
    this.cache();
    this.bind();
    this.subscribe();
    this.buildStatic();
    this.setupCanvas();
  }

  cache() {
    this.hud = this.$('hud'); this.title = this.$('title-screen'); this.panelEl = this.$('panel'); this.panelBody = this.$('panel-body');
    this.panelBackdrop = this.$('panel-backdrop'); this.modalRoot = this.$('modal-root'); this.toastsEl = this.$('toasts'); this.fadeEl = this.$('fade');
    this.radarCanvas = this.$('radar'); this.compassCanvas = this.$('compass');
  }

  bind() {
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]'); if (!el) return;
      const a = el.dataset.action; const ds = { ...el.dataset };
      this.onAction(a, ds, el, e);
    });
    this.$('btn-start').addEventListener('click', () => { this.app.audio?.play('click'); this.app.startNewGame(); });
    this.$('btn-continue').addEventListener('click', () => { this.app.audio?.play('click'); this.app.continueGame(); });
    this.$('btn-quality').addEventListener('click', () => { this.app.cycleQuality(); this.updateTitle(); });
    this.$('btn-title-help').addEventListener('click', () => { this.app.audio?.play('click'); this.openPanel('help'); });
  }

  subscribe() {
    const b = this.game.bus;
    b.on('change', (reason) => this.onChange(reason));
    b.on('toast', (t) => this.toast(t.text, t.type));
    b.on('radio', (r) => this.showRadio(r));
    b.on('log', () => { if (this.panel === 'log') this.renderPanel(); });
    b.on('event-open', (ae) => this.showEventModal(ae));
    b.on('event-resolved', (ae) => this.showEventModal(ae));
    b.on('event-close', () => { const m = this.$('event-modal'); if (m) m.remove(); });
    b.on('settled', (res) => this.showSettlement(res));
    b.on('arrival', (p) => this.showArrival(p));
    b.on('shake', (s) => this.app.addShake(s.strength));
    b.on('cargo-progress', () => { this.renderActionCard(); this.renderContractCard(); });
    b.on('voyage-start', () => { this.renderActionCard(); this.renderContractCard(); });
  }

  setupCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const cv of [this.radarCanvas, this.compassCanvas]) { const w = cv.width, h = cv.height; cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
    this.radarCtx = this.radarCanvas.getContext('2d'); this.compassCtx = this.compassCanvas.getContext('2d'); this.dpr = dpr;
  }

  buildStatic() {
    // pipeline
    this.$('pipeline').innerHTML = STEPS.map((s, i) => `${i ? '<i class="pipe-line" data-line="' + i + '"></i>' : ''}<div class="pipe-step" data-step="${i}"><span class="pipe-num">${i + 1}</span><span>${s.label}</span></div>`).join('');
    // telegraph
    const T = [{ n: 'Reverse', e: 'REV' }, { n: 'Stop', e: 'STOP' }, { n: 'Slow', e: 'SLOW' }, { n: 'Half', e: 'HALF' }, { n: 'Full', e: 'FULL' }];
    this.$('telegraph').innerHTML = T.map((t, i) => `<button class="tstep" data-action="telegraph" data-idx="${i}"><span>${t.n}</span><small>${t.e}</small></button>`).join('');
    this.$('voyage-time').innerHTML = [1, 2, 4].map((m) => `<button data-action="time-mul" data-mul="${m}">×${m}<small>${m === 1 ? 'CRUISE' : m === 2 ? 'FASTER' : 'MAX'}</small></button>`).join('');
  }

  // ------------------------------------------------------------ title
  showTitle(hasSave) {
    this.title.classList.remove('hidden'); this.title.style.opacity = '1'; this.title.style.pointerEvents = ''; this.hud.classList.add('hidden'); this.hudVisible = false;
    this.updateTitle(hasSave);
  }
  updateTitle(hasSave = null) {
    const has = hasSave === null ? this.app.hasSave() : hasSave;
    const btn = this.$('btn-continue'); btn.disabled = !has; btn.style.opacity = has ? '' : '0.45';
    const sub = this.$('continue-sub');
    if (has) { try { const d = JSON.parse(localStorage.getItem('pelagic-save-v2')); const s = d.s; sub.textContent = `${PORTS[s.portId].short} · ${fmtMoney(s.cash)} · ${s.voyages} voyage${s.voyages === 1 ? '' : 's'}`; } catch (e) { sub.textContent = 'CONTINUE VOYAGE'; } } else sub.textContent = 'No saved voyage · start a new career';
    const q = this.app.qualityNames[this.app.quality]; this.$('title-quality').textContent = q;
  }
  hideTitle() { this.title.style.opacity = '0'; this.title.style.pointerEvents = 'none'; this.hud.classList.remove('hidden'); this.hudVisible = true; this.refresh(); setTimeout(() => { if (this.title.style.opacity === '0') this.title.classList.add('hidden'); }, 700); }

  // ------------------------------------------------------------ actions
  onAction(a, ds, el, ev) {
    const g = this.game, app = this.app;
    switch (a) {
      case 'open-market': app.audio?.play('click'); this.openPanel('market'); break;
      case 'open-shipyard': app.audio?.play('click'); this.openPanel('shipyard'); break;
      case 'open-log': app.audio?.play('click'); this.openPanel('log'); break;
      case 'open-help': app.audio?.play('click'); this.openPanel('help'); break;
      case 'open-settings': app.audio?.play('click'); this.openPanel('settings'); break;
      case 'close-panel': app.audio?.play('click'); this.closePanel(); break;
      case 'photo': app.setPhotoMode(!this.photo); break;
      case 'accept-offer': app.audio?.play('click'); if (g.acceptOffer(ds.id)) this.closePanel(); break;
      case 'refresh-offers': if (g.s.stage === 'moored' && !g.s.contract) { g.refreshOffers(true); app.audio?.play('click'); this.toast('Cargo market refreshed', 'info'); } break;
      case 'start-loading': g.startLoading(); break;
      case 'cancel-contract': g.cancelContract(); break;
      case 'depart': g.requestDeparture(); break;
      case 'start-unloading': g.startUnloading(); break;
      case 'engage-auto': g.engageAutopilot(); break;
      case 'manual': g.takeManual(); break;
      case 'telegraph': if (!g.nav.auto && (g.s.stage === 'harbor_sail' || g.s.stage === 'harbor_arrive')) { this.app.audio?.play('click'); g.setThrottle(+ds.idx); } break;
      case 'speed-level': if (g.s.stage === 'voyage') { g.s.speedLevel = +ds.level; if (g.s.voyage) g.s.voyage.speedLevel = +ds.level; app.audio?.play('click'); this.refresh(); } break;
      case 'time-mul': if (g.s.stage === 'voyage' && g.s.voyage) { g.s.timeMul = +ds.mul; g.s.voyage.timeMul = +ds.mul; app.audio?.play('click'); this.refresh(); } break;
      case 'refuel-50': g.refuel(50); break;
      case 'refuel-full': g.refuel(g.fuelCap - g.s.fuel); break;
      case 'repair': g.repairHull(); break;
      case 'upgrade': g.buyUpgrade(ds.id); break;
      case 'reset-save': if (confirm('Clear your local save and start over? This cannot be undone.')) { app.resetSave(); } break;
      case 'event-opt': g.resolveEvent(+ds.i); break;
      case 'event-continue': g.closeEvent(); break;
      case 'settle-continue': this.closeSettlement(); break;
      case 'close-title-help': break;
    }
  }

  // ------------------------------------------------------------ panels
  openPanel(name) {
    if (name === 'market' || name === 'shipyard') { if (this.game.s.stage !== 'moored' && name === 'market' && this.game.s.contract) { /* allow viewing */ } }
    this.panel = name; this.panelEl.classList.remove('hidden'); this.panelBackdrop.classList.remove('hidden');
    this.panelDirty = true; this.renderPanel();
  }
  closePanel() { this.panel = null; this.panelEl.classList.add('hidden'); this.panelBackdrop.classList.add('hidden'); }
  renderPanel() {
    if (!this.panel) return; const g = this.game, s = g.s;
    const titles = { market: ['OPERATIONS · CARGO MARKET', 'Cargo Market'], shipyard: ['VESSEL · SHIPYARD & SUPPLIES', 'Shipyard & Supplies'], log: ['LOGBOOK · VOYAGE LOG', 'Voyage Log'], help: ['MANUAL · CONTROLS & HELP', 'Controls & Help'], settings: ['SYSTEM · SETTINGS', 'Settings'] };
    this.$('panel-kicker').textContent = titles[this.panel][0]; this.$('panel-title').textContent = titles[this.panel][1];
    const cpu = this.panel === 'market' ? this.renderMarket() : this.panel === 'shipyard' ? this.renderShipyard() : this.panel === 'log' ? this.renderLog() : this.panel === 'help' ? this.renderHelp() : this.renderSettings();
    this.panelBody.innerHTML = cpu; this.panelBody.scrollTop = 0;
    if (this.panel === 'settings') this.bindSettings();
  }

  renderMarket() {
    const g = this.game, s = g.s, def = PORTS[s.portId];
    const canAccept = s.stage === 'moored' && !s.contract;
    const cap = g.capacityTeu;
    let html = `<div class="panel-intro">Live cargo board for <b>${def.name} · ${def.terminal}</b>. Shippers and brokers keep posting new container bookings — weigh each offer against your <b>free capacity, fuel and the destination weather</b>.${s.contract ? '<br/><span style="color:var(--amber)">You already have a contract in progress — finish it before signing another.</span>' : ''}</div>`;
    html += `<div class="ship-summary"><div><small>CAPACITY</small><b>${cap} TEU</b></div><div><small>LOADED</small><b>${s.cargoLoaded && s.contract ? s.contract.teu + ' TEU' : 'Empty'}</b></div><div><small>FUEL</small><b>${s.fuel.toFixed(0)} / ${g.fuelCap} t</b></div><div><small>HULL</small><b>${s.hull.toFixed(0)}%</b></div></div>`;
    html += `<div class="panel-section-title"><span>OPEN CONTRACTS · ${s.offers.length} TODAY</span><span>Bunkers at ${def.short}: $${def.fuelPrice}/t</span></div>`;
    html += '<div class="offer-grid">';
    for (const o of s.offers) {
      const cargo = cargoOf(o.cargoId), dest = PORTS[o.dest], origin = PORTS[o.origin];
      const tooBig = o.teu > cap; const disabled = !canAccept || tooBig;
      const transitH = o.distNm / g.voyageSpeed(1);
      const net = o.estProfit;
      html += `<article class="offer-card ${disabled ? 'disabled' : ''}" style="--cc:${cargo.color}">
        <div class="offer-top"><div class="cargo-tag"><span class="cargo-ico">${ico(CARGO_ICON[cargo.id])}</span>${cargo.name}</div>${riskTag(o)}</div>
        <div class="offer-route"><b>${origin.short}</b><i></i><span>${fmtInt(o.distNm)} nm</span><i></i><b>${dest.short}</b></div>
        <div class="offer-shipper">${o.shipper} · ${origin.en} → ${dest.en}</div>
        <div class="offer-stats">
          <div><small>VOLUME · TEU</small><b>${o.teu}</b></div>
          <div><small>EST. TIME</small><b>${Math.round(transitH)} h</b></div>
          <div><small>DEADLINE</small><b>${(o.deadlineHours / 24).toFixed(1)} d</b></div>
          <div><small>REWARD · XP</small><b>+${o.xp}</b></div>
        </div>
        <div class="offer-money"><div class="rev"><small>FREIGHT REVENUE</small><b>${fmtMoney(o.revenue)}</b></div><div class="est"><small>EST. NET PROFIT</small><b class="${net >= 0 ? '' : 'neg'}">${fmtMoney(net, true)}</b></div></div>
        <div class="offer-wx">${wxStrip(o.weatherPlan)}</div>
        ${tooBig ? `<div class="ac-note" style="color:var(--red);margin:0 0 8px">Exceeds your ${cap} TEU capacity — refit Hull Capacity in the Shipyard.</div>` : ''}
        <button class="btn-primary small ${canAccept && !tooBig ? '' : ''}" data-action="accept-offer" data-id="${o.id}" ${disabled ? 'disabled' : ''} style="${disabled ? 'opacity:.5;cursor:not-allowed' : ''}">${s.offersPort !== s.portId ? '' : ''}Sign Contract · ${fmtMoney(o.revenue)}</button>
      </article>`;
    }
    html += '</div>';
    html += `<div class="market-foot"><button class="btn-outline" data-action="refresh-offers" ${canAccept ? '' : 'disabled'}>Refresh offers · Find a better contract</button></div>`;
    return html;
  }

  renderShipyard() {
    const g = this.game, s = g.s, def = PORTS[s.portId];
    const can = s.stage === 'moored' && (s.opsKind === null);
    let left = '<div class="panel-section-title"><span>SHIP REFIT · UPGRADES</span><span>Cash ' + fmtMoney(s.cash) + '</span></div>';
    for (const u of UPGRADES) {
      const tier = s.upgrades[u.id]; const maxed = tier >= u.max; const cost = maxed ? 0 : upgradeCost(u, tier);
      const afford = s.cash >= cost && can;
      let pips = ''; for (let i = 0; i < u.max; i++) pips += `<i class="${i < tier ? 'on' : ''}"></i>`;
      left += `<div class="upg-card ${maxed ? 'maxed' : ''}"><div class="upg-head"><div><b>${u.name}</b><small>${u.en}</small></div><span class="pips">${pips}</span></div><p>${u.desc}</p><div class="upg-foot"><b>${maxed ? 'Maxed out' : fmtMoney(cost)}</b><button class="btn-outline" data-action="upgrade" data-id="${u.id}" ${maxed || !afford ? 'disabled' : ''}>${maxed ? 'MAX' : afford ? 'Upgrade Lv.' + (tier + 1) : 'Not enough cash'}</button></div></div>`;
    }
    const fuelMissing = g.fuelCap - s.fuel; const fillCost = Math.round(fuelMissing * def.fuelPrice);
    const miss = 100 - s.hull; const repairCost = Math.round(miss * 1400);
    const rate = g.tonsPerDay(17.5);
    let right = `<div class="panel-section-title"><span>SERVICES & DRYDOCK</span><span>${def.name}</span></div>
      <div class="service-card"><h4>FUEL OIL · BUNKERING <span>$${def.fuelPrice}/t</span></h4><div class="bar"><i style="width:${(s.fuel / g.fuelCap * 100).toFixed(1)}%"></i></div>
        <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin-bottom:10px"><span>${s.fuel.toFixed(1)} / ${g.fuelCap} t</span><span>Fill tank ≈ ${fillCost > 0 ? fmtMoney(fillCost) : '—'}</span></div>
        <div class="svc-btns"><button class="btn-outline" data-action="refuel-50" ${!can || s.fuel >= g.fuelCap - 0.1 ? 'disabled' : ''}>+50 t</button><button class="btn-outline" data-action="refuel-full" ${!can || s.fuel >= g.fuelCap - 0.1 ? 'disabled' : ''}>Fill Tank</button></div>
        ${!can ? '<div class="ac-note">Fuel cannot be bunkered during a passage or cargo operation — berth first.</div>' : ''}</div>
      <div class="service-card"><h4>HULL REPAIR <span>${s.hull.toFixed(0)}%</span></h4><div class="bar hull"><i style="width:${s.hull.toFixed(1)}%"></i></div>
        <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin-bottom:10px"><span>${miss < 0.5 ? 'Hull in good condition' : 'Damage ' + miss.toFixed(0) + '% · about ' + fmtMoney(repairCost)}</span></div>
        <div class="svc-btns"><button class="btn-outline" data-action="repair" ${!can || miss < 0.5 || s.cash < repairCost ? 'disabled' : ''}>Repair to 100% in Dry Dock</button></div></div>
      <div class="service-card"><h4>SPECIFICATIONS</h4><div class="spec-list">
        <div><span>Cargo capacity</span><b>${g.capacityTeu} TEU</b></div><div><span>Slots</span><b>${g.capacityBoxes} boxes</b></div>
        <div><span>Eco speed</span><b>${g.voyageSpeed(0).toFixed(1)} kn</b></div><div><span>Standard speed</span><b>${g.voyageSpeed(1).toFixed(1)} kn</b></div>
        <div><span>Maximum speed</span><b>${g.voyageSpeed(2).toFixed(1)} kn</b></div><div><span>Fuel tank</span><b>${g.fuelCap} t</b></div>
        <div><span>Burn @ 17.5 kn</span><b>${rate.toFixed(1)} t/day</b></div><div><span>LOA / Beam</span><b>186 / 30 m</b></div>
      </div></div>`;
    return `<div class="panel-intro">While in port you can bunker fuel, repair the hull and invest in upgrades for MV PELAGIC HORIZON. Upgrades apply immediately and shape your future contracts and passages.</div><div class="yard-grid"><div>${left}</div><div>${right}</div></div>`;
  }

  renderLog() {
    const log = this.game.s.log;
    if (!log.length) return '<div class="panel-intro">The logbook is empty.</div>';
    const tags = { info: 'INFO', ops: 'OPS', port: 'PORT', voyage: 'SEA', money: 'FIN', warn: 'WARN', event: 'EVENT', contract: 'DEAL', level: 'RANK' };
    const day = (t) => 'D' + String(Math.floor(t / 24) + 1).padStart(2, '0');
    return `<div class="log-list">${log.map((l) => `<div class="log-item ${l.type}"><time>${day(l.t)} · ${fmtClock(l.t % 24)}</time><p><span class="lt">${tags[l.type] || 'LOG'}</span>${l.text}</p></div>`).join('')}</div>`;
  }

  renderHelp() {
    return `<div class="panel-intro"><b>PELAGIC</b> simulates the complete container-shipping loop: <b>book cargo → crane loading → tug unberthing → outbound pilotage → ocean passage → inbound pilotage → berthing & discharge → voyage settlement</b>. Follow the prompts in the right-hand action card to complete every voyage.</div>
    <div class="help-grid">
      <div class="help-card"><h4>Sailing Controls</h4><div class="keys-table">
        <kbd>W / S</kbd><span>Telegraph up / down (Reverse · Stop · Slow · Half · Full)</span>
        <kbd>A / D</kbd><span>Port / starboard rudder (self-centering when released)</span>
        <kbd>Q / E</kbd><span>Bow thruster left / right (most effective at low speed)</span>
        <kbd>Space</kbd><span>Engine stop (telegraph to zero)</span>
        <kbd>P</kbd><span>Hand over to the pilot / take the manual helm</span>
        <kbd>R</kbd><span>Sound the horn</span>
      </div></div>
      <div class="help-card"><h4>Cameras &amp; Interface</h4><div class="keys-table">
        <kbd>1</kbd><span>Orbit camera (drag to look around, scroll to zoom)</span>
        <kbd>2</kbd><span>Bridge view (first person)</span>
        <kbd>3</kbd><span>Cinema camera (automatic cuts between shots)</span>
        <kbd>4</kbd><span>Harbor panorama (port and city skyline)</span>
        <kbd>C</kbd><span>Cycle cameras</span>
        <kbd>H</kbd><span>Photo mode / hide or show the interface</span>
      </div></div>
      <div class="help-card"><h4>Quick Panels</h4><div class="keys-table">
        <kbd>B</kbd><span>Cargo market</span><kbd>U</kbd><span>Shipyard &amp; supplies</span><kbd>L</kbd><span>Voyage log</span>
        <kbd>P</kbd><span>Toggle manual / pilot autopilot</span><kbd>Esc</kbd><span>Close panel / leave photo mode</span>
      </div></div>
      <div class="help-card"><h4>Captain's Notes</h4><ul>
        <li>Top up fuel in the shipyard before sailing; running dry at sea is expensive.</li>
        <li>“Est. net profit” on every offer already deducts port dues and estimated bunker costs.</li>
        <li>Slowing down in heavy weather is safer; forcing through a storm can damage the hull and speed.</li>
        <li>The pilot handles unberthing, outbound and berthing automatically — press <kbd>P</kbd> or any helm key to take over at any time.</li>
      </ul></div>
    </div>`;
  }

  renderSettings() {
    const a = this.app, q = a.quality;
    return `<div class="panel-intro">Adjust render quality, volume and save data. Graphics changes take effect immediately.</div>
      <div class="set-row"><div><b>Graphics Quality</b><small>Ultra enables higher-resolution shadows, ambient occlusion and bloom</small></div><div class="seg" style="width:360px">${a.qualityNames.map((n, i) => `<button data-q="${i}" class="${i === q ? 'active' : ''}">${n.split(' · ')[0]}<small>${n.split(' · ')[1]}</small></button>`).join('')}</div></div>
      <div class="set-row"><div><b>Master Volume</b><small>Procedurally synthesised engine, sea, horn and UI sounds</small></div><div style="display:flex;align-items:center;gap:12px"><input id="set-vol" type="range" min="0" max="100" value="${Math.round((this.app.audio?.volume ?? 0.7) * 100)}" /><span id="set-vol-val" style="font:600 14px var(--font-mono);width:38px;text-align:right">${Math.round((this.app.audio?.volume ?? 0.7) * 100)}</span></div></div>
      <div class="set-row"><div><b>Career Progress</b><small>${this.game.levelInfo.title} · ${this.game.s.voyages} voyages completed · lifetime net ${fmtMoney(this.game.s.totalProfit)}</small></div><button class="btn-danger" data-action="reset-save">Clear Save &amp; Start Over</button></div>
      <div class="panel-intro" style="margin-top:18px">Version 1.0 · Real-time Three.js rendering · Every model, texture and sound is generated procedurally at runtime.</div>`;
  }

  bindSettings() {
    const seg = this.panelBody.querySelectorAll('[data-q]'); seg.forEach((b) => b.addEventListener('click', () => { this.app.setQuality(+b.dataset.q); this.renderPanel(); }));
    const vol = this.$('set-vol'); if (vol) vol.addEventListener('input', () => { const v = +vol.value; this.app.setVolume(v / 100); this.$('set-vol-val').textContent = v; });
  }

  // ------------------------------------------------------------ refresh (state-driven)
  onChange(reason) {
    if (!this.hudVisible) return;
    if (reason === 'restored') { this.hud.classList.remove('hidden'); }
    this.refresh();
    if (this.panel && ['market', 'shipyard', 'log', 'settings'].includes(this.panel)) this.renderPanel();
  }

  refresh() {
    const g = this.game, s = g.s, def = PORTS[s.portId];
    if (!s.started) return;
    this.$('hud-port').textContent = def.name; this.$('hud-terminal').textContent = def.terminal;
    const fl = this.$('hud-flag'); fl.className = 'flag-dot flag-' + def.flag;
    const lvl = g.levelInfo; const base = LEVELS[lvl.level].xp, next = lvl.next;
    this.$('hud-cash').textContent = fmtMoney(s.cash); this.$('hud-level').textContent = 'Lv.' + lvl.level; this.$('hud-title').textContent = lvl.title.split(' · ')[0];
    this.$('hud-xp').style.width = (next ? clamp((s.xp - base) / (next - base), 0, 1) * 100 : 100) + '%';
    // pipeline
    const active = this.activeStep();
    this.$('pipeline').querySelectorAll('.pipe-step').forEach((el) => { const i = +el.dataset.step; el.classList.toggle('active', i === active); el.classList.toggle('done', i < active); });
    this.$('pipeline').querySelectorAll('.pipe-line').forEach((el, k) => el.classList.toggle('done', k < active));
    // helm mode
    const helm = this.$('helm'); helm.classList.remove('mode-moored', 'mode-harbor', 'mode-voyage');
    const st = s.stage;
    if (st === 'voyage') helm.classList.add('mode-voyage');
    else if ((st === 'harbor_sail' || st === 'harbor_arrive') && !g.cutscene) helm.classList.add('mode-harbor');
    else helm.classList.add('mode-moored');
    // voyage buttons
    if (st === 'voyage') {
      const speeds = [0, 1, 2];
      this.$('voyage-speeds').innerHTML = speeds.map((i) => { const names = ['Eco', 'Standard', 'Full'], ens = ['ECO', 'STD', 'FULL']; return `<button data-action="speed-level" data-level="${i}" class="${i === s.speedLevel ? 'active' : ''}">${names[i]}<small>${g.voyageSpeed(i).toFixed(1)} kn · ${ens[i]}</small></button>`; }).join('');
      this.$('voyage-time').querySelectorAll('button').forEach((b) => b.classList.toggle('active', +b.dataset.mul === (s.voyage?.timeMul ?? s.timeMul)));
    }
    this.renderShipCard(); this.renderContractCard(); this.renderActionCard(); this.updateTitle();
  }

  activeStep() {
    const g = this.game, s = g.s, st = s.stage;
    if (st === 'loading') return 1;
    if (st === 'unloading') return 5;
    if (st === 'unberthing' || st === 'harbor_sail') return 2;
    if (st === 'voyage') return 3;
    if (st === 'harbor_arrive' || st === 'berthing') return 4;
    if (!s.contract) return 0;
    if (!s.cargoLoaded) return 1;
    if (s.justArrived) return 5;
    return 2;
  }

  renderShipCard() {
    const g = this.game, s = g.s;
    let status = STAGE_LABEL[s.stage] || 'Moored';
    if (s.stage === 'moored') status = s.contract ? (s.cargoLoaded ? (s.justArrived ? 'To Discharge' : 'Ready to Sail') : 'To Load') : 'Idle';
    const tag = this.$('ship-status'); tag.textContent = status;
    if (s.stage === 'voyage') { tag.className = 'tag amber'; } else if (s.hull < 40) { tag.className = 'tag red'; } else if (s.stage === 'moored' && !s.contract) { tag.className = 'tag grey'; } else { tag.className = 'tag'; }
    this.$('g-fuel').style.width = clamp(s.fuel / g.fuelCap, 0, 1) * 100 + '%'; this.$('g-fuel-val').textContent = s.fuel.toFixed(1) + ' / ' + g.fuelCap + ' t';
    const hb = this.$('g-hull'); hb.style.width = clamp(s.hull, 0, 100) + '%'; hb.classList.toggle('low', s.hull < 45); this.$('g-hull-val').textContent = s.hull.toFixed(0) + '%';
  }

  renderContractCard() {
    const g = this.game, s = g.s, c = s.contract, el = this.$('contract-card');
    if (!c) { el.innerHTML = ''; return; }
    const cargo = cargoOf(c.cargoId), origin = PORTS[c.origin], dest = PORTS[c.dest], def = PORTS[s.portId];
    let progHtml = '';
    const st = s.stage;
    if (st === 'loading') progHtml = `<div class="cc-progress"><small><span>CRANE LOADING · LOADING</span><span id="cc-prog-txt">${s.loadedBoxes} / ${c.boxes} boxes</span></small><div class="bar"><i id="cc-prog-fill" style="width:${(s.loadedBoxes / c.boxes * 100).toFixed(1)}%"></i></div></div>`;
    else if (st === 'voyage' && s.voyage) progHtml = `<div class="cc-progress"><small><span>OCEAN PASSAGE · PASSAGE</span><span id="cc-prog-txt">${(s.voyage.progress * 100).toFixed(1)}%</span></small><div class="bar"><i id="cc-prog-fill" style="width:${(s.voyage.progress * 100).toFixed(1)}%"></i></div></div>`;
    else if (st === 'unloading') progHtml = `<div class="cc-progress"><small><span>DISCHARGE · DISCHARGE</span><span id="cc-prog-txt">${s.loadedBoxes} / ${c.boxes} boxes</span></small><div class="bar"><i id="cc-prog-fill" style="width:${(s.loadedBoxes / c.boxes * 100).toFixed(1)}%"></i></div></div>`;
    else if (st === 'harbor_sail' || st === 'unberthing') progHtml = `<div class="cc-progress"><small><span>OUTBOUND PILOTAGE · OUTBOUND</span><span id="cc-prog-txt">${c.teu} TEU on board</span></small><div class="bar"><i style="width:100%;background:linear-gradient(90deg,var(--teal),var(--cyan))"></i></div></div>`;
    else if (st === 'harbor_arrive' || st === 'berthing') progHtml = `<div class="cc-progress"><small><span>INBOUND PILOTAGE · ARRIVAL</span><span id="cc-prog-txt">Arriving ${dest.short}</span></small><div class="bar"><i style="width:100%;background:linear-gradient(90deg,var(--teal),var(--cyan))"></i></div></div>`;
    else if (s.cargoLoaded) progHtml = `<div class="cc-progress"><small><span>CARGO LOADED · LOADED</span><span>${c.boxes} / ${c.boxes} boxes</span></small><div class="bar"><i style="width:100%;background:linear-gradient(90deg,var(--teal),var(--cyan))"></i></div></div>`;
    el.innerHTML = `<div class="card-head"><span>ACTIVE CONTRACT · CONTRACT</span><span class="tag amber">${cargo.name}</span></div>
      <div class="cc-route"><div class="cc-port"><b>${origin.short}</b><small>${origin.code}</small></div><div class="cc-line"><span class="cc-plane">${NAV_SHIP.replace('<svg', '<svg style="fill:currentColor;stroke:none"')}</span></div><div class="cc-port dest"><b>${dest.short}</b><small>${dest.code}</small></div></div>
      <div class="cc-cargo"><span class="cc-dot" style="background:${cargo.color}"></span><b>${c.shipper}</b><span>${c.teu} TEU · ${cargo.en}</span></div>
      <div class="cc-meta"><div><span>Distance</span><b>${fmtInt(c.distNm)} nm</b></div><div><span>Freight</span><b class="gold">${fmtMoney(c.revenue)}</b></div><div><span>Deadline</span><b id="cc-remain">—</b></div><div><span>Risk</span><b>${c.riskLabel}${st === 'voyage' && s.voyage?.wx ? ' / now: ' + s.voyage.wx.label : ''}</b></div></div>${progHtml}`;
  }

  renderActionCard() {
    const g = this.game, s = g.s, el = this.$('action-card'); if (!s.started) return;
    const st = s.stage, c = s.contract, def = PORTS[s.portId]; let h = '';
    if (st === 'moored' && !c) {
      h = `<div class="ac-kicker">CURRENT TASK · NEXT STEP</div><div class="ac-title">Line up the next cargo for MV PELAGIC HORIZON</div>
        <div class="ac-text">The ship is berthed at <b>${def.name}</b> with <b>${s.fuel.toFixed(0)} t</b> of fuel and hull at <b>${s.hull.toFixed(0)}%</b>. Open the cargo market and pick the right contract from ${s.offers.length} offers.</div>
        <button class="btn-primary" data-action="open-market">${ico('briefcase')} Open Cargo Market</button>
        <div class="ac-row"><button class="btn-outline" data-action="open-shipyard">${ico('wrench')} Shipyard &amp; Supplies</button></div>
        <div class="ac-note">Tip: top up fuel or refit at the shipyard before signing — bunkers here cost $${def.fuelPrice}/t.</div>`;
    } else if (st === 'moored' && c && !s.cargoLoaded && !s.justArrived) {
      const cargo = cargoOf(c.cargoId);
      h = `<div class="ac-kicker">CONTRACT SIGNED · READY TO LOAD</div><div class="ac-title">${cargo.name} · ${c.teu} TEU</div>
        <div class="ac-stats"><div><small>Destination</small><b>${PORTS[c.dest].short}</b></div><div><small>SLOTS</small><b>${c.boxes}</b></div><div><small>Freight</small><b>${fmtMoney(c.revenue)}</b></div></div>
        <button class="btn-primary" data-action="start-loading">${ico('box')} Start Loading · ${c.boxes} slots</button>
        <div class="ac-row"><button class="btn-outline danger" data-action="cancel-contract">Cancel Contract (fee $2,500)</button></div>
        <div class="ac-note">Four quay cranes work in parallel: shuttle trucks stage each box, then the spreader lifts it to its deck slot. Estimated time ${Math.max(6, Math.ceil(c.boxes / 4 * 1.25 / 1.6))} s.</div>`;
    } else if (st === 'loading') {
      h = `<div class="ac-kicker"><span class="pulse-dot"></span>QUAY CRANES AT WORK · LOADING</div><div class="ac-title">Loading ${c.cargoName || cargoOf(c.cargoId).name}</div>
        <div class="ac-progress"><small><span>Quay cranes · 4 in parallel</span><b id="ac-prog-txt">${s.loadedBoxes} / ${c.boxes}</b></small><div class="bar"><i id="ac-prog-fill" style="width:${(s.loadedBoxes / c.boxes * 100).toFixed(1)}%"></i></div></div>
        <div class="ac-note">Containers are lifted one by one from the apron to their deck slots. Press <kbd>3</kbd> or drag the camera to watch the cranes work.</div>`;
    } else if (st === 'moored' && c && s.cargoLoaded && !s.justArrived) {
      const dest = PORTS[c.dest];
      h = `<div class="ac-kicker">ALL FAST · READY TO SAIL</div><div class="ac-title">${c.teu} TEU loaded and lashed</div>
        <div class="ac-stats"><div><small>Destination</small><b>${dest.short}</b></div><div><small>Distance</small><b>${fmtInt(c.distNm)} nm</b></div><div><small>Port dues</small><b>${fmtMoney(c.portFees)}</b></div></div>
        <button class="btn-primary teal" data-action="depart">${ico('anchor')} Request Pilotage &amp; Depart</button>
        <div class="ac-note">Port dues are paid, tugs pull the ship clear of the berth and the pilot follows the buoyed channel to sea. Press <kbd>WASD</kbd> to take the helm at any time. Destination forecast: ${c.riskLabel}.</div>`;
    } else if (st === 'unberthing' || st === 'berthing') {
      const u = g.cutscene ? clamp(g.cutscene.t / g.cutscene.dur, 0, 1) : 1; const dep = st === 'unberthing';
      h = `<div class="ac-kicker"><span class="pulse-dot"></span>TUG ASSIST · UNDERWAY</div><div class="ac-title">${dep ? 'Tugs are unberthing the ship…' : 'Tugs are berthing the ship…'}</div>
        <div class="ac-progress"><small><span>${dep ? 'Cast off · tow · swing' : 'Slow · make fast · push alongside'}</span><b>${Math.round(u * 100)}%</b></small><div class="bar"><i id="ac-prog-fill" style="width:${(u * 100).toFixed(1)}%"></i></div></div>
        <div class="ac-note">${dep ? 'Two high-power tugs pull bow and stern clear of the quay, ready for the outbound channel.' : 'The pilot directs the tugs to ease the giant alongside the berth; mooring lines are about to be secured.'}</div>`;
    } else if (st === 'harbor_sail' || st === 'harbor_arrive') {
      const dep = st === 'harbor_sail'; const auto = g.nav.auto; const wps = dep ? HARBOR.outbound : HARBOR.inbound; const wi = Math.min(g.nav.wpIndex, wps.length - 1);
      h = `<div class="ac-kicker">${dep ? 'DEPARTURE · OUTBOUND PILOTAGE' : 'ARRIVAL · INBOUND PILOTAGE'} ${auto ? '<span class="tag" style="margin-left:4px">AUTO PILOT</span>' : '<span class="tag amber" style="margin-left:4px">MANUAL</span>'}</div>
        <div class="ac-title">${auto ? 'Pilot Autopilot Engaged' : 'Manual Helm'}</div>
        <div class="ac-stats"><div><small>Next waypoint</small><b id="ac-nav-wp">WP ${wi + 1}/${wps.length}</b></div><div><small>Distance</small><b id="ac-nav-dist">— m</b></div><div><small>Target speed</small><b id="ac-nav-spd">— kn</b></div></div>
        ${auto ? `<button class="btn-outline" data-action="manual">${ico('wrench')} Take the Helm · WASD</button>` : `<button class="btn-primary teal" data-action="engage-auto">${ico('target')} Hand Over to Pilot Autopilot</button>`}
        <div class="ac-note">${dep ? 'Follow the channel buoys (red to port, green to starboard) to the harbor entrance and pass the breakwater gap into open sea. Keep clear of the quay and breakwaters!' : 'Follow the buoyed channel into the basin; tugs then assist with berthing. On manual helm, slow down and track the cyan route on the radar.'}</div>`;
    } else if (st === 'voyage' && s.voyage) {
      const v = s.voyage, o = PORTS[v.origin], d = PORTS[v.dest], wx = v.wx || { label: '—' };
      h = `<div class="ac-kicker">OCEAN PASSAGE · AT SEA ${v.timeMul > 1 ? '· ×' + v.timeMul : ''}</div>
        <div class="ac-title">${o.short} → ${d.short} · ${fmtInt(v.distNm)} nm</div>
        <div class="voyage-bar"><div class="track"></div><div class="fill" id="vy-fill" style="width:0%"></div><div class="pt" style="left:8px"></div><div class="pt end" style="right:0;left:auto"></div><div class="ship-m" id="vy-ship" style="left:8px">${NAV_SHIP}</div><span class="lbl l">${o.code}</span><span class="lbl r">${d.code}</span></div>
        <div class="ac-stats"><div><small>Distance to go</small><b id="vy-remain">— nm</b></div><div><small>Time to go</small><b id="vy-eta">—</b></div><div><small>Fuel left</small><b id="vy-fuel">— t</b></div></div>
        <div class="wx-row"><div class="wx-chip"><small>Weather now</small><span id="vy-wx">${wx.label}</span></div><div class="wx-chip"><small>SEA STATE</small><span id="vy-sea">—</span></div><div class="wx-chip"><small>Under way</small><span id="vy-elapsed">—</span></div></div>
        <div class="ac-progress"><small><span>VOYAGE PROGRESS · VOYAGE</span><b id="vy-pct">0%</b></small><div class="bar"><i id="vy-fill2" style="width:0%"></i></div></div>
        <div class="ac-note">Passage time is compressed (switch ×1 / ×2 / ×4 at the bottom). Incidents pause the passage until you decide; watch the fuel — running dry means an expensive emergency tow and a long delay.</div>`;
    } else if (st === 'moored' && c && s.justArrived && s.cargoLoaded) {
      h = `<div class="ac-kicker">BERTHED · READY FOR DISCHARGE</div><div class="ac-title">Berthed at ${def.name}</div>
        <div class="ac-stats"><div><small>Cargo</small><b>${c.teu} TEU</b></div><div><small>Slots</small><b>${c.boxes}</b></div><div><small>Freight</small><b>${fmtMoney(c.revenue)}</b></div></div>
        <button class="btn-primary" data-action="start-unloading">${ico('box')} Start Discharge · ${c.boxes} slots</button>
        <div class="ac-note">Quay cranes unload each container onto a shuttle truck heading for the yard. The voyage settles automatically once every slot is clear.</div>`;
    } else if (st === 'unloading') {
      const total = s.totalBoxes || (c ? c.boxes : 1);
      h = `<div class="ac-kicker"><span class="pulse-dot"></span>QUAY CRANES AT WORK · DISCHARGE</div><div class="ac-title">Discharging ${cargoOf(c.cargoId).name}</div>
        <div class="ac-progress"><small><span>Ship → truck → yard</span><b id="ac-prog-txt">${s.loadedBoxes} / ${total}</b></small><div class="bar"><i id="ac-prog-fill" style="width:${(s.loadedBoxes / total * 100).toFixed(1)}%"></i></div></div>
        <div class="ac-note">Shuttle trucks run between the quay cranes and the yard stack. The voyage settlement sheet appears as soon as the last box is clear.</div>`;
    }
    el.innerHTML = h;
  }

  // ------------------------------------------------------------ live updates
  update(dt) {
    this.time += dt;
    const g = this.game, s = g.s;
    if (!this.hudVisible || !s.started) return;
    // topbar env
    let hours = PORTS[s.portId].mood.hours, wxLabel = '';
    const def = PORTS[s.portId];
    if (s.stage === 'voyage' && s.voyage) { hours = g.sky.hours; wxLabel = (s.voyage.wx?.label || '') + ' · At Sea'; }
    else { wxLabel = phaseLabel(hours) + ' · ' + (WX_LABEL[g.harborWeather.cloud > 0.8 ? 'storm' : g.harborWeather.rain > 0.4 ? 'rain' : g.harborWeather.cloud > 0.6 ? 'overcast' : g.harborWeather.cloud > 0.3 ? 'partly' : 'clear'] || 'Clear'); }
    this.$('hud-clock').textContent = fmtClock(hours); this.$('hud-weather').textContent = wxLabel;
    // ship stats
    const c = s.contract; let onboard = 0;
    if (c) onboard = s.stage === 'unloading' ? Math.max(0, (s.totalBoxes || c.boxes) - s.loadedBoxes) : (s.cargoLoaded ? c.boxes : s.loadedBoxes);
    const cargoTeu = onboard * 2;
    const speedKn = g.currentSpeedLevelKn();
    this.$('s-cargo').textContent = cargoTeu + ' / ' + g.capacityTeu + ' TEU';
    this.$('s-speed').textContent = speedKn.toFixed(1) + ' kn';
    this.$('s-boxes').textContent = onboard + ' / ' + g.capacityBoxes;
    const spForRate = s.stage === 'voyage' && s.voyage ? g.voyageSpeed(s.voyage.speedLevel) * s.voyage.speedLimitMul : 17.5;
    this.$('s-rate').textContent = g.tonsPerDay(spForRate).toFixed(1) + ' t/day';
    this.$('g-fuel').style.width = clamp(s.fuel / g.fuelCap, 0, 1) * 100 + '%'; this.$('g-fuel-val').textContent = s.fuel.toFixed(1) + ' / ' + g.fuelCap + ' t';
    const hb = this.$('g-hull'); hb.style.width = clamp(s.hull, 0, 100) + '%'; hb.classList.toggle('low', s.hull < 45); this.$('g-hull-val').textContent = s.hull.toFixed(0) + '%';
    // helm center
    this.$('hud-speed').textContent = speedKn.toFixed(1);
    const nav = g.nav; let sub = '';
    if (s.stage === 'moored') sub = s.contract ? (s.justArrived ? 'Berthed · awaiting discharge' : s.cargoLoaded ? 'Lines secured · ready to sail' : s.stage === 'moored' && s.loadedBoxes > 0 && !s.cargoLoaded ? 'Cranes at work' : 'Moored · engine on stand-by') : 'Moored · engine on stand-by';
    else if (s.stage === 'loading') sub = 'Loading with quay cranes · engine on stand-by';
    else if (s.stage === 'unloading') sub = 'Discharging with quay cranes';
    else if (s.stage === 'unberthing' || s.stage === 'berthing') sub = 'Tugs manoeuvring the ship';
    else if (s.stage === 'voyage') sub = `Bound for ${PORTS[s.voyage.dest].short} · ${s.voyage.wx?.label || ''} · warp ×${Math.round(2000 * s.voyage.timeMul)}`;
    else sub = nav.auto ? 'Pilot autopilot · AUTO PILOT' : 'Manual helm · MANUAL HELM';
    this.$('helm-sub').textContent = sub;
    // telegraph highlight
    const tIdx = nav.auto ? -1 : (s.stage === 'harbor_sail' || s.stage === 'harbor_arrive' ? nav.throttleIdx : 1);
    this.$('telegraph').querySelectorAll('.tstep').forEach((b) => b.classList.toggle('active', +b.dataset.idx === tIdx));
    // rudder indicator
    const r = clamp(nav.rudder, -1, 1); const fill = this.$('rudder-fill');
    if (r >= 0) { fill.style.left = '50%'; fill.style.width = (r * 50) + '%'; } else { fill.style.left = (50 + r * 50) + '%'; fill.style.width = (-r * 50) + '%'; }
    this.$('rudder-val').textContent = Math.round(r * 35) + '°';
    // dynamic contract progress
    const ccFill = this.$('cc-prog-fill'), ccTxt = this.$('cc-prog-txt');
    if (ccFill && c) {
      if (s.stage === 'loading' || s.stage === 'unloading') { const total = s.totalBoxes || c.boxes; const f = clamp(s.loadedBoxes / total, 0, 1) * 100; ccFill.style.width = f + '%'; if (ccTxt) ccTxt.textContent = s.loadedBoxes + ' / ' + total + ' boxes'; }
      else if (s.stage === 'voyage' && s.voyage) { const f = clamp(s.voyage.progress, 0, 1) * 100; ccFill.style.width = f + '%'; if (ccTxt) ccTxt.textContent = f.toFixed(1) + '%'; }
    }
    const ccRemain = this.$('cc-remain'); if (ccRemain && c) { const rem = c.deadlineHours - (s.gameHours - s.acceptedAt); ccRemain.textContent = rem >= 0 ? fmtDur(rem) : 'Overdue'; ccRemain.style.color = rem < 12 ? 'var(--red)' : ''; }
    // action card dynamic
    const acFill = this.$('ac-prog-fill');
    if (acFill) {
      if (s.stage === 'loading' || s.stage === 'unloading') { const total = s.totalBoxes || (c ? c.boxes : 1); const f = clamp(s.loadedBoxes / total, 0, 1) * 100; acFill.style.width = f + '%'; const t = this.$('ac-prog-txt'); if (t) t.textContent = s.loadedBoxes + ' / ' + total; }
      else if (s.stage === 'unberthing' || s.stage === 'berthing') { const u = g.cutscene ? clamp(g.cutscene.t / g.cutscene.dur, 0, 1) : 1; acFill.style.width = (u * 100) + '%'; }
    }
    if (s.stage === 'harbor_sail' || s.stage === 'harbor_arrive') {
      const dep = s.stage === 'harbor_sail'; const wps = dep ? HARBOR.outbound : HARBOR.inbound; const wi = Math.min(nav.wpIndex, wps.length - 1); const wp = wps[wi];
      const dist = Math.hypot(wp.x - nav.x, wp.z - nav.z);
      const a1 = this.$('ac-nav-dist'), a2 = this.$('ac-nav-spd'), a3 = this.$('ac-nav-wp');
      if (a1) a1.textContent = Math.round(dist) + ' m'; if (a2) a2.textContent = (nav.auto ? nav.speedTarget : g._targetSpeed(nav.throttleIdx)).toFixed(1) + ' kn'; if (a3) a3.textContent = `WP ${wi + 1}/${wps.length}`;
    }
    if (s.stage === 'voyage' && s.voyage) {
      const v = s.voyage; const p = clamp(v.progress, 0, 1);
      const remH = Math.max(0, (1 - p) * v.distNm / Math.max(4, v.speedKn || 15));
      const f1 = this.$('vy-fill'), f2 = this.$('vy-fill2'), sh = this.$('vy-ship');
      if (f1) f1.style.width = `calc(${(p * 100).toFixed(2)}% - ${p * 16}px + 8px)`;
      const setTxt = (id, t) => { const el = this.$(id); if (el) el.textContent = t; };
      if (sh) sh.style.left = `calc(8px + ${(p * 100).toFixed(2)}% - ${p * 16}px)`;
      if (f2) f2.style.width = (p * 100).toFixed(1) + '%';
      setTxt('vy-pct', (p * 100).toFixed(1) + '%');
      setTxt('vy-remain', fmtInt(v.distNm * (1 - p)) + ' nm');
      setTxt('vy-eta', fmtDur(remH));
      setTxt('vy-fuel', s.fuel.toFixed(1) + ' t');
      setTxt('vy-wx', (v.wx?.label || '—')); setTxt('vy-sea', v.wx ? (v.wx.amp < 1.0 ? 'Slight' : v.wx.amp < 1.8 ? 'Moderate' : 'Rough') + ' ' + v.wx.amp.toFixed(1) + ' m' : '—');
      setTxt('vy-elapsed', fmtDur(v.elapsedH + v.extraHours));
      this.$('voyage-time')?.querySelectorAll('button').forEach((b) => b.classList.toggle('active', +b.dataset.mul === v.timeMul));
      this.$('voyage-speeds')?.querySelectorAll('button').forEach((b) => b.classList.toggle('active', +b.dataset.level === v.speedLevel));
    }
    // radio
    if (this.radioVisible > 0) { this.radioVisible -= dt; if (this.radioVisible <= 0) this.$('radio').classList.add('hidden'); }
    // radar, compass
    this.drawCompass(nav.heading || 0); this.drawRadar();
  }

  drawCompass(hdg) {
    const c = this.compassCtx; const w = 420, h = 46; c.save(); c.scale(this.dpr, this.dpr); c.clearRect(0, 0, w, h);
    const pxPerDeg = 3.2; const cx = w / 2;
    c.strokeStyle = 'rgba(160, 200, 225, 0.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(20, 32); c.lineTo(w - 20, 32); c.stroke();
    const start = Math.floor((hdg - 70) / 5) * 5;
    for (let d = start; d <= hdg + 70; d += 5) {
      const x = cx + (d - hdg) * pxPerDeg; const dd = mod(d, 360); const major = dd % 30 === 0; const mid = dd % 10 === 0;
      const fade = clamp(1 - Math.abs(d - hdg) / 68, 0, 1);
      if (!mid) { c.strokeStyle = `rgba(150,195,220,${0.25 * fade})`; c.beginPath(); c.moveTo(x, 26); c.lineTo(x, 32); c.stroke(); continue; }
      c.strokeStyle = `rgba(190,225,245,${(major ? 0.7 : 0.4) * fade})`; c.beginPath(); c.moveTo(x, major ? 16 : 22); c.lineTo(x, 32); c.stroke();
      const card = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[dd];
      if (card) { c.fillStyle = dd === 0 ? `rgba(255,179,71,${fade})` : `rgba(235,245,252,${fade})`; c.font = '700 15px Rajdhani, sans-serif'; c.textAlign = 'center'; c.fillText(card, x, 12); }
      else if (major) { c.fillStyle = `rgba(170,205,228,${0.75 * fade})`; c.font = '600 11px Rajdhani, sans-serif'; c.textAlign = 'center'; c.fillText(String(dd), x, 11); }
    }
    // center pointer
    c.fillStyle = '#ffb347'; c.beginPath(); c.moveTo(cx, 39); c.lineTo(cx - 6, 30); c.lineTo(cx + 6, 30); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,211,122,0.12)'; c.fillRect(cx - 16, 14, 32, 25);
    c.fillStyle = '#ffd37a'; c.font = '700 13px Rajdhani, sans-serif'; c.textAlign = 'center'; c.fillText(String(Math.round(mod(hdg, 360))).padStart(3, '0') + '°', cx, 10 + 4);
    c.restore();
  }

  drawRadar() {
    const g = this.game, s = g.s, nav = g.nav, cv = this.radarCanvas, c = this.radarCtx; const W = 236, cx = W / 2, cy = W / 2;
    c.save(); c.scale(this.dpr, this.dpr); c.clearRect(0, 0, W, W);
    c.save(); c.beginPath(); c.arc(cx, cy, cx - 2, 0, TAU); c.clip(); c.fillStyle = '#03131b'; c.fillRect(0, 0, W, W);
    c.strokeStyle = 'rgba(95, 205, 195, 0.15)'; c.lineWidth = 1; for (const rr of [0.34, 0.67, 1.0]) { c.beginPath(); c.arc(cx, cy, (cx - 4) * rr, 0, TAU); c.stroke(); }
    c.beginPath(); c.moveTo(cx, 3); c.lineTo(cx, W - 3); c.moveTo(3, cy); c.lineTo(W - 3, cy); c.stroke();
    let rangeLabel = 'RNG 0.3 NM';
    if (s.stage === 'voyage') {
      rangeLabel = 'RNG 12 NM';
      const a = this.time * 1.5 % TAU; const grad = c.createConicGradient(a, cx, cy); grad.addColorStop(0, 'rgba(90,235,195,0.34)'); grad.addColorStop(0.14, 'rgba(90,235,195,0)'); grad.addColorStop(1, 'rgba(90,235,195,0)'); c.fillStyle = grad; c.fillRect(0, 0, W, W);
      const wx = s.voyage?.wx || { storm: 0, rain: 0 }; const n = Math.round(5 + wx.storm * 30 + wx.rain * 12);
      for (let i = 0; i < n; i++) { const r1 = Math.abs(Math.sin(i * 12.9898 + 4) * 43758.5453) % 1; const r2 = Math.abs(Math.sin(i * 78.233 + 9) * 24634.6345) % 1; const ang = r1 * TAU + this.time * 0.02 * (r2 > 0.5 ? 1 : -1); const rad = (0.2 + r2 * 0.74) * (cx - 8); const al = (0.07 + 0.16 * wx.storm + 0.08 * wx.rain) * Math.abs(Math.sin(this.time * 0.8 + i)); c.fillStyle = `rgba(95, 225, 190, ${al})`; c.beginPath(); c.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 2 + r2 * 6, 0, TAU); c.fill(); }
      c.fillStyle = 'rgba(120, 220, 235, 0.35)'; c.font = '600 9px JetBrains Mono, monospace'; c.textAlign = 'center'; c.fillText('OPEN SEA · NO LAND ECHO', cx, W - 14);
    } else {
      const st = s.stage; const harborView = ['harbor_sail', 'harbor_arrive', 'unberthing', 'berthing'].includes(st);
      const R = harborView ? 300 : 240; const k = (cx - 6) / R; const hd = (nav.heading || 90) * DEG; const sinH = Math.sin(hd), cosH = Math.cos(hd);
      const tf = (wx, wz) => { const dx = wx - nav.x, dz = wz - nav.z; return [cx + (dx * cosH + dz * sinH) * k, cy - (dx * sinH - dz * cosH) * k]; };
      const poly = (pts, fill, stroke, lw = 1) => { c.beginPath(); pts.forEach((p, i) => { const q = tf(p[0], p[1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } };
      poly([[-720, 0], [720, 0], [720, -700], [-720, -700]], 'rgba(36, 68, 66, 0.62)');
      // channel center
      c.strokeStyle = 'rgba(110, 215, 235, 0.32)'; c.setLineDash([5, 5]); c.lineWidth = 1.2; c.beginPath(); let p = tf(0, -60); c.moveTo(p[0], p[1]); p = tf(0, 940); c.lineTo(p[0], p[1]); c.stroke(); c.setLineDash([]);
      // quay edge
      c.strokeStyle = '#ffb347'; c.lineWidth = 2.2; c.beginPath(); let a1 = tf(-700, 0), a2 = tf(700, 0); c.moveTo(a1[0], a1[1]); c.lineTo(a2[0], a2[1]); c.stroke();
      // berth footprint
      poly([[-93, 8], [93, 8], [93, 38], [-93, 38]], 'rgba(255,179,71,0.12)', 'rgba(255,200,110,0.85)', 1.4);
      // breakwaters
      for (const sd of [-1, 1]) { const b1 = tf(sd * (HARBOR.gapHalf + 8), HARBOR.breakZ), b2 = tf(sd * 1680, HARBOR.breakZ); c.strokeStyle = 'rgba(190,205,212,0.75)'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(b1[0], b1[1]); c.lineTo(b2[0], b2[1]); c.stroke(); }
      // buoys
      if (g.port) for (const b of g.port.buoys) { const q = tf(b.x, b.z); c.fillStyle = b.red ? '#ff5a48' : '#3ce88a'; c.beginPath(); c.arc(q[0], q[1], 2.4, 0, TAU); c.fill(); }
      // waypoints
      const wps = s.direction === 'out' ? HARBOR.outbound : (s.direction === 'in' ? HARBOR.inbound : null);
      if (wps && harborView) {
        c.strokeStyle = 'rgba(110, 230, 255, 0.85)'; c.lineWidth = 1.4; c.setLineDash([3, 4]); c.beginPath(); const s0 = tf(nav.x, nav.z); c.moveTo(s0[0], s0[1]); for (let i = Math.min(nav.wpIndex, wps.length - 1); i < wps.length; i++) { const q = tf(wps[i].x, wps[i].z); c.lineTo(q[0], q[1]); } c.stroke(); c.setLineDash([]);
        for (let i = 0; i < wps.length; i++) { const q = tf(wps[i].x, wps[i].z); const next = i === nav.wpIndex; c.fillStyle = next ? '#ffd37a' : 'rgba(110,230,255,0.55)'; c.beginPath(); c.arc(q[0], q[1], next ? 4 : 2.4, 0, TAU); c.fill(); if (next) { c.strokeStyle = 'rgba(255,211,122,0.65)'; c.lineWidth = 1.2; c.beginPath(); c.arc(q[0], q[1], 7 + Math.sin(this.time * 4) * 1.6, 0, TAU); c.stroke(); } }
      }
      // heading-up vessel icon at centre (berth canvas at berth)
      c.save(); c.translate(cx, cy); c.fillStyle = '#ffd37a'; c.strokeStyle = 'rgba(20,14,4,0.65)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -11); c.lineTo(3.8, -3.5); c.lineTo(3.8, 8); c.lineTo(2.2, 10.5); c.lineTo(-2.2, 10.5); c.lineTo(-3.8, 8); c.lineTo(-3.8, -3.5); c.closePath(); c.fill(); c.stroke(); c.restore();
    }
    // north marker
    const hd2 = (s.stage === 'voyage' ? 0 : (nav.heading || 0)) * DEG; const nx = cx - Math.sin(hd2) * (cx - 15), ny = cy + Math.cos(hd2) * (cx - 15); if (s.stage !== 'voyage') { c.fillStyle = 'rgba(6,20,28,0.8)'; c.beginPath(); c.arc(nx, ny, 8, 0, TAU); c.fill(); c.fillStyle = '#7fe3ff'; c.font = '700 10px Rajdhani, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', nx, ny + 0.5); }
    c.restore();
    // outer ring
    c.strokeStyle = 'rgba(120, 225, 210, 0.42)'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, cx - 1.5, 0, TAU); c.stroke();
    c.fillStyle = 'rgba(130, 230, 215, 0.5)'; for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; c.beginPath(); c.arc(cx + Math.cos(a) * (cx - 5), cy + Math.sin(a) * (cx - 5), i % 3 === 0 ? 1.4 : 0.7, 0, TAU); c.fill(); }
    c.restore();
    const rl = this.$('radar-range'), rfootL = this.$('radar-foot-l'), rfootR = this.$('radar-foot-r');
    if (rl) rl.textContent = rangeLabel; if (rfootL) rfootL.textContent = 'HDG ' + String(Math.round(mod(nav.heading || 0, 360))).padStart(3, '0') + '°'; if (rfootR) rfootR.textContent = 'SOG ' + g.currentSpeedLevelKn().toFixed(1) + ' kn';
  }

  // ------------------------------------------------------------ notifications
  toast(text, type = 'info') {
    const el = document.createElement('div'); el.className = 'toast ' + type; el.textContent = text; this.toastsEl.appendChild(el);
    while (this.toastsEl.children.length > 4) this.toastsEl.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 420); }, 3400);
  }
  showRadio(r) {
    const el = this.$('radio'); if (!r) { el.classList.add('hidden'); return; }
    this.$('radio-speaker').textContent = r.speaker; this.$('radio-text').textContent = r.text; el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; this.radioVisible = 7.2;
  }
  showArrival(p) {
    const b = this.$('arrival-banner'); this.$('ab-sub').textContent = 'ARRIVAL · PILOT STATION'; this.$('ab-title').textContent = 'Arriving · ' + p.def.name; this.$('ab-en').textContent = p.def.en;
    b.classList.remove('hidden', 'out'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
    clearTimeout(this._abT1); clearTimeout(this._abT2); this._abT1 = setTimeout(() => { b.classList.add('out'); }, 4800); this._abT2 = setTimeout(() => { b.classList.add('hidden'); }, 5700);
  }

  // ------------------------------------------------------------ modals
  showEventModal(ae) {
    let m = this.$('event-modal'); if (!m) { m = document.createElement('div'); m.id = 'event-modal'; m.className = 'modal-backdrop'; this.modalRoot.appendChild(m); m.addEventListener('click', (e) => { const el = e.target.closest('[data-action]'); if (!el) return; const a = el.dataset.action; if (a === 'event-opt') this.game.resolveEvent(+el.dataset.i); else if (a === 'event-continue') this.game.closeEvent(); }); }
    const def = ae.def, accent = def.accent;
    let inner = '';
    if (!ae.resolved) {
      inner = `<div class="ev-head"><div class="ev-icon">${ico(def.icon)}</div><div><div class="ev-tag">${def.tag}</div><div class="ev-title">${def.title}</div></div></div>
        <div class="ev-text">${def.text}</div>
        <div class="ev-options">${def.options.map((o, i) => `<button class="ev-opt" data-action="event-opt" data-i="${i}"><span class="ev-num">${i + 1}</span><span><b>${o.label}</b><small>${o.sub}</small></span>${ico('arrow')}</button>`).join('')}</div>`;
      m.innerHTML = `<div class="event-card" style="--evc:${accent}">${inner}</div>`;
    } else {
      inner = `<div class="ev-head"><div class="ev-icon">${ico('check')}</div><div><div class="ev-tag">${def.tag}</div><div class="ev-title">${def.title}</div></div></div>
        <div class="ev-outcome"><div class="ev-chosen">Your decision · ${ae.chosen}</div><div class="ev-out-text">${ae.outcome}</div>
        <div class="ev-fx">${ae.effects.map((f) => `<span class="${/bonus|none|no |safe|-8%|-10%|-2 h|clear|smooth|untouched|award|calm/i.test(f) ? 'good' : ''}">${f}</span>`).join('')}</div>
        <button class="btn-primary" data-action="event-continue">Continue Passage ${ico('arrow')}</button></div>`;
      m.innerHTML = `<div class="event-card" style="--evc:${accent}">${inner}</div>`;
    }
  }

  showSettlement(r) {
    this.settleOpen = true;
    const g = this.game, lvl = g.levelInfo;
    let m = this.$('settle-modal'); if (!m) { m = document.createElement('div'); m.id = 'settle-modal'; m.className = 'modal-backdrop'; this.modalRoot.appendChild(m); m.addEventListener('click', (e) => { if (e.target.closest('[data-action="settle-continue"]')) this.closeSettlement(); }); }
    const base = LEVELS[lvl.level].xp, next = lvl.next; const pct = next ? clamp((g.s.xp - base) / (next - base), 0, 1) * 100 : 100;
    const rows = [
      `<div class="st-row pos"><span>Freight revenue · ${r.cargoName} ${r.teu} TEU</span><i></i><b>+${fmtMoney(r.revenue)}</b></div>`,
      r.bonus > 0 ? `<div class="st-row pos"><span>On-time delivery bonus · ON-TIME BONUS (5%)</span><i></i><b>+${fmtMoney(r.bonus)}</b></div>` : `<div class="st-row"><span>On-time bonus · missed deadline by ${fmtDur(Math.max(0, r.elapsedH - r.deadlineH))}</span><i></i><b>$0</b></div>`,
      Math.abs(r.special) > 0.5 ? `<div class="st-row ${r.special > 0 ? 'pos' : 'neg'}"><span>Voyage incidents · INCIDENTS</span><i></i><b>${fmtMoney(r.special, true)}</b></div>` : '',
      `<div class="st-row neg"><span>Port dues · pilotage / tugs / berthing</span><i></i><b>-${fmtMoney(r.portFees)}</b></div>`,
      `<div class="st-row neg"><span>Bunker cost · refuelled this voyage</span><i></i><b>-${fmtMoney(r.fuelCost)}</b></div>`,
      `<div class="st-row total"><span>NET PROFIT · VOYAGE NET</span><i></i><b style="color:${r.net >= 0 ? 'var(--gold)' : 'var(--red)'}">${fmtMoney(r.net, true)}</b></div>`,
    ].join('');
    m.innerHTML = `<div class="settle-card"><div class="st-kicker">VOYAGE SETTLED · SETTLEMENT</div><div class="st-title">${r.originName} → ${r.destName}</div>
      <div class="st-route">${r.shipper} · ${r.cargoName} ${r.teu} TEU · ${fmtInt(r.distNm)} nm · elapsed ${fmtDur(r.elapsedH)} (deadline ${fmtDur(r.deadlineH)})</div>
      <div class="st-hero"><small>NET PROFIT · VOYAGE NET</small><b class="${r.net < 0 ? 'neg' : ''}">${fmtMoney(r.net, true)}</b><span>Freight received ${fmtMoney(r.income + r.special)} · burned ${r.fuelBurned.toFixed(1)} t of fuel</span></div>
      <div class="st-rows">${rows}</div>
      ${r.levelUp ? `<div class="st-levelup">★ Promotion · ${r.levelUp.title}</div>` : ''}
      <div class="st-xp"><span>Lv.${lvl.level} ${lvl.title.split(' · ')[0]}</span><div class="xpbar"><i style="width:${pct}%"></i></div><small>+${r.xp} XP${next ? ' · ' + Math.max(0, Math.ceil(next - g.s.xp)) + ' XP to next rank' : ' · max rank'}</small></div>
      <button class="btn-primary" data-action="settle-continue">Continue Career ${ico('arrow')}</button></div>`;
  }
  closeSettlement() { this.settleOpen = false; const m = this.$('settle-modal'); if (m) m.remove(); this.refresh(); }

  setPhotoMode(on) {
    this.photo = on; document.body.classList.toggle('photo', on); this.$('photo-chip').classList.toggle('hidden', !on);
    if (!on) this.refresh();
  }
  setFade(opacity) { this.fadeEl.style.opacity = opacity; }
}