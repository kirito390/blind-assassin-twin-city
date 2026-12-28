/**
 * verify-pages.mjs — Tests the EXACT dist/ artifact that is published to GitHub Pages, served under
 * the real project subpath `/blind-assassin-twin-city/` with GitHub Pages-style 404.html fallback.
 * Runs locally (headed/hardware or headless) and inside GitHub Actions before any gh-pages publish.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
const DIST = join(ROOT, 'dist');
const SUBPATH = '/blind-assassin-twin-city';
if (!existsSync(join(DIST, 'index.html')) || !existsSync(join(DIST, '404.html'))) {
  console.error('VERIFY PAGES FAIL: run npm run build && node scripts/prepare-pages-dist.mjs first');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.wasm': 'application/wasm', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary',
};

const server = createServer(async (req, res) => {
  try {
    const rawUrl = (req.url || '/').split('?')[0];
    if (!rawUrl.startsWith(SUBPATH)) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('outside subpath');
      return;
    }
    let rel;
    try { rel = decodeURIComponent(rawUrl.slice(SUBPATH.length) || '/'); } catch { rel = '/'; }
    const candidate = resolve(DIST, '.' + rel);
    let filePath = null;
    if (candidate === DIST || candidate.startsWith(DIST + sep)) {
      let st = await stat(candidate).catch(() => null);
      const target = st && st.isDirectory() ? join(candidate, 'index.html') : candidate;
      if (target !== candidate) st = await stat(target).catch(() => null);
      if (st && st.isFile()) filePath = target;
    }
    if (filePath) {
      const data = await readFile(filePath);
      res.writeHead(200, { 'content-type': MIME[extname(filePath).toLowerCase()] || 'application/octet-stream' });
      res.end(data);
      return;
    }
    // GitHub Pages behavior: serve 404.html with HTTP 404 status.
    const fallback = await readFile(join(DIST, '404.html'));
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }).end(fallback);
  } catch (e) {
    res.writeHead(500).end(String(e));
  }
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const ORIGIN = `http://127.0.0.1:${port}`;
const BASE = `${ORIGIN}${SUBPATH}/`;

const CANDIDATES = [
  process.env.CHROMIUM_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean).filter((p) => existsSync(p));

const useHardware = process.env.USE_HARDWARE_GPU === '1';
const baseArgs = ['--no-sandbox', '--disable-gpu-sandbox', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const glArgs = useHardware ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

let browser = null;
for (const exe of [null, ...CANDIDATES]) {
  try {
    browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), headless: !useHardware, args: [...baseArgs, ...glArgs] });
    console.log('Browser launched:', exe || 'playwright-bundled');
    break;
  } catch {}
}
if (!browser) {
  server.close();
  console.error('VERIFY PAGES FAIL: no usable Chrome/Chromium found');
  process.exit(1);
}

let failures = 0;
const pass = (name, detail = '') => console.log(`  PASS  ${name}${detail ? ' — ' + detail : ''}`);
const fail = (name, detail = '') => { failures++; console.error(`  FAIL  ${name}${detail ? ' — ' + detail : ''}`); };
const assert = (cond, name, detail = '') => { if (cond) pass(name, detail); else fail(name, detail); };

async function waitReadyAndPause(page) {
  await page.waitForFunction(() => window.__GAME_READY__ === true && !!window.__BA_TEST__, null, { timeout: 90000 });
  await page.evaluate(() => window.__BA_GAME__?.pauseLoop?.());
}

async function step(page, frames = 4) {
  await page.evaluate((n) => window.__BA_TEST__?.stepFrames?.(n), frames);
}

function rectsOverlap(a, b, tol = 2) {
  if (!a || !b || a.w === 0 || b.w === 0) return 0;
  const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return w > tol && h > tol ? Math.round(w * h) : 0;
}

try {
  // ── Desktop / routing / backstab / keyboard checks ───────────────────────
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const consoleErrors = [];
    const asset404 = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`${m.location()?.url || ''} :: ${m.text()}`.slice(0, 240)); });
    page.on('pageerror', (e) => consoleErrors.push(String(e).slice(0, 200)));
    page.on('response', (r) => {
      const u = r.url();
      if (r.status() === 404 && !u.endsWith('/deep/link/test')) asset404.push(u);
    });

    // 1. Deep multi-segment subpath fallback renders (not white screen, no asset 404)
    const r404 = await page.goto(`${BASE}deep/link/test`, { waitUntil: 'domcontentloaded' });
    await waitReadyAndPause(page);
    const deepOk = await page.evaluate(() => {
      const t = document.querySelector('#ba-title');
      return !!t && !t.classList.contains('hidden') && document.querySelectorAll('#ui-overlay button').length >= 4;
    });
    assert(r404?.status() === 404 && deepOk && asset404.length === 0, 'Deep path /deep/link/test 404 fallback renders app without asset 404', `status=${r404?.status()} asset404=${asset404.length}`);
    // Intentional HTTP-404 main document navigation logs a network status console entry; subsequent checks demand zero console errors.
    consoleErrors.length = 0;

    // 2. Base URL under subpath loads cleanly with HTTP 200
    const rBase = await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    assert(rBase?.status() === 200, 'Subpath root URL returns HTTP 200 index.html', `status=${rBase?.status()}`);
    await waitReadyAndPause(page);
    const metaInfo = await page.evaluate(() => ({
      desc: document.querySelector('meta[name="description"]')?.content || '',
      vp: document.querySelector('meta[name="viewport"]')?.content || '',
    }));
    assert(metaInfo.desc.length > 20 && !metaInfo.vp.includes('user-scalable=no'), 'Meta description present and pinch-zoom not disabled');

    // 3. Unknown hash route must not render blank screen
    await page.goto(`${BASE}#/unexpected-route`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 90000 }).catch(() => {});
    await page.waitForTimeout(500);
    const hashOk = await page.evaluate(() => (document.getElementById('root')?.childElementCount || 0) > 0 && !!document.querySelector('#ba-title:not(.hidden)'));
    assert(hashOk, 'Unknown hash route /#/unexpected-route still renders app');

    // 4. Refresh persists and still works
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await waitReadyAndPause(page);

    // 5. Real Space key start must NOT jump character into air from buffered input
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.__gameProbe()?.phase === 'playing', null, { timeout: 10000 });
    const startMode = await page.evaluate(() => {
      window.__BA_GAME__?.pauseLoop?.();
      window.__BA_TEST__.stepFrames(2);
      const p = window.__gameProbe();
      return { mode: p.mode, phase: p.phase };
    });
    assert(startMode.phase === 'playing' && startMode.mode === 'ground', 'Space start does not leak into a frame-1 jump', JSON.stringify(startMode));

    // 6. Backstab direction atomic + real KeyE test on an isolated guard
    const stabSetup = await page.evaluate(() => {
      const g = window.__BA_GAME__, t = window.__BA_TEST__;
      t.closeAllModals();
      if (g.fsm.state !== 'playing') { g.fsm.transition('playing'); }
      // Pick any guard in world 0 and isolate it in open flat terrain away from spots/NPCs
      const e = g.entities.find((x) => x.world === 0 && x.kind === 'guard');
      const px = -120, pz = -80;
      const gy = g.getWorldBuild(0).physics.terrainY(px, pz);
      e.x = px; e.z = pz; e.y = gy; e.yaw = 0; // forward = +Z
      e.state = 'patrol'; e.hp = e.maxHp; e.suspicion = 0; e.alertT = 0; e.windup = 0; e.staggerT = 0; e.patrol = [];
      g.motor.resetTo(e.x, gy, e.z - 2.0, 0); // player 2m strictly BEHIND (z smaller)
      const candBehind = g.findAssassinateCandidate();
      const behindOk = !!candBehind && candBehind.target === e;
      g.motor.resetTo(e.x, gy, e.z + 2.0, Math.PI); // player 2m strictly IN FRONT (z larger)
      const candFront = g.findAssassinateCandidate();
      const frontRejected = !candFront || candFront.target !== e;
      // Place player back behind target and use real key path
      g.motor.resetTo(e.x, gy, e.z - 2.0, 0);
      const killsBefore = g.save.kills;
      return { id: e.id, idx: e.idx, behindOk, frontRejected, killsBefore };
    });
    assert(stabSetup.behindOk, 'Backstab candidate detected when standing BEHIND guard');
    assert(stabSetup.frontRejected, 'Backstab candidate NOT offered when standing IN FRONT of guard');
    await page.keyboard.press('KeyE');
    await page.evaluate(() => window.__BA_TEST__.stepFrames(4));
    const stabAfter = await page.evaluate(({ idx, killsBefore }) => {
      const g = window.__BA_GAME__;
      const e = g.entities.find((x) => x.idx === idx);
      return { killed: e.state === 'dead' || e.hp <= 0, killsDelta: g.save.kills - killsBefore };
    }, stabSetup);
    assert(stabAfter.killed && stabAfter.killsDelta === 1, 'Real KeyE from behind kills exact target (+1 kill)', JSON.stringify(stabAfter));
    await page.evaluate(() => window.__BA_TEST__.closeAllModals());

    assert(consoleErrors.length === 0, 'Zero console/page errors during desktop checks', `${consoleErrors.slice(0, 3).join(' | ')} asset404=[${asset404.slice(0, 5).join(',')}]`);
    await ctx.close();
  }

  // ── Touch portrait & landscape checks ───────────────────────────────────
  for (const [w, h] of [[390, 844], [360, 800], [844, 390], [915, 412]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 150)));
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await waitReadyAndPause(page);
    const btnBox = await page.locator('[data-act="new-game"]').boundingBox();
    await page.touchscreen.tap(btnBox.x + btnBox.width / 2, btnBox.y + btnBox.height / 2);
    await page.waitForFunction(() => window.__gameProbe()?.phase === 'playing', null, { timeout: 10000 });
    await page.evaluate(() => window.__BA_GAME__?.pauseLoop?.());
    await step(page, 4);
    // Clear transient toasts so overlap assertions check persistent HUD only
    await page.evaluate(() => { const t = document.getElementById('ba-toasts'); if (t) t.innerHTML = ''; });

    const touchState = await page.evaluate(() => {
      const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
      const selMap = {
        joy: '#ba-joy-zone',
        btns: '.touch-btns',
        bottomLeft: '.hud-bottom-left',
        quest: '.hud-bottom-right',
        topLeft: '.hud-top-left',
        wealth: '.wealth-panel',
        quickBtns: '.quick-btns',
      };
      const rects = {};
      for (const [k, sel] of Object.entries(selMap)) {
        const el = document.querySelector(sel);
        if (vis(el)) { const r = el.getBoundingClientRect(); rects[k] = { x: r.x, y: r.y, w: r.width, h: r.height }; }
      }
      const tBtns = [...document.querySelectorAll('#ba-touch-controls button[data-tk]')].filter(vis).map((b) => {
        const r = b.getBoundingClientRect();
        return { tk: b.dataset.tk, w: Math.round(r.width), h: Math.round(r.height), label: b.textContent };
      });
      return { rects, tBtns, docScrollW: document.documentElement.scrollWidth, vw: innerWidth };
    });
    const overlaps = [];
    const entries = Object.entries(touchState.rects);
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const area = rectsOverlap(entries[i][1], entries[j][1]);
        if (area > 0) overlaps.push(`${entries[i][0]}x${entries[j][0]}(${area}px²)`);
      }
    }
    assert(overlaps.length === 0, `[${w}x${h}] Persistent touch HUD blocks have zero pairwise overlap`, overlaps.join(', ') || `9 buttons=${touchState.tBtns.length}`);
    assert(touchState.tBtns.length === 9 && touchState.tBtns.every((b) => b.w >= 40 && b.h >= 36), `[${w}x${h}] All 9 touch buttons visible & adequately sized`, touchState.tBtns.map((b) => `${b.label}:${b.w}x${b.h}`).join(' '));
    assert(!touchState.docScrollW || touchState.docScrollW <= touchState.vw + 1, `[${w}x${h}] No horizontal page overflow`, `scrollW=${touchState.docScrollW}`);

    if (w === 390) {
      // Real touch heal button: set hp low (medkits >= 1 on fresh start = 2), tap 治疗
      await page.evaluate(() => { const g = window.__BA_GAME__; g.hurtCd = 0; g.save.health = 60; });
      const kb = await page.locator('[data-tk="KeyG"]').boundingBox();
      await page.touchscreen.tap(kb.x + kb.width / 2, kb.y + kb.height / 2);
      await step(page, 12);
      const hpAfterHeal = await page.evaluate(() => window.__gameProbe().hp);
      assert(hpAfterHeal > 60, 'Touch [治疗] button heals HP via real tap', `60 -> ${hpAfterHeal}`);

      const w0 = await page.evaluate(() => window.__gameProbe().world);
      const qb = await page.locator('[data-tk="KeyQ"]').boundingBox();
      await page.touchscreen.tap(qb.x + qb.width / 2, qb.y + qb.height / 2);
      await step(page, 20);
      const w1 = await page.evaluate(() => window.__gameProbe().world);
      assert(w1 !== w0, 'Touch [换相] button switches world', `${w0} -> ${w1}`);
    }
    assert(errors.length === 0, `[${w}x${h}] Zero uncaught page errors`, errors.join(' | '));
    await ctx.close();
  }
} catch (e) {
  fail('Unhandled exception in verify-pages', String(e?.stack || e).slice(0, 600));
} finally {
  await browser.close();
  server.close();
}

if (failures > 0) {
  console.error(`\nVERIFY PAGES FAILED: ${failures} assertion(s) failed`);
  process.exit(1);
}
console.log('\nVERIFY PAGES PASSED: all subpath, routing, backstab, keyboard & touch assertions passed');
process.exit(0);
