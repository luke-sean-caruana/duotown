// Real headless Chromium E2E trial & screenshot suite for BAITRO II.
// Usage: node scripts/e2e-trial.mjs [--chrome /path/to/chrome] [--out dir]

import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const argVal = (flag, fallback) => {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
};

const chromePath = argVal('--chrome', '');
const outDir = argVal('--out', 'artifacts/e2e-screens');
const port = Number(argVal('--port', '4179'));

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function checkNoViewportOverflow(page, label) {
  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const root = document.getElementById('root');
    const appRoot = document.querySelector('.app-root');
    return {
      innerW: window.innerWidth,
      innerH: window.innerHeight,
      docScrollW: doc.scrollWidth,
      docClientW: doc.clientWidth,
      docScrollH: doc.scrollHeight,
      docClientH: doc.clientHeight,
      rootScrollH: root?.scrollHeight ?? 0,
      rootClientH: root?.clientHeight ?? 0,
      appScrollH: appRoot?.scrollHeight ?? 0,
      appClientH: appRoot?.clientHeight ?? 0,
    };
  });
  const overflowX = metrics.docScrollW > metrics.docClientW + 2;
  const overflowY = metrics.docScrollH > metrics.docClientH + 2;
  return { label, overflowX, overflowY, metrics };
}

await fs.mkdir(outDir, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stderr.on('data', (d) => process.stderr.write(d));

const consoleErrors = [];
const pageErrors = [];

try {
  const baseUrl = `http://127.0.0.1:${port}`;
  await waitForServer(baseUrl);

  const launchOpts = { headless: true };
  if (chromePath) launchOpts.executablePath = chromePath;
  const browser = await chromium.launch(launchOpts);

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 680 } });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.goto(`${baseUrl}/?test=1`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    const checks = [];
    checks.push(await checkNoViewportOverflow(page, 'title_1280x680'));
    await page.screenshot({ path: path.join(outDir, '01-title-1280x680.png') });

    // Select Origin 2 & start run
    const origin2 = page.locator('[data-testid="origin-card-gacha_angler"]');
    if (await origin2.isVisible().catch(() => false)) {
      await origin2.click();
    }
    const startBtn = page.locator('[data-testid="btn-start-run"]');
    await startBtn.click();
    await page.waitForTimeout(350);

    // Advance/skip opening story beat if shown
    const skipBeat = page.getByRole('button', { name: /Skip/i }).first();
    if (await skipBeat.isVisible().catch(() => false)) {
      await page.screenshot({ path: path.join(outDir, '02-chart-with-beat.png') });
      await skipBeat.click();
      await page.waitForTimeout(250);
    }

    checks.push(await checkNoViewportOverflow(page, 'chart_1280x680'));
    await page.screenshot({ path: path.join(outDir, '03-sea-chart.png') });

    // Click Sail Here / enter first reachable node
    const sailBtn = page.getByRole('button', { name: /Sail Here/i }).first();
    await sailBtn.click();
    await page.waitForTimeout(350);

    checks.push(await checkNoViewportOverflow(page, 'fishing_idle_1280x680'));
    await page.screenshot({ path: path.join(outDir, '04-fishing-idle.png') });

    // Open Library modal & inspect Journal tab
    const libraryBtn = page.getByRole('button', { name: /Library/i }).first();
    await libraryBtn.click();
    await page.waitForTimeout(250);
    const journalTab = page.getByRole('button', { name: /Captain's Log|Journal/i }).first();
    if (await journalTab.isVisible().catch(() => false)) {
      await journalTab.click();
      await page.waitForTimeout(200);
    }
    await page.screenshot({ path: path.join(outDir, '05-library-journal.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // Cast line via Cast button or canvas click, then jig, hook, and reel actively!
    const pondCanvas = page.locator('[data-testid="pond-canvas"], canvas').last();
    const box = await pondCanvas.boundingBox();
    if (box) {
      await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.58);
    } else {
      await page.keyboard.press('Space');
    }

    // Wait for bite & mash hook / reel for up to 10s
    let sawReel = false;
    let sawReveal = false;
    for (let i = 0; i < 65; i++) {
      await page.waitForTimeout(140);
      const testState = await page.evaluate(() => window.__BAITRO_TEST__?.getState?.() ?? null);
      const phase = testState?.session?.phase;
      if (phase?.kind === 'fishing') {
        const st = phase.stage;
        if (st.kind === 'waiting') {
          await page.keyboard.press('Space');
        } else if (st.kind === 'bite') {
          await page.keyboard.press('Space');
        } else if (st.kind === 'reeling') {
          if (!sawReel) {
            sawReel = true;
            await page.screenshot({ path: path.join(outDir, '06-reeling-active.png') });
            checks.push(await checkNoViewportOverflow(page, 'reeling_1280x680'));
          }
          const pullKey = st.reel.fishDir === 1 ? 'KeyA' : 'KeyD';
          const otherKey = st.reel.fishDir === 1 ? 'KeyD' : 'KeyA';
          await page.keyboard.up(otherKey);
          await page.keyboard.down(pullKey);
          await page.keyboard.press('Space');
        } else if (st.kind === 'reveal') {
          sawReveal = true;
          await page.keyboard.up('KeyA');
          await page.keyboard.up('KeyD');
          await page.screenshot({ path: path.join(outDir, '07-catch-reveal.png') });
          break;
        }
      }
    }
    await page.keyboard.up('KeyA');
    await page.keyboard.up('KeyD');

    // Collect catch & visit Harbor Outpost / Shop + inspect Tide 9 progressive ReelBar
    if (sawReveal) {
      const collectBtn = page.getByRole('button', { name: /^Collect$/i }).first();
      if (await collectBtn.isVisible().catch(() => false)) {
        await collectBtn.click();
      } else {
        await page.evaluate(() => window.__BAITRO_TEST__?.dispatch({ type: 'catch.collect' }));
      }
      await page.waitForTimeout(250);
    }

    // Check Tide 9 progressive ReelBar + Shop / Tackle Bench via test harness
    const canJump = await page.evaluate(() => Boolean(window.__BAITRO_TEST__));
    if (canJump) {
      await page.evaluate(() => {
        const api = window.__BAITRO_TEST__;
        const s = api.getState();
        if (s.session) {
          s.session.run.tide = 9;
          if (s.session.phase.kind !== 'fishing' || s.session.phase.stage.kind !== 'idle') {
            s.session.phase = { kind: 'fishing', stage: { kind: 'idle' } };
          }
          api.dispatch({
            type: 'fishing.start_cast',
            tier: 1,
            bobberX: 0.5,
            bobberY: 0.5,
            spotBonus: true,
            headSweetSpot: false,
          });
        }
      });
      await page.waitForTimeout(100);
      for (let i = 0; i < 20; i++) {
        const st = await page.evaluate(() => window.__BAITRO_TEST__.getState().session?.phase?.stage?.kind);
        if (st === 'waiting') {
          await page.evaluate(() => window.__BAITRO_TEST__.dispatch({ type: 'fishing.tick_wait', dtMs: 5000 }));
        } else if (st === 'bite') {
          await page.evaluate(() => window.__BAITRO_TEST__.dispatch({ type: 'fishing.hook_bite' }));
          break;
        }
        await page.waitForTimeout(40);
      }
      await page.waitForTimeout(180);
      checks.push(await checkNoViewportOverflow(page, 'tide9_reeling_1280x680'));
      await page.screenshot({ path: path.join(outDir, '08-tide9-reeling.png') });
    }

    // Also test 1440x900 viewport
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(250);
    checks.push(await checkNoViewportOverflow(page, 'wide_1440x900'));

    const report = {
      passed:
        consoleErrors.length === 0 &&
        pageErrors.length === 0 &&
        checks.every((c) => !c.overflowX && !c.overflowY),
      sawReel,
      consoleErrors,
      pageErrors,
      checks,
    };
    console.log(JSON.stringify(report, null, 2));
    if (!report.passed) process.exitCode = 1;
  } finally {
    await browser.close();
  }
} finally {
  server.kill('SIGTERM');
}
