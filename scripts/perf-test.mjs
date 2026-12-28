/**
 * perf-test.mjs — Hardware-GPU frame-rate benchmark for 《盲刺客：双生之城》.
 * Serves dist/ over an ephemeral local HTTP port and launches real system Chrome on the machine's
 * GPU (ANGLE default, vsync/frame-rate limit disabled to measure true render throughput).
 * Uses ONE warm WebGL context (like a real player session / window resize) and pre-warms all scenes
 * so shader compilation & texture uploads do not pollute steady-state frame timing. For each scene
 * and resolution, runs 60 warmup frames with gentle camera pan, then measures 120 consecutive real
 * requestAnimationFrame frames while the live game loop runs. Asserts hardware GPU and median FPS >= 60.
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIST = existsSync(join(ROOT, "dist/public/index.html")) ? join(ROOT, "dist/public") : join(ROOT, "dist");
if (!existsSync(join(DIST, "index.html"))) {
  console.error("PERF TEST FAIL: dist/index.html missing — run npm run build first");
  process.exit(1);
}

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2", ".wasm": "application/wasm", ".ico": "image/x-icon",
};
const server = createServer(async (req, res) => {
  try {
    const raw = req.url === "/" ? "/index.html" : req.url.split("?")[0];
    let path; try { path = decodeURIComponent(raw); } catch { path = raw; }
    const file = resolve(DIST, "." + path);
    if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
    const data = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

const CHROME = process.env.CHROMIUM_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({
  executablePath: existsSync(CHROME) ? CHROME : undefined,
  headless: true,
  args: [
    "--no-sandbox", "--disable-gpu-sandbox", "--use-gl=angle", "--use-angle=default",
    "--enable-gpu-rasterization", "--ignore-gpu-blocklist",
    "--disable-gpu-vsync", "--disable-frame-rate-limit",
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
  ],
});

const SCENES = [
  { id: "earth_stclair", label: "现实相 · 圣克莱尔港城主街（出生街区望市政厅）", world: 0, px: 0, pz: 156, tx: -27, tz: 81, pitch: 0.1 },
  { id: "earth_factory", label: "现实相 · 切斯纽扣厂与燃烧纺织厂工业区", world: 0, px: -156, pz: 152, tx: -190, tz: 124, pitch: 0.12 },
  { id: "earth_avilion", label: "现实相 · 阿维隆庄园草坪与宅邸", world: 0, px: -148, pz: -140, tx: -172, tz: -176, pitch: 0.1 },
  { id: "earth_griffen", label: "现实相 · 格里芬总部与工厂群", world: 0, px: 150, pz: -86, tx: 124, tz: -112, pitch: 0.12 },
  { id: "zyc_bazaar", label: "织书相 · 萨基尔-诺恩大巴扎人群与织品摊", world: 1, px: 96, pz: 58, tx: 118, tz: 34, pitch: 0.08 },
  { id: "zyc_ziggurat", label: "织书相 · 大神塔与献祭庭院仰拍", world: 1, px: 38, pz: -32, tx: 0, tz: -100, pitch: -0.18 },
  { id: "zyc_summit", label: "织书相 · 大神塔之巅俯瞰全城与双月（高空全景）", world: 1, px: 0, pz: -104, tx: 0, tz: 60, pitch: 0.22, summit: true },
];

const results = [];
let failed = false;
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__GAME_READY__ === true && window.__BA_TEST__, null, { timeout: 60000 });
  await page.bringToFront();

  // Start a fresh game once, enable peaceful assist & medium quality, pre-warm every scene once
  await page.evaluate(async (scenes) => {
    const g = window.__BA_GAME__, t = window.__BA_TEST__;
    t.newGame();
    g.settings.quality = "medium";
    g.settings.peaceful = true;
    g.applyQualitySettings();
    g.hud.closeAllModals();
    const nextFrame = () => new Promise((res) => requestAnimationFrame(res));
    for (const sc of scenes) {
      const wb = g.getWorldBuild(sc.world), mask = 1 << sc.world;
      const py = sc.summit
        ? wb.physics.groundHeightAt(sc.px, sc.pz, 220, 220, mask)
        : wb.physics.groundHeightAt(sc.px, sc.pz, wb.physics.terrainY(sc.px, sc.pz) + 12, 24, mask);
      const yaw = Math.atan2(sc.tx - sc.px, -(sc.tz - sc.pz));
      t.teleport(sc.px, py + 0.3, sc.pz, sc.world, yaw);
      t.setCam(yaw, sc.pitch);
      g.snapCam = true;
      for (let i = 0; i < 15; i++) await nextFrame();
    }
  }, SCENES);

  for (const vp of [{ width: 1280, height: 720 }, { width: 1600, height: 900 }]) {
    await page.setViewportSize(vp);
    await page.evaluate(() => {
      window.dispatchEvent(new Event("resize"));
      const g = window.__BA_GAME__;
      g.settings.quality = "medium";
      g.applyQualitySettings();
    });
    await page.waitForTimeout(500);

    for (const s of SCENES) {
      const r = await page.evaluate(async (sc) => {
        const g = window.__BA_GAME__, t = window.__BA_TEST__;
        const wb = g.getWorldBuild(sc.world);
        const mask = 1 << sc.world;
        const py = sc.summit
          ? wb.physics.groundHeightAt(sc.px, sc.pz, 220, 220, mask)
          : wb.physics.groundHeightAt(sc.px, sc.pz, wb.physics.terrainY(sc.px, sc.pz) + 12, 24, mask);
        const yaw = Math.atan2(sc.tx - sc.px, -(sc.tz - sc.pz));
        t.teleport(sc.px, py + 0.3, sc.pz, sc.world, yaw);
        t.setCam(yaw, sc.pitch);
        g.snapCam = true;
        g.save.health = g.save.maxHealth;
        g.hud.closeAllModals();

        const nextFrame = () => new Promise((res) => requestAnimationFrame(res));
        // Warmup: 60 real frames with gentle camera pan
        for (let i = 0; i < 60; i++) {
          g.motor.camYaw = yaw + Math.sin(i * 0.05) * 0.28;
          await nextFrame();
        }
        // Measure 120 consecutive real frames -> 119 frame deltas (keep gentle pan going)
        const stamps = [];
        let midCalls = 0, midTris = 0;
        for (let i = 0; i < 120; i++) {
          await nextFrame();
          g.motor.camYaw = yaw + Math.sin((i + 60) * 0.05) * 0.28;
          stamps.push(performance.now());
          if (i === 60) {
            const p = window.__gameProbe();
            midCalls = p.drawCalls; midTris = p.triangles;
          }
        }
        const deltas = [];
        for (let i = 1; i < stamps.length; i++) deltas.push(stamps[i] - stamps[i - 1]);
        deltas.sort((a, b) => a - b);
        const pct = (p) => deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * p))];
        const medMs = pct(0.5);
        const totalMs = stamps[stamps.length - 1] - stamps[0];
        const probe = window.__gameProbe();
        return {
          medianFps: +(1000 / medMs).toFixed(1),
          avgFps: +(1000 * (deltas.length / totalMs)).toFixed(1),
          p95LowFps: +(1000 / pct(0.95)).toFixed(1),
          drawCalls: midCalls || probe.drawCalls,
          triangles: midTris || probe.triangles,
          actualPos: { x: +probe.x.toFixed(1), y: +probe.y.toFixed(1), z: +probe.z.toFixed(1), world: probe.world },
          rendererName: probe.rendererName,
          softwareGL: probe.softwareGL,
          quality: g.settings.quality,
          composerActive: !!g.composer,
        };
      }, s);

      results.push({ resolution: `${vp.width}x${vp.height}`, scene: s.label, id: s.id, ...r });
      const ok = !r.softwareGL && r.medianFps >= 60 && r.composerActive === false;
      if (!ok || errors.length) failed = true;
      console.log(`${ok ? "PASS" : "FAIL"} ${vp.width}x${vp.height} | ${s.label} | median ${r.medianFps} FPS, avg ${r.avgFps} FPS, 5% low ${r.p95LowFps} FPS | draws ${r.drawCalls}, tris ${r.triangles} | pos ${JSON.stringify(r.actualPos)}${errors.length ? " | ERRORS: " + errors.join("; ") : ""}`);
      errors.length = 0;
      if (r.softwareGL) { console.error("Renderer is software GL:", r.rendererName); failed = true; break; }
    }
    if (failed) break;
  }
  const gpuName = results[0]?.rendererName || "unknown";
  console.log("GPU_RENDERER:", gpuName);
  console.log("PERF_SUMMARY_JSON:" + JSON.stringify({ gpu: gpuName, quality: "medium (MSAA direct)", results: results.map(({ actualPos, rendererName, softwareGL, quality, composerActive, ...rest }) => rest) }, null, 2));
  await context.close();
} catch (e) {
  console.error("PERF TEST EXCEPTION:", e);
  failed = true;
} finally {
  await browser.close();
  server.close();
}
if (failed) process.exit(1);
console.log("PERF TEST OK — all scenes >= 60 median FPS on hardware GPU");
