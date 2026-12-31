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

  function percentiles(values) {
    const sorted = values.sort((a, b) => a - b);
    function at(p) {
      if (!sorted.length) return null;
      const index = (sorted.length - 1) * p;
      const lower = sorted[Math.floor(index)];
      const upper = sorted[Math.ceil(index)];
      return +(lower + (upper - lower) * (index % 1)).toFixed(1);
    }
    return { p10: at(0.1), p50: at(0.5), p90: at(0.9) };
  }

  const detailed = policies.map((policy) => {
    const rows = results.filter((r) => r.policy === policy);
    const group = summary.groups.find((g) => g.policy === policy);
    const wins = rows.filter((r) => r.won && !r.invalid);
    const losses = rows.filter((r) => !r.won && !r.invalid);
    const minutes = percentiles(wins.map((w) => w.minutes));
    const reasons = {};
    for (const l of losses) reasons[l.reason] = (reasons[l.reason] ?? 0) + 1;
    const rodWins = {};
    const rodCounts = {};
    for (const rod of rods) {
      const rr = rows.filter((r) => r.rodId === rod);
      const won = wins.filter((r) => r.rodId === rod).length;
      rodCounts[rod] = { wins: won, runs: rr.length };
      rodWins[rod] = rr.length ? +(won / rr.length).toFixed(3) : null;
    }
    return {
      policy,
      n: rows.length,
      invalid: group.invalid,
      coverage: group.coverage,
      meanActivePlaySeconds: +group.meanActivePlaySeconds.toFixed(1),
      meanTotalSeconds: +group.meanTotalSeconds.toFixed(1),
      winActiveMinutes: percentiles(wins.map((w) => w.activePlaySeconds / 60)),
      winRate: +group.winRate.toFixed(3),
      winMinutesP10: minutes.p10,
      winMinutesP50: minutes.p50,
      winMinutesP90: minutes.p90,
      allMeanMin: +(rows.reduce((a, r) => a + r.minutes, 0) / rows.length).toFixed(1),
      meanTide: +(rows.reduce((a, r) => a + r.tide, 0) / rows.length).toFixed(2),
      castsPerNode: group.castsPerNode,
      meanCatches: +(rows.reduce((a, r) => a + r.catches, 0) / rows.length).toFixed(1),
      meanSnaps: +(rows.reduce((a, r) => a + r.snaps, 0) / rows.length).toFixed(2),
      lossReasons: reasons,
      rodWins,
      rodCounts,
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
        invalidCount: summary.failures.length,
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
