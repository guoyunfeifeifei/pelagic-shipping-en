// Official screenshot capture & smoke test.
// Usage: node scripts/capture.js  (expects a preview server on http://127.0.0.1:4174 or starts one)
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4174';
const EDGE = process.env.CHROME_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const OUT = 'screenshots';
fs.mkdirSync(path.join(OUT, 'ports'), { recursive: true });

async function ensureServer() {
  try { const r = await fetch(BASE + '/', { signal: AbortSignal.timeout(1500) }); if (r.ok) return null; } catch (e) { }
  const child = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'preview', '--port', '4174', '--host', '127.0.0.1'], { cwd: process.cwd(), stdio: 'ignore', detached: false, shell: process.platform === 'win32' });
  for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 500)); try { const r = await fetch(BASE + '/'); if (r.ok) return child; } catch (e) { } }
  throw new Error('preview server did not start');
}

const serverChild = await ensureServer();
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text().slice(0, 240)); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + (e.stack || e.message).split('\n').slice(0, 2).join(' | ')));
const wait = (ms) => page.waitForTimeout(ms);
const shot = async (name, delay = 0) => { if (delay) await wait(delay); await page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 86 }); console.log('  ✓', name); };
const state = () => page.evaluate(() => { const g = window.__app.game; return { stage: g.s.stage, port: g.s.portId, cash: g.s.cash, xp: g.s.xp, auto: g.nav.auto, prog: g.s.voyage ? +g.s.voyage.progress.toFixed(3) : null }; });

try {
  console.log('▸ booting game');
  await page.goto(BASE + '/?nosave=1&q=2', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__app && window.__app.ready === true, null, { timeout: 90000 });
  await wait(3600);
  await shot('01-title');
  await page.click('#btn-start');
  await wait(2200);
  await shot('02-harbor-shanghai');
  // market
  await page.click('[data-action="open-market"]'); await wait(800);
  await shot('03-market');
  const offerBtns = await page.$$('[data-action="accept-offer"]');
  await offerBtns[4].click(); await wait(900);
  await shot('04-contract-accepted');
  // loading
  await page.click('[data-action="start-loading"]'); await wait(2800);
  await shot('05-loading-cranes');
  // close-up photo mode of quay cranes at work
  await page.evaluate(() => { const a = window.__app; a.setPhotoMode(true); a.rig.setMode('orbit', true); const o = { th: 0.78, ph: 0.3, r: 168, x: 8, y: 19, z: -4 }; Object.assign(a.rig.orb, o); Object.assign(a.rig.orbT, o); });
  await wait(1500); await shot('06-photo-crane-closeup'); await wait(1400); await shot('07-photo-crane-closeup-b');
  await page.evaluate(() => { window.__app.setPhotoMode(false); });
  await page.waitForFunction(() => window.__app.game.s.cargoLoaded && window.__app.game.s.stage === 'moored', null, { timeout: 90000 });
  await wait(900); await shot('08-loaded-ready');
  // departure with tugs
  await page.click('[data-action="depart"]'); await wait(3300);
  await shot('09-unberthing-tugs');
  await page.evaluate(() => { const g = window.__app.game; if (g.cutscene) g.cutscene.t = g.cutscene.dur - 0.06; });
  await wait(1900); await shot('10-harbor-outbound');
  await wait(8500); await shot('11-harbor-outbound-b');
  // voyage
  await page.evaluate(() => { const g = window.__app.game; g.nav.x = 0; g.nav.z = 836; g.nav.heading = 180; g.nav.auto = true; g.nav.wpIndex = 4; });
  await page.waitForFunction(() => window.__app.game.s.stage === 'voyage', null, { timeout: 20000 });
  await wait(2600); await shot('12-voyage-start');
  // first event
  await page.evaluate(() => { const g = window.__app.game, v = g.s.voyage; const ev = v.events.find((e) => !e.done); if (ev) v.progress = Math.max(v.progress, ev.t + 0.004); });
  await page.waitForSelector('.ev-opt', { timeout: 8000 }).catch(() => { }); await wait(700); await shot('13-event-modal');
  const opt = await page.$('.ev-opt'); if (opt) { await opt.click(); await wait(900); await shot('14-event-outcome'); const cont = await page.$('[data-action="event-continue"]'); if (cont) await cont.click(); } else { console.log('  ! event modal not found'); }
  await wait(700);
  // clean weather passage views
  await page.evaluate(() => { const a = window.__app, g = a.game, v = g.s.voyage; v.events.forEach((e) => { e.done = true; }); v.weatherPlan = [{ t: 0, w: 'clear' }, { t: 0.35, w: 'partly' }, { t: 1, w: 'clear' }]; v.progress = 0.12; v.extraHours = Math.min(v.extraHours, 4); v.timeMul = 1; g.s.timeMul = 1; a.rig.setMode('pano', true); });
  await wait(6000); await shot('15-voyage-aerial');
  await page.evaluate(() => { const a = window.__app; a.rig.setMode('orbit', true); const o = { th: 0.86, ph: 0.15, r: 205, x: 0, y: 12, z: 0 }; Object.assign(a.rig.orb, o); Object.assign(a.rig.orbT, o); });
  await wait(2200); await shot('16-voyage-orbit');
  // storm passage
  await page.evaluate(() => { const a = window.__app, v = a.game.s.voyage; v.weatherPlan = [{ t: 0, w: 'storm' }, { t: 1, w: 'storm' }]; v.progress = 0.3; a.rig.setMode('cinema', true); a.rig.cine.i = 1; a.rig.cine.t = 0; });
  await wait(6000); await shot('17-voyage-storm');
  await wait(4200); await shot('18-voyage-storm-b');
  await page.evaluate(() => { window.__app.rig.setMode('bridge', true); }); await wait(1800); await shot('19-bridge-view-storm');
  // arrival in Sydney
  await page.evaluate(() => { const a = window.__app, v = a.game.s.voyage; a.rig.setMode('orbit', true); v.progress = 0.997; });
  await page.waitForFunction(() => window.__app.game.s.stage === 'harbor_arrive', null, { timeout: 30000 });
  await wait(2700); await shot('20-arrival-sydney');
  await wait(4800); await shot('21-inbound-channel');
  await page.evaluate(() => { const g = window.__app.game; g.nav.x = 80; g.nav.z = 264; g.nav.heading = 5; g.nav.auto = true; g.nav.wpIndex = 4; });
  await page.waitForFunction(() => ['berthing', 'moored'].includes(window.__app.game.s.stage), null, { timeout: 20000 });
  await wait(2800); await shot('22-berthing-tugs');
  await page.evaluate(() => { const g = window.__app.game; if (g.cutscene) g.cutscene.t = g.cutscene.dur - 0.05; });
  await page.waitForFunction(() => window.__app.game.s.stage === 'moored' && window.__app.game.s.justArrived, null, { timeout: 15000 });
  await wait(1900); await shot('23-berthed-awaiting-discharge');
  await page.click('[data-action="start-unloading"]'); await wait(3900); await shot('24-discharging');
  await page.evaluate(() => { window.__app.game.port.cargo.speed = 8; });
  await page.waitForFunction(() => !!document.getElementById('settle-modal'), null, { timeout: 90000 });
  await wait(900); await shot('25-settlement');
  await page.click('[data-action="settle-continue"]'); await wait(1800); await shot('26-sydney-harbor');
  // panels
  await page.click('[data-action="open-shipyard"]'); await wait(800); await shot('27-panel-shipyard'); await page.click('[data-action="close-panel"]'); await wait(350);
  await page.click('[data-action="open-log"]'); await wait(700); await shot('28-panel-logbook'); await page.click('[data-action="close-panel"]'); await wait(350);
  await page.click('[data-action="open-help"]'); await wait(700); await shot('29-panel-help'); await page.click('[data-action="close-panel"]'); await wait(350);
  await page.click('[data-action="open-settings"]'); await wait(700); await shot('30-panel-settings'); await page.click('[data-action="close-panel"]'); await wait(350);
  // eight port postcards (HUD hidden, panorama camera)
  console.log('▸ port postcards');
  for (const [i, id] of ['shanghai', 'singapore', 'rotterdam', 'losangeles', 'dubai', 'sydney', 'busan', 'hamburg'].entries()) {
    await page.evaluate((pid) => {
      const a = window.__app, g = a.game; document.body.classList.add('photo'); a.photo = true;
      g.loadPort(pid);
      g.spawnShipCargoVisual(134);
      g.s.loadedBoxes = 134; g.s.cargoLoaded = true; g.s.totalBoxes = 160;
      g.s.contract = { boxes: 160, teu: 320, cargoId: 'goods', origin: pid, dest: 'singapore', revenue: 0, distNm: 0, deadlineHours: 999, portFees: 0, xp: 0, shipper: '', risk: 'calm', riskLabel: 'Calm', weatherPlan: [], events: [], fuelBought: 0, id: 'attract' };
      g.nav.x = 0; g.nav.z = 23; g.nav.heading = 90;
      a.rig.setMode('pano', true);
    }, id);
    await wait(5200);
    await shot('ports/' + String(i + 1).padStart(2, '0') + '-' + id);
  }
  console.log('▸ final state', await state());
  console.log(errors.length ? 'ERRORS:\n' + errors.slice(0, 12).join('\n') : '▸ no console errors');
} catch (e) {
  console.error('CAPTURE FAILED:', e.message); console.error(await state().catch(() => ({})));
  await page.screenshot({ path: path.join(OUT, 'capture-failure.jpg'), type: 'jpeg', quality: 80 }).catch(() => { });
  console.error(errors.slice(0, 12).join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  if (serverChild) serverChild.kill();
}