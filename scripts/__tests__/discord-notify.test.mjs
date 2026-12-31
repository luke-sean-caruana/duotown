import { describe, expect, it, vi } from 'vitest';
import {
  COLORS,
  buildNotification,
  extractChangelog,
  extractShortSummary,
  extractVercelPreviewUrl,
  formatCommitList,
  looksLikePrMergeCommit,
  postToDiscord,
  resolveWebhookUrl,
} from '../discord-notify.mjs';

const REPO = {
  full_name: 'luke-sean-caruana/duotown',
  html_url: 'https://github.com/luke-sean-caruana/duotown',
  default_branch: 'main',
};

const notify = (event, payload, opts = {}) =>
  buildNotification(event, { repository: REPO, ...payload }, { repo: REPO.full_name, ...opts });

describe('discord-notify parsing', () => {
  it('extracts concise changelog bullets and strips prose, Verification sections, and bot footers', () => {
    const prBody = [
      '<!-- internal note -->',
      'Long intro paragraph explaining background context.',
      '',
      '- **Universal mouse hotkeys:** Bind any mouse button.',
      '- **Global font scaling:** 85%–130%.',
      '',
      '## Verification',
      '- `npx tsc --noEmit`: 0 errors',
      '- `npm run test`: passing',
      '',
      'Created with Gemini 4 Neon in T3 Code.',
    ].join('\n');

    expect(extractChangelog(prBody)).toBe(
      '• **Universal mouse hotkeys:** Bind any mouse button.\n• **Global font scaling:** 85%–130%.',
    );

    const manyBullets = Array.from({ length: 8 }, (_, i) => `- Change ${i + 1}`).join('\n');
    const capped = extractChangelog(manyBullets, { maxBullets: 3 });
    expect(capped).toContain('• Change 3');
    expect(capped).toContain('+5 more');
    expect(capped).not.toContain('Change 4');

    const summary = extractShortSummary('- First thing\n- Second thing\n- Third thing');
    expect(summary).toContain('• First thing');
    expect(summary).toContain('• Second thing');
    expect(summary).toContain('+1 more');
  });

  it('extracts Vercel preview URLs from bot metadata or markdown fallback', () => {
    const encoded = Buffer.from(
      JSON.stringify({ projects: [{ name: 'duotown', previewUrl: 'duotown-git-feat-abc.vercel.app' }] }),
    ).toString('base64');

    expect(extractVercelPreviewUrl(`[vc]: #hash123:${encoded}\nSome table`)).toBe(
      'https://duotown-git-feat-abc.vercel.app',
    );
    expect(extractVercelPreviewUrl('| Ready | [Preview](https://duotown-preview.vercel.app) |')).toBe(
      'https://duotown-preview.vercel.app',
    );
  });
});

describe('discord-notify events', () => {
  it('skips draft PRs and routes merged PRs to compact changelog embeds', async () => {
    expect(
      await notify('pull_request', {
        action: 'opened',
        pull_request: { number: 4, title: 'WIP', draft: true, html_url: 'https://gh/4' },
      }),
    ).toBeNull();

    const merged = await notify('pull_request', {
      action: 'closed',
      pull_request: {
        number: 4,
        title: 'Add Gacha Page',
        merged: true,
        html_url: `${REPO.html_url}/pull/4`,
        body: '- New Gacha capsule view\n\n## Verification\n- tests pass',
        additions: 120,
        deletions: 30,
        changed_files: 5,
        user: { login: 'luke-sean-caruana' },
        merged_by: { login: 'benji' },
      },
    });

    expect(merged?.channel).toBe('changelog');
    expect(merged?.embed).toMatchObject({
      title: 'Patch Notes · #4 Add Gacha Page',
      color: COLORS.prMerged,
      description: '• New Gacha capsule view',
      footer: { text: 'luke-sean-caruana' },
    });
    expect(merged?.embed.fields).toBeUndefined();
  });

  it('deduplicates PR squash pushes to main while posting direct pushes', async () => {
    const prPush = await notify('push', {
      ref: 'refs/heads/main',
      commits: [{ id: '1234567', message: 'Add mouse hotkeys (#3)', author: { username: 'luke' } }],
    });
    expect(prPush).toBeNull();

    const directPush = await notify('push', {
      ref: 'refs/heads/main',
      compare: `${REPO.html_url}/compare/aaa...bbb`,
      commits: [{ id: 'abcdef123456', message: 'Tune fish tension curve', author: { username: 'benji' } }],
    });
    expect(directPush?.channel).toBe('changelog');
    expect(directPush?.embed.title).toBe('Patch Notes · main');
    expect(directPush?.embed.description).toContain('Tune fish tension curve');
  });

  it('builds a version tag changelog comparing against the previous tag', async () => {
    const gh = {
      getTags: vi.fn().mockResolvedValue([
        { name: 'v1.4.0', commit: { sha: 'aaaa111' } },
        { name: 'v1.3.0', commit: { sha: 'bbbb222' } },
      ]),
      compare: vi.fn().mockResolvedValue({
        commits: [{ sha: 'aaaa111', commit: { message: 'Add Gacha Page', author: { name: 'Luke' } } }],
      }),
      getCommitPulls: vi.fn().mockResolvedValue([
        {
          number: 4,
          title: 'Add Gacha Page',
          merged_at: '2026-12-31T19:00:00Z',
          html_url: `${REPO.html_url}/pull/4`,
          body: '- Added dedicated Gacha Page\n- Pity counter polish',
        },
      ]),
    };

    const msg = await notify(
      'push',
      { ref: 'refs/tags/v1.4.0', after: 'aaaa111', sender: { login: 'luke-sean-caruana' } },
      { gh, productionUrl: 'https://duotown.vercel.app' },
    );

    expect(msg?.channel).toBe('changelog');
    expect(msg?.embed.title).toBe('Patch Notes · v1.4.0');
    expect(msg?.embed.description).toContain('• Added dedicated Gacha Page');
    expect(msg?.embed.description).toContain('v1.3.0..v1.4.0');
    expect(msg?.embed.fields).toBeUndefined();
  });

  it('posts compact production builds, gates preview builds behind config, and ignores pending/other statuses', async () => {
    const prodGh = {
      getCommitPulls: vi.fn().mockResolvedValue([
        {
          number: 3,
          title: 'Mouse hotkeys & scaling',
          merged_at: '2026-12-31T18:08:13Z',
          html_url: `${REPO.html_url}/pull/3`,
          body: '- Universal mouse hotkeys',
        },
      ]),
      getTags: vi.fn().mockResolvedValue([{ name: 'v1.3.0', commit: { sha: '8d4c29e123' } }]),
    };

    const prod = await notify(
      'status',
      {
        context: 'Vercel',
        state: 'success',
        sha: '8d4c29e123',
        description: 'Deployment has completed',
        target_url: 'https://vercel.com/luke-73c6/duotown/abc',
        branches: [{ name: 'main' }],
        commit: {
          sha: '8d4c29e123',
          commit: { message: 'Add mouse hotkeys (#3)' },
          author: { login: 'luke-sean-caruana' },
        },
      },
      { gh: prodGh, productionUrl: 'https://duotown.vercel.app' },
    );

    expect(prod?.channel).toBe('builds');
    expect(prod?.embed).toMatchObject({
      title: 'New Build Live · v1.3.0',
      url: 'https://duotown.vercel.app',
      color: COLORS.buildProdSuccess,
      description: `[duotown.vercel.app](https://duotown.vercel.app)\n[#3](${REPO.html_url}/pull/3) · Mouse hotkeys & scaling`,
    });
    expect(prod?.embed.fields).toBeUndefined();

    const previewGh = {
      getCommitPulls: vi.fn().mockResolvedValue([
        { number: 4, title: 'Gacha Page', merged_at: null, html_url: `${REPO.html_url}/pull/4` },
      ]),
      getIssueComments: vi.fn().mockResolvedValue([
        { user: { login: 'vercel[bot]' }, body: '| Ready | [Preview](https://duotown-pr4.vercel.app) |' },
      ]),
    };
    const previewPayload = {
      context: 'Vercel',
      state: 'success',
      sha: '9999999',
      branches: [{ name: 'feat/gacha' }],
      commit: { sha: '9999999', commit: { message: 'Add gacha page' } },
    };

    expect(await notify('status', previewPayload, { gh: previewGh, notifyPreviewBuilds: false })).toBeNull();
    const preview = await notify('status', previewPayload, { gh: previewGh, notifyPreviewBuilds: true });
    expect(preview?.embed).toMatchObject({
      title: 'Preview Live · PR #4',
      url: 'https://duotown-pr4.vercel.app',
    });

    expect(await notify('status', { context: 'Vercel', state: 'pending' })).toBeNull();
    expect(await notify('status', { context: 'ci/lint', state: 'success' })).toBeNull();
  });
});

describe('discord-notify delivery helpers', () => {
  it('routes channel webhooks with fallback, detects PR merges, and formats commits', () => {
    expect(
      resolveWebhookUrl('builds', {
        DISCORD_WEBHOOK_URL: 'https://discord.com/api/webhooks/main',
        DISCORD_BUILDS_WEBHOOK_URL: 'https://discord.com/api/webhooks/builds',
      }),
    ).toBe('https://discord.com/api/webhooks/builds');
    expect(
      resolveWebhookUrl('prs', { DISCORD_WEBHOOK_URL: 'https://discord.com/api/webhooks/main' }),
    ).toBe('https://discord.com/api/webhooks/main');

    expect(looksLikePrMergeCommit('Add hotkeys (#2)')).toBe(true);
    expect(looksLikePrMergeCommit('Merge pull request #5 from foo/bar')).toBe(true);
    expect(looksLikePrMergeCommit('Fix reeling speed')).toBe(false);

    expect(
      formatCommitList(
        [{ id: '1234567890', message: 'Fix reel', author: { username: 'benji' } }],
        REPO.html_url,
      ),
    ).toBe(`• [\`1234567\`](${REPO.html_url}/commit/1234567890) Fix reel`);
  });

  it('retries once on Discord 429 rate limits', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429, json: async () => ({ retry_after: 0.01 }) })
      .mockResolvedValueOnce({ ok: true, status: 204 });

    const res = await postToDiscord(
      'https://discord.com/api/webhooks/test',
      { embeds: [] },
      { fetchImpl: fetchMock },
    );
    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
