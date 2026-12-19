import { chromium } from 'playwright-core';
import fs from 'node:fs';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
fs.mkdirSync('screenshots/ports', { recursive: true });
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') logs.push('ERR: ' + m.text().slice(0, 240)); });
await page.goto('http://127.0.0.1:4174/?nosave=1&autostart=1&q=2&cam=pano', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app && window.__app.ready === true, null, { timeout: 60000 });
await page.waitForTimeout(1500);
// hide HUD to see full composition in half the shots
const ports = ['shanghai', 'singapore', 'rotterdam', 'losangeles', 'dubai', 'sydney', 'busan', 'hamburg'];
for (const id of ports) {
  const t0 = Date.now();
  await page.evaluate((pid) => { const a = window.__app, g = a.game; g.loadPort(pid); g.spawnShipCargoVisual(118); g.s.loadedBoxes = 118; g.s.cargoLoaded = true; g.s.contract = { boxes: 160, teu: 320, cargoId: 'goods', origin: pid, dest: 'singapore', revenue: 0, distNm: 0, deadlineHours: 999, portFees: 0, xp: 0, shipper: '', risk: 'calm', riskLabel: 'Calm', weatherPlan: [], events: [], fuelBought: 0, id: 'attract' }; g.nav.x = 0; g.nav.z = 23; g.nav.heading = 90; a.rig.setMode('pano', true); a.ui.refresh(); }, id);
  await page.waitForTimeout(4800);
  await page.screenshot({ path: 'screenshots/ports/' + id + '-pano.jpg', type: 'jpeg', quality: 86 });
  await page.evaluate(() => window.__app.rig.setMode('orbit', true));
  await page.waitForTimeout(1800);
  await page.screenshot({ path: 'screenshots/ports/' + id + '-orbit.jpg', type: 'jpeg', quality: 86 });
  await page.evaluate(() => { window.__app.rig.setMode('pano', true); window.__app.rig.setMode('cinema', true); window.__app.rig.cine.i = 2; window.__app.rig.cine.t = 0; });
  await page.waitForTimeout(3200);
  await page.screenshot({ path: 'screenshots/ports/' + id + '-cine.jpg', type: 'jpeg', quality: 86 });
  await page.evaluate(() => window.__app.rig.setMode('pano', true));
  console.log(id, 'done in', Date.now() - t0, 'ms');
}
console.log('LOGS', logs.length ? logs.slice(0, 8).join('\n') : 'none');
await browser.close();