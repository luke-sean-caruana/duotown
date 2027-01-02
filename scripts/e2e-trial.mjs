// Real headless Chromium E2E trial & screenshot suite for BAITRO II.
// Usage: node scripts/e2e-trial.mjs [--chrome /path/to/chrome] [--out dir]

import { preview } from 'vite';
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
  const overflowX = metrics.docScrollW > metrics.docClientW;
  const overflowY = metrics.docScrollH > metrics.docClientH;
  return { label, overflowX, overflowY, metrics };
}

const server = await preview({ preview: { host: '127.0.0.1', port, strictPort: true }, logLevel: 'silent' });
const baseUrl = `http://127.0.0.1:${port}`;

async function trial(browser, viewport, outDir) {
  await fs.mkdir(outDir, { recursive: true });
  const size = `${viewport.width}x${viewport.height}`;
  const consoleErrors = [];
  const pageErrors = [];
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.goto(`${baseUrl}/?test=1`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  const checks = [];
  async function capture(label, filename) {
    checks.push(await checkNoViewportOverflow(page, `${label}_${size}`));
    await page.screenshot({ path: path.join(outDir, filename) });
  }
  await capture('title', `01-title-${size}.png`);

  await page.getByTestId('btn-new-voyage').click();
  // Select Origin 2 & start run
  const origin2 = page.locator('[data-testid="origin-card-gacha_angler"]');
  if (await origin2.isVisible().catch(() => false)) {
    await origin2.click();
  }
  const startBtn = page.locator('[data-testid="btn-start-run"]');
  await startBtn.click();
  await page.waitForTimeout(350);

  // Advance/skip opening story beat if shown
  const skipBeat = page.getByRole('button', { name: /^Skip story/i });
  if (await skipBeat.isVisible().catch(() => false)) {
    await capture('opening_beat', '02-opening-story.png');
    await skipBeat.click();
    // The chart starts rolled up and opens over about three seconds.
    await page.waitForTimeout(3200);
  }

  await capture('chart', '03-sea-chart.png');

  const nodes = await page.evaluate(() => window.__BAITRO_TEST__.getState().session.run.chart.nodes);
  const nodeAt = (col, row) =>
    page.getByTestId(`chart-node-${nodes.find((n) => n.col === col && n.row === row).id}`);
  const selected = async (node) => (await node.getAttribute('aria-pressed')) === 'true';
  const enter = page.getByTestId('btn-enter-node');
  const start = nodeAt(0, 0);
  const locked = nodeAt(1, 0);
  await locked.click();
  await capture('chart_inspection', '03b-chart-inspection.png');
  const inspectedNode = (await selected(locked)) && (await enter.isDisabled());

  await start.click();
  const arrows = [];
  for (const [key, col, row] of [
    ['ArrowDown', 0, 1],
    ['ArrowRight', 1, 1],
    ['ArrowUp', 1, 0],
    ['ArrowLeft', 0, 0],
  ]) {
    await page.keyboard.press(key);
    arrows.push((await selected(nodeAt(col, row))) && (await enter.isEnabled()) === (col === 0));
  }
  const navigatedChart = arrows.every(Boolean);
  // Keep testing the fishing and shop flows even if chart navigation regresses.
  await start.click();
  await enter.click();
  await page.waitForTimeout(350);

  await capture('fishing_idle', '04-fishing-idle.png');

  // Open Library modal & inspect Journal tab
  const libraryBtn = page.getByRole('button', { name: /Library/i }).first();
  await libraryBtn.click();
  await page.waitForTimeout(250);
  const journalTab = page.getByRole('button', { name: /Captain's Log|Journal/i }).first();
  if (await journalTab.isVisible().catch(() => false)) {
    await journalTab.click();
    await page.waitForTimeout(200);
  }
  await capture('library_journal', '05-library-journal.png');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // Hold to pull back and let go, as a player would.
  const pond = await page.locator('.v2-pond-canvas').boundingBox();
  const [castX, castY] = [pond.x + pond.width * 0.5, pond.y + pond.height * 0.4];
  await page.mouse.move(castX, castY);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await capture('pulling_back', '04b-pulling-back.png');
  await page.mouse.up();
  await page.waitForTimeout(450);
  await capture('bait_in_flight', '04c-bait-in-flight.png');
  const stageKind = () => page.evaluate(() => window.__BAITRO_TEST__.getState().session.phase.stage?.kind);
  let threw = false;
  for (let i = 0; i < 30 && !threw; i++) {
    threw = (await stageKind()) === 'waiting';
    if (!threw) await page.waitForTimeout(50);
  }
  await page.waitForTimeout(1200);
  await capture('tempting', '05b-tempting.png');
  let sawReel = false;
  let sawReveal = false;
  let reachedTide9 = false;
  let reachedDrydock = false;
  let reachedShop = false;
  let reachedTackleBench = false;
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    await page.waitForTimeout(100);
    const st = await page.evaluate(() => {
      const stage = window.__BAITRO_TEST__.getState().session.phase.stage;
      return { kind: stage?.kind, fishDir: stage?.reel?.fishDir };
    });
    if (st.kind === 'waiting') continue;
    if (st.kind === 'idle') {
      await page.getByTestId('btn-cast-line').click();
      await page.waitForTimeout(1500);
    } else if (st.kind === 'bite') {
      await capture('bite', '05c-bite.png');
      await page.keyboard.press('Space');
    } else if (st.kind === 'reeling') {
      if (!sawReel) {
        await page.getByTestId('v2-reel-bar').waitFor();
        await capture('reeling', '06-reeling-active.png');
        sawReel = true;
      }
      await page.keyboard.up(st.fishDir === 1 ? 'KeyD' : 'KeyA');
      await page.keyboard.down(st.fishDir === 1 ? 'KeyA' : 'KeyD');
      await page.keyboard.press('Space');
    } else if (st.kind === 'reveal') {
      await capture('landed', '06b-landed.png');
      await page.getByTestId('v2-catch-reveal').waitFor();
      await capture('reveal', '07-catch-reveal.png');
      sawReveal = true;
      break;
    } else break;
  }
  await page.keyboard.up('KeyA');
  await page.keyboard.up('KeyD');

  if (sawReveal) {
    await page.getByTestId('btn-collect-catch').click();
    // Stage the late-game fixture, then let the engine create the actual reel.
    const hooked = await page.evaluate(() => {
      const api = window.__BAITRO_TEST__;
      const s = api.getState().session;
      s.run.tide = 9;
      s.run.chart.tide = 9;
      s.phase = { kind: 'fishing', stage: { kind: 'idle' } };
      if (
        !api.dispatch({
          type: 'fishing.start_cast',
          tier: 1,
          bobberX: 0.5,
          bobberY: 0.5,
          spotBonus: true,
          headSweetSpot: false,
        }).ok
      )
        return false;
      api.getState().session.phase.stage.tempt.hunterMs = null;
      if (!api.dispatch({ type: 'fishing.tick_wait', dtMs: 30000 }).ok) return false;
      return api.dispatch({ type: 'fishing.hook_bite' }).ok;
    });
    if (hooked) {
      await page.getByTestId('v2-reel-mechanics').waitFor();
      reachedTide9 = await page.evaluate(() => {
        const { run, phase } = window.__BAITRO_TEST__.getState().session;
        return run.tide === 9 && phase.kind === 'fishing' && phase.stage.kind === 'reeling';
      });
      await capture('tide9_reeling', '08-tide9-reeling.png');
    }

    // Visit both harbor branches from this seed without having to replay a full tide.
    const enterFixture = (kind) =>
      page.evaluate((nodeKind) => {
        const api = window.__BAITRO_TEST__;
        const s = api.getState().session;
        const node = s.run.chart.nodes.find((n) => n.kind === nodeKind);
        if (!node) return null;
        s.run.tide = s.run.chart.tide;
        s.phase = { kind: 'chart' };
        node.state = 'reachable';
        return api.dispatch({ type: 'chart.enter_node', nodeId: node.id }).ok ? api.getPhase() : null;
      }, kind);
    if ((await enterFixture('drydock')) === 'drydock') {
      const leave = page.getByTestId('btn-drydock-leave');
      await leave.waitFor();
      await capture('drydock', '08b-drydock.png');
      await leave.click();
      reachedDrydock = await page.evaluate(() => window.__BAITRO_TEST__.getPhase() === 'chart');
    }
    reachedShop = (await enterFixture('harbor_outpost')) === 'shop';
    if (reachedShop) {
      const bench = page.getByTestId('shop-tab-tackle');
      await bench.waitFor();
      await capture('shop', '09-shop.png');
      await bench.click();
      await page.getByText(/^Socket Tackle Mods$/i).waitFor();
      await page.getByText(/^Merge Evolved Lures$/i).waitFor();
      await capture('tackle_bench', '10-tackle-bench.png');
      reachedTackleBench = (await bench.getAttribute('aria-selected')) === 'true';
    }
  }
  await context.close();
  return {
    inspectedNode,
    navigatedChart,
    threw,
    sawReel,
    sawReveal,
    reachedTide9,
    reachedDrydock,
    reachedShop,
    reachedTackleBench,
    consoleErrors,
    pageErrors,
    checks,
  };
}

try {
  const browser = await chromium.launch({ headless: true, executablePath: chromePath || undefined });
  try {
    const trials = [
      await trial(browser, { width: 1280, height: 680 }, outDir),
      await trial(browser, { width: 1440, height: 900 }, path.join(outDir, '1440x900')),
    ];
    const inspectedNode = trials.every((t) => t.inspectedNode);
    const navigatedChart = trials.every((t) => t.navigatedChart);
    const threw = trials.every((t) => t.threw);
    const sawReel = trials.every((t) => t.sawReel === true);
    const sawReveal = trials.every((t) => t.sawReveal === true);
    const reachedTide9 = trials.every((t) => t.reachedTide9 === true);
    const reachedDrydock = trials.every((t) => t.reachedDrydock);
    const reachedShop = trials.every((t) => t.reachedShop === true);
    const reachedTackleBench = trials.every((t) => t.reachedTackleBench === true);
    const consoleErrors = trials.flatMap((t) => t.consoleErrors);
    const pageErrors = trials.flatMap((t) => t.pageErrors);
    const checks = trials.flatMap((t) => t.checks);
    const report = {
      passed:
        inspectedNode &&
        navigatedChart &&
        threw &&
        sawReel &&
        sawReveal &&
        reachedTide9 &&
        reachedDrydock &&
        reachedShop &&
        reachedTackleBench &&
        !consoleErrors.length &&
        !pageErrors.length &&
        checks.every((c) => !c.overflowX && !c.overflowY),
      inspectedNode,
      navigatedChart,
      threw,
      sawReel,
      sawReveal,
      reachedTide9,
      reachedDrydock,
      reachedShop,
      reachedTackleBench,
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
  await server.close();
}
