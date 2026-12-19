import { chromium } from 'playwright-core';
import fs from 'node:fs';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const list = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
fs.mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
for (const s of list) {
  const page = await browser.newPage({ viewport: { width: s.w || 1600, height: s.h || 900 }, deviceScaleFactor: s.dpr || 1 });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !m.text().includes('X3595') && !m.text().includes('deprecated'))) logs.push(m.type().toUpperCase() + ': ' + m.text().slice(0, 300)); });
  page.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
  try {
    await page.goto(s.url, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => window.__app && window.__app.ready === true, null, { timeout: s.readyTimeout || 60000 });
    await page.waitForTimeout(s.wait ?? 2500);
    if (s.eval) { const r = await page.evaluate(s.eval); if (r !== undefined) console.log('EVAL', s.name, JSON.stringify(r).slice(0, 400)); if (s.afterEval) await page.waitForTimeout(s.afterEval); }
    const info = await page.evaluate(() => ({ fps: document.getElementById('fps')?.textContent, fx: window.__app.passes?.fx, stage: window.__app.game?.s?.stage, cam: window.__app.rig?.mode }));
    if (s.shot !== false) await page.screenshot({ path: 'screenshots/' + s.name + '.jpg', type: 'jpeg', quality: 86 });
    console.log(s.name, '→', JSON.stringify(info), logs.length ? ' LOGS: ' + logs.slice(0, 4).join(' || ') : '');
  } catch (e) { console.log(s.name, 'FAILED', e.message, logs.slice(0, 5).join(' || ')); }
  await page.close();
}
await browser.close();