import { chromium } from 'playwright-core';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 } });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('ERR: ' + m.text().slice(0, 240)); });
page.on('pageerror', (e) => logs.push('PAGEERROR: ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')));
const nav = () => page.evaluate(() => { const g = window.__app.game; return { stage: g.s.stage, auto: g.nav.auto, rud: +g.nav.rudder.toFixed(2), hdg: +g.nav.heading.toFixed(1), spd: +g.nav.speed.toFixed(1), thr: g.nav.throttleIdx, bow: g.nav.bow, x: Math.round(g.nav.x), z: Math.round(g.nav.z), cash: g.s.cash, fuel: +g.s.fuel.toFixed(1), eng: g.s.upgrades.engine, hull: g.s.hull, upg: g.s.upgrades, panel: window.__app.ui.panel, toast: [...document.querySelectorAll('.toast')].map(e => e.textContent) }; });
try {
  await page.goto('http://127.0.0.1:4174/?q=1&fresh=1', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__app && window.__app.ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  console.log('title shown', await page.evaluate(() => !document.getElementById('title-screen').classList.contains('hidden')));
  await page.click('#btn-start');
  await page.waitForTimeout(1500);
  // shipyard test
  await page.click('[data-action="open-shipyard"]');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'screenshots/e2e/ui-shipyard.png' });
  const b4 = await nav();
  await page.click('[data-action="upgrade"][data-id="engine"]');
  await page.waitForTimeout(400);
  await page.click('[data-action="refuel-full"]');
  await page.waitForTimeout(400);
  console.log('shipyard before/after', b4.cash, b4.fuel, b4.eng, '→', await nav());
  await page.click('[data-action="close-panel"]');
  // accept & load fast
  await page.evaluate(() => { const g = window.__app.game; g.acceptOffer(g.s.offers[0].id); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { const g = window.__app.game; const s = g.port.cargo.startCargo.bind(g.port.cargo); window.__origStart = s; });
  await page.click('[data-action="start-loading"]');
  await page.evaluate(() => { window.__app.game.port.cargo.speed = 18; });
  await page.waitForFunction(() => window.__app.game.s.cargoLoaded && window.__app.game.s.stage === 'moored', null, { timeout: 60000 });
  await page.click('[data-action="depart"]');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const g = window.__app.game; if (g.cutscene) g.cutscene.t = g.cutscene.dur - 0.05; });
  await page.waitForFunction(() => window.__app.game.s.stage === 'harbor_sail', null, { timeout: 15000 });
  await page.waitForTimeout(800);
  console.log('auto sail', await nav());
  // manual override
  await page.keyboard.down('a'); await page.waitForTimeout(1500); await page.keyboard.up('a');
  console.log('after A', await nav());
  await page.keyboard.press('d'); await page.waitForTimeout(300); // quick tap
  await page.keyboard.down('d'); await page.waitForTimeout(1500); await page.keyboard.up('d');
  console.log('after D', await nav());
  await page.keyboard.press('w'); await page.keyboard.press('w');
  await page.waitForTimeout(500);
  console.log('after W W', await nav());
  await page.keyboard.down('e'); await page.waitForTimeout(800); console.log('E hold', await nav()); await page.keyboard.up('e');
  await page.keyboard.press('p'); await page.waitForTimeout(600);
  console.log('after P (autopilot)', await nav());
  await page.screenshot({ path: 'screenshots/e2e/ui-manual.png' });
  // voyage speed & time buttons
  await page.evaluate(() => { const g = window.__app.game; g.nav.x = 0; g.nav.z = 848; g.nav.auto = true; g.nav.wpIndex = 4; g.nav.heading = 180; g.s.hull = 70; });
  await page.waitForFunction(() => window.__app.game.s.stage === 'voyage', null, { timeout: 15000 });
  await page.waitForTimeout(800);
  await page.click('[data-action="speed-level"][data-level="2"]');
  await page.click('[data-action="time-mul"][data-mul="4"]');
  await page.waitForTimeout(1500);
  console.log('voyage clicked', await page.evaluate(() => { const g = window.__app.game, v = g.s.voyage; return { speedLevel: v.speedLevel, timeMul: v.timeMul, sp: +v.speedKn.toFixed(1) }; }));
  // save & reload
  await page.evaluate(() => { window.__app.game.s.offers = window.__app.game.s.offers; window.__app.game.save(); });
  const before = await page.evaluate(() => localStorage.getItem('pelagic-save-v2') ? JSON.parse(localStorage.getItem('pelagic-save-v2')).s : null);
  console.log('saved', before ? { stage: before.stage, cash: before.cash, eng: before.upgrades.engine, hull: before.hull } : null);
  await page.goto('http://127.0.0.1:4174/?q=1', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__app && window.__app.ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  console.log('continue btn disabled?', await page.evaluate(() => document.getElementById('btn-continue').disabled), await page.evaluate(() => document.getElementById('continue-sub').textContent));
  await page.click('#btn-continue');
  await page.waitForTimeout(2500);
  console.log('after continue', await nav());
  await page.screenshot({ path: 'screenshots/e2e/ui-continued.png' });
  console.log('LOGS', logs.length ? logs.slice(0, 8).join('\n') : 'none');
} catch (e) { console.log('TEST FAILED', e.message); console.log(await nav().catch(() => ({}))); console.log('LOGS', logs.slice(0, 8).join('\n')); }
await browser.close();