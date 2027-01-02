// Plays the built game in a real browser, one fish at every water and then an evening ashore, and takes screenshots.
// Usage: npm run build && node scripts/e2e-trial.mjs [--chrome /path/to/chrome] [--out dir]
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const args = process.argv.slice(2);
const option = (flag, fallback) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback);
const outDir = option('--out', 'artifacts/e2e-screens');
const port = Number(option('--port', '4179'));

/** Each group is played side by side with the others. The empty one spends its time ashore. */
const GROUPS = [['freshwater_creek'], ['tradewind_blue', 'coral_atoll'], ['misty_bayou', 'midnight_trench'], []];
/** Calm water is fought with the mouse, and the rest with keys, since there the mouse also sets the depth. */
const BY_MOUSE = ['freshwater_creek', 'tradewind_blue'];
const problems = [];

async function trial(context, viewport, waters) {
  const size = `${viewport.width}x${viewport.height}`;
  const check = (ok, what) => {
    if (!ok) problems.push(`${size}: ${what}`);
  };
  const page = await context.newPage();
  page.on('console', (msg) => msg.type() === 'error' && problems.push(`${size} console: ${msg.text()}`));
  page.on('pageerror', (err) => problems.push(`${size} error: ${err}`));
  const state = () => page.evaluate(() => window.__BAITRO_TEST__.getRun().game);
  const run = () => page.evaluate(() => window.__BAITRO_TEST__.getRun());
  /** Jumps to another point of the run. */
  const jump = (changes, game = {}) => page.evaluate(([changes, game]) => {
    const test = window.__BAITRO_TEST__, now = test.getRun();
    test.setRun({ ...now, ...changes, game: { ...now.game, waterId: null, pond: [], stage: { kind: 'idle' }, ...game } });
  }, [changes, game]);
  const shot = async (name) => {
    await page.screenshot({ path: path.join(outDir, `${size}-${name}.png`) });
    // Anything cut off at the edges of the window or of a panel.
    const cut = await page.evaluate(() => {
      const spills = [...document.querySelectorAll('.controls, .topbar, .chart-footer, .catch-card, .bt-front, .story-body, .story-words, .day-card-words, .journal, .journal-page, .shack footer p')]
        .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
      const outside = [...document.querySelectorAll('button, .hint, .warning, h1, h2')].filter((el) => {
        const box = el.getBoundingClientRect();
        const exempt = el.closest('.modal-body, .bt-page') || el.matches('.bt-sr');
        return !exempt && (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight);
      });
      return [...spills, ...outside].map((el) => el.className || el.textContent);
    });
    check(!cut.length, `${name} is cut off: ${cut.join(', ')}`);
  };

  await page.goto(`http://127.0.0.1:${port}/?test=1`, { waitUntil: 'networkidle' });
  const first = waters === GROUPS[0];
  if (first) {
    await page.waitForTimeout(1500);
    await shot('01-title');
    await page.getByTestId('btn-how-to-play').click();
    await page.waitForTimeout(700);
    await shot('02-how-to-play');
    await page.keyboard.press('Escape');
    await page.getByTestId('btn-settings').click();
    await shot('03-settings');
    await page.keyboard.press('Escape');
    check((await page.getByTestId('menu').count()) === 0, 'Escape leaves the menu open');
  }
  await page.getByTestId('btn-play').click();
  if (first) {
    await page.waitForTimeout(3000);
    await shot('04-day-card');
    // Left alone, the card gives way to the story.
    await page.getByTestId('shack').waitFor({ timeout: 5000 }).catch(() => check(false, 'the day card never ends'));
    await page.waitForTimeout(900);
    // Down from the loft, past the rug and out to the boat.
    for (const [exit, room] of [['bed', 'loft'], ['main', 'main'], ['rug', 'main-open'], ['cellar', 'cellar'], ['main', 'main-open'], ['workshop', 'workshop'], ['main', 'main-open'], ['door', 'jetty']]) {
      await page.getByTestId(`exit-${exit}`).hover({ position: exit === 'rug' ? { x: 200, y: 110 } : undefined });
      await page.waitForTimeout(150);
      check(await page.getByTestId(`exit-${exit}`).locator('span').count(), `${exit} does not light up`);
      await shot(`04-shack-${room}-${exit}`);
      await page.getByTestId(`exit-${exit}`).click({ position: exit === 'rug' ? { x: 200, y: 110 } : undefined });
      await page.waitForTimeout(700);
      check((await page.getByTestId('shack').getAttribute('data-room')) === room, `${exit} does not lead to ${room}`);
    }
    await page.mouse.move(600, 340);
    await shot('04-shack-jetty');
    check((await run()).phase.kind === 'shack', 'the day goes on without you');
    await page.getByTestId('exit-sail').click();
    await page.waitForTimeout(600);
  } else {
    await page.keyboard.press('Space');
    const { phase } = await run();
    check(phase.kind === 'shack' && !phase.night, 'a key does not skip just the day card');
    await page.getByTestId('btn-sail').click();
  }
  check((await run()).phase.kind === 'story', 'the boat does not sail');
  if (first) {
    await shot('04-story');
    await page.keyboard.press('Space');
    await page.getByTestId('btn-next-line').click();
    await page.waitForTimeout(500);
    await shot('04-story-journal');
    await page.getByTestId('btn-next-line').click();
    await page.waitForTimeout(500);
    await shot('04-story-vane');
  }
  await page.keyboard.press('Escape');
  check((await run()).phase.kind === 'chart', 'skipping the story does not open the chart');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(3200);
  if (first) await shot('04-chart');
  await page.keyboard.press('ArrowRight');
  const pressed = await page.getByTestId('water-coral_atoll').getAttribute('aria-pressed');
  check(pressed === 'true', 'arrow keys do not move on the chart');

  check(await page.getByTestId('btn-fish-here').isDisabled(), 'a water can be fished before it opens');

  let cash = 0;
  for (const [i, water] of waters.entries()) {
    await jump({ day: 6, phase: { kind: 'chart' } }, { cash, baits: 5 });
    await page.waitForTimeout(600);
    await page.getByTestId(`water-${water}`).click();
    await page.getByTestId('btn-fish-here').click();
    await page.waitForTimeout(300);
    await shot(`05-${water}-idle`);

    const pond = await page.getByTestId('pond').boundingBox();
    const point = (x, y) => page.mouse.move(pond.x + pond.width * x, pond.y + pond.height * y);
    const until = async (kind) => {
      for (let n = 0; n < 100; n++) {
        if ((await state()).stage.kind === kind) return true;
        await page.waitForTimeout(50);
      }
      return false;
    };
    const tall = pond.height;
    if (water === 'freshwater_creek') {
      // Hold to pull back and let go, as a player would, then bring it in again.
      await point(0.5, 0.4);
      await page.mouse.down();
      await page.waitForTimeout(650);
      await shot('06-pulling-back');
      await page.mouse.up();
      await page.waitForTimeout(450);
      await shot('07-in-flight');
      check(await until('waiting'), 'a held cast never lands');
      await page.mouse.click(pond.x + pond.width * 0.5, pond.y + pond.height * 0.4);
      check((await state()).stage.kind === 'waiting', 'striking early ends the cast');
      await page.mouse.click(pond.x + pond.width * 0.5, pond.y + pond.height * 0.4, { button: 'right' });
      check(await until('idle'), 'a right click does not reel in');
      await page.keyboard.down('Space');
      await page.waitForTimeout(600);
      await page.keyboard.up('Space');
    } else {
      await page.getByTestId('btn-cast').click();
    }
    check(await until('waiting'), `the cast at ${water} never lands`);
    const byMouse = BY_MOUSE.includes(water);

    let seen = '';
    let held = '';
    let steering = '';
    const deadline = Date.now() + 60_000;
    for (;;) {
      const { stage } = await state();
      if (stage.kind === 'caught' || Date.now() > deadline) break;
      if (stage.kind === 'idle') {
        await page.getByTestId('btn-cast').click();
        await until('waiting');
      }
      if (stage.kind === 'waiting' && seen !== 'keen' && stage.tempt.fish.some((fish) => fish.want > 0.4)) {
        seen = 'keen';
        await shot(`08-${water}-tempting`);
      }
      if (stage.kind === 'bite') {
        if (water === 'freshwater_creek' && seen !== 'bite') await shot(`09-${water}-bite`);
        await page.keyboard.press('Space');
      }
      if (stage.kind === 'reeling') {
        const { reel } = stage;
        const key = reel.fishDir > 0 ? 'KeyA' : 'KeyD';
        if (byMouse) {
          await point(reel.fishDir > 0 ? 0.3 : 0.7, 0.5);
        } else if (key !== held) {
          if (held) await page.keyboard.up(held);
          held = key;
          await page.keyboard.down(held);
        }
        const away = reel.fishY - reel.lineY;
        const steer = !stage.config.depth || Math.abs(away) < 0.05 ? '' : away > 0 ? 'KeyS' : 'KeyW';
        if (steer !== steering) {
          if (steering) await page.keyboard.up(steering);
          if (steer) await page.keyboard.down(steer);
          steering = steer;
        }
        if (reel.lineHeat > 0.75) await page.keyboard.down('ShiftLeft');
        else await page.keyboard.up('ShiftLeft');
        await page.keyboard.press('Space');
        if (reel.progress > 65 && seen !== 'fight') {
          seen = 'fight';
          await shot(`10-${water}-reeling`);
          const box = await page.getByTestId('pond').boundingBox();
          check(box.height === tall, `the scene changes size in a fight at ${water}`);
        }
      } else if (stage.kind === 'bite') {
        seen = 'bite';
      }
      await page.waitForTimeout(40);
    }
    for (const key of [held, steering, 'ShiftLeft']) if (key) await page.keyboard.up(key);

    const { stage } = await state();
    if (stage.kind === 'caught') {
      await page.waitForTimeout(900);
      await shot(`11-${water}-landed`);
      await page.getByTestId('catch-card').waitFor();
      await page.waitForTimeout(300);
      await shot(`12-${water}-caught`);
      if (i % 2) await page.keyboard.press('Space');
      else await page.getByTestId('btn-sell').click();
      cash += stage.catch.value;
      await page.waitForTimeout(100);
      const shown = await page.getByTestId('cash').textContent();
      check(shown === `$${cash.toLocaleString('en-US')}`, `cash is wrong after ${water}: ${shown}`);
    } else {
      check(false, `no fish landed at ${water}`);
      await page.evaluate(() => window.__BAITRO_TEST__.send({ type: 'cut_line' }));
    }
    const { baits } = await state();
    const { caught } = await run();
    check(stage.kind !== 'caught' || caught.includes(stage.catch.fishId), 'a catch is not remembered');
    check(baits < 5 && (await page.getByTestId('baits').textContent()) === String(baits), 'bites do not use bait');
    await page.getByTestId('btn-end-day').click();
    check((await run()).phase.kind === 'dusk', 'ending the day does not lead to dusk');
  }

  if (!waters.length) {
    // Short, then an evening with everything in it.
    await jump({ day: 2, phase: { kind: 'dusk' } }, { cash: 9 });
    await page.waitForTimeout(500);
    await shot('13-dusk-short');
    await jump({ day: 4, phase: { kind: 'dusk' } }, { cash: 300 });
    await page.waitForTimeout(500);
    await shot('14-dusk');
    await page.getByTestId('btn-pay').click();
    await page.keyboard.press('Escape');
    check((await run()).phase.kind === 'event', 'nobody is on the dock on Thursday');
    for (const id of ['old_mans_wager', 'ledgers_margin', 'shady_smuggler', 'the_counterweight']) {
      await jump({ phase: { kind: 'event', id, outcome: null } });
      await page.waitForTimeout(500);
      await shot(`15-event-${id}`);
    }
    await jump({ phase: { kind: 'event', id: 'shady_smuggler', outcome: null } });
    await page.getByTestId('choice-0').click();
    await page.waitForTimeout(300);
    await shot('16-event-outcome');
    await page.getByTestId('btn-event-done').click();
    await page.waitForTimeout(300);
    await shot('17-shop');
    const before = await run();
    await page.getByTestId('buy-0').click();
    const after = await run();
    check(after.tackle.length === before.tackle.length + 1 && after.game.cash < before.game.cash, 'buying tackle does nothing');
    await shot('18-shop-sold');
    await page.getByTestId('btn-go-home').click();
    await page.waitForTimeout(900);
    await shot('18-home');
    await page.getByTestId('exit-sail').click();
    check((await run()).phase.night, 'the boat sails at night');
    for (const exit of ['main', 'loft']) {
      await page.getByTestId(`exit-${exit}`).click();
      await page.waitForTimeout(700);
    }
    await page.getByTestId('exit-bed').focus();
    await page.waitForTimeout(200);
    await shot('18-bed');
    await page.keyboard.press('Enter');
    check((await run()).day === 5, 'sleeping does not start the next day');
    check((await run()).phase.kind === 'dawn', 'the day starts without its card');
    await page.getByTestId('day-card').click();
    await page.getByTestId('btn-sail').click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await shot('19-chart-friday');
    await page.getByTestId('btn-journal').click();
    await page.waitForTimeout(400);
    await shot('19-journal');
    for (let spread = 0; spread < 11; spread++) {
      if (spread === 2) {
        await page.waitForTimeout(400);
        await shot('19-journal-blank');
      }
      await page.keyboard.press('ArrowRight');
    }
    check(await page.getByTestId('btn-page-on').isDisabled(), 'the last page can be turned');
    check((await page.getByTestId('page-ghost_shark').textContent()) === '22', 'an uncaught fish has a written page');
    await page.keyboard.press('KeyJ');
    check((await page.getByTestId('journal').count()) === 0, 'J does not close the journal');
    for (const won of [true, false]) {
      await jump({
        day: won ? 7 : 6, phase: { kind: 'over', won },
        caught: won ? ['bass', 'crimson_koi', 'reed_pike', 'ghost_shark'] : ['lionfish', 'reed_pike'],
      });
      await page.waitForTimeout(500);
      await shot(won ? '20-won' : '21-lost');
      await page.getByTestId('btn-journal').click();
      await page.waitForTimeout(400);
      const shown = won ? 'reed_pike' : 'lionfish';
      check((await page.getByTestId(`page-${shown}`).textContent()).includes('Habits'), `the page on ${shown} stays blank`);
      await shot(won ? '20-won-journal' : '21-lost-journal');
      if (!won) {
        // Every page at once, to see that the longest notes fit.
        await jump({ phase: { kind: 'over', won }, caught: await page.evaluate(() => window.__BAITRO_TEST__.fish) });
        for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowLeft');
        for (let i = 0; i < 11; i++) {
          await page.waitForTimeout(350);
          await shot(`22-pages-${i}`);
          await page.keyboard.press('ArrowRight');
        }
      }
      await page.keyboard.press('Escape');
    }
    await page.reload({ waitUntil: 'networkidle' });
    check((await page.getByTestId('btn-play').textContent()) === 'Play', 'a finished run can be continued');
    await page.getByTestId('btn-journal').click();
    check((await page.getByTestId('journal').textContent()).includes('22 of 22'), 'the journal is not kept after a reload');
    return;
  }

  await page.reload({ waitUntil: 'networkidle' });
  const again = await page.getByTestId('btn-play').textContent();
  check(again === `ContinueSaturday, $${cash.toLocaleString('en-US')}`, `the run is not kept after a reload: ${again}`);
}

/** A device that asks for stillness gets it, until the player turns motion on. */
async function motionTrial(browser) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 680 }, reducedMotion: 'reduce' })).newPage();
  const moves = (selector) => page.evaluate(async (selector) => {
    const canvas = document.querySelector(selector);
    const before = canvas.toDataURL();
    await new Promise((done) => setTimeout(done, 500));
    return canvas.toDataURL() !== before;
  }, selector);
  const check = (ok, what) => ok || problems.push(`motion: ${what}`);
  await page.goto(`http://127.0.0.1:${port}/?test=1`, { waitUntil: 'networkidle' });
  check(!(await moves('.bt-art')), 'the title moves on a calm device');
  await page.getByTestId('btn-settings').click();
  await page.screenshot({ path: path.join(outDir, 'motion-settings.png') });
  await page.getByTestId('motion-on').click();
  check(await moves('.bt-art'), 'turning motion on does nothing');
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByTestId('btn-play').click();
  await page.waitForTimeout(900);
  check(await moves('.day-card canvas'), 'the day card is still with motion on');
  check(await page.evaluate(() => getComputedStyle(document.querySelector('.day-card-words h1')).animationName !== 'none'), 'the title does not fade in');
}

await fs.mkdir(outDir, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port, strictPort: true }, logLevel: 'silent' });
try {
  const browser = await chromium.launch({ executablePath: option('--chrome', undefined) });
  try {
    const viewports = [{ width: 1280, height: 680 }, { width: 1440, height: 900 }];
    await Promise.all([motionTrial(browser), ...viewports.flatMap((viewport) => GROUPS.map(async (waters) => {
      await trial(await browser.newContext({ viewport }), viewport, waters);
    }))]);
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
console.log(problems.length ? problems.join('\n') : 'Passed.');
process.exitCode = problems.length ? 1 : 0;
