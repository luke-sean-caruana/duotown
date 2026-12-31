// Sharded Monte Carlo balance runner using Vite's SSR loader + worker_threads.
// Usage: node scripts/run-sim.mjs [runsPerPolicy=500] [firstSeed=1000]

import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createServer } from 'vite';

const runsPerPolicy = Number(process.argv[2] ?? 500);
const firstSeed = Number(process.argv[3] ?? 1000);

if (isMainThread) {
  if (!Number.isSafeInteger(runsPerPolicy) || runsPerPolicy < 1 || !Number.isSafeInteger(firstSeed))
    throw Error('Provide a positive sample size and an integer seed');
  const startMs = Date.now();
  const policies = ['novice', 'average', 'skilled', 'exploiter'];
  const rods = ['bamboo', 'gacha_angler', 'deep_carbon', 'high_roller'];
  const jobs = [];
  for (const policy of policies) {
    for (let i = 0; i < runsPerPolicy; i++) {
      jobs.push({ policy, seed: firstSeed + i, rodId: rods[i % rods.length] });
    }
  }

  const workerCount = Math.max(1, Math.min(os.cpus().length, 8));
  const chunkSize = Math.ceil(jobs.length / workerCount);
  const chunks = [];
  for (let i = 0; i < jobs.length; i += chunkSize) {
    chunks.push(jobs.slice(i, i + chunkSize));
  }

  const results = [];
  await Promise.all(
    chunks.map(
      (chunk) =>
        new Promise((resolve, reject) => {
          const w = new Worker(new URL(import.meta.url), { workerData: chunk });
          w.on('message', (rows) => {
            results.push(...rows);
            resolve();
          });
          w.on('error', reject);
        }),
    ),
  );

  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });
  const mc = await vite.ssrLoadModule('/src/v2/simulation/monteCarlo.ts');
  const summary = mc.summarize(results);

  const pct = (arr, p) => {
    if (!arr.length) return null;
    const s = [...arr].sort((a, b) => a - b);
    return +s[Math.min(s.length - 1, Math.floor((s.length - 1) * p))].toFixed(1);
  };

  const detailed = policies.map((policy) => {
    const rows = results.filter((r) => r.policy === policy);
    const wins = rows.filter((r) => r.won);
    const losses = rows.filter((r) => !r.won);
    const reasons = {};
    for (const l of losses) reasons[l.reason] = (reasons[l.reason] ?? 0) + 1;
    const rodWins = {};
    for (const rod of rods) {
      const rr = rows.filter((r) => r.rodId === rod);
      rodWins[rod] = rr.length ? +(rr.filter((r) => r.won).length / rr.length).toFixed(3) : null;
    }
    return {
      policy,
      n: rows.length,
      winRate: +(wins.length / rows.length).toFixed(3),
      winMinutesP10: pct(
        wins.map((w) => w.minutes),
        0.1,
      ),
      winMinutesP50: pct(
        wins.map((w) => w.minutes),
        0.5,
      ),
      winMinutesP90: pct(
        wins.map((w) => w.minutes),
        0.9,
      ),
      allMeanMin: +(rows.reduce((a, r) => a + r.minutes, 0) / rows.length).toFixed(1),
      meanTide: +(rows.reduce((a, r) => a + r.tide, 0) / rows.length).toFixed(2),
      castsPerNode: summary.groups.find((g) => g.policy === policy).castsPerNode,
      meanCatches: +(rows.reduce((a, r) => a + r.catches, 0) / rows.length).toFixed(1),
      meanSnaps: +(rows.reduce((a, r) => a + r.snaps, 0) / rows.length).toFixed(2),
      lossReasons: reasons,
      rodWins,
    };
  });

  await vite.close();
  if (!Object.values(summary.checks).every(Boolean)) process.exitCode = 1;
  console.log(
    JSON.stringify(
      {
        elapsedSec: +((Date.now() - startMs) / 1000).toFixed(2),
        totalRuns: results.length,
        checks: summary.checks,
        detailed,
        invalidSample: summary.failures.slice(0, 10),
      },
      null,
      2,
    ),
  );
} else {
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });
  const runner = await vite.ssrLoadModule('/src/v2/simulation/runner.ts');
  const out = workerData.map((job) => runner.runSimulation(job.seed, job.policy, job.rodId));
  await vite.close();
  parentPort.postMessage(out);
}
