import { describe, it, expect, vi } from 'vitest';
import {
  COLORS,
  extractChangelog,
  extractShortSummary,
  extractVercelPreviewUrl,
  formatCommitList,
  looksLikePrMergeCommit,
  resolveWebhookUrl,
  buildNotification,
  postToDiscord,
} from '../discord-notify.mjs';

describe('extractChangelog', () => {
  it('extracts concise bullets and strips intro prose, Verification, and footer', () => {
    const prBody = [
      '<!-- internal note -->',
      'Long intro paragraph explaining background context.',
      '',
      '- **Universal mouse hotkeys:** Bind any mouse button.',
      '- **Global font scaling:** 85%–130%.',
      '',
      '## Verification',
      '- `npx tsc --noEmit`: 0 errors',
      '- `npm run test`: 265/265 passing',
      '',
      'Created with Gemini 4 Neon in T3 Code.',
    ].join('\n');

    const result = extractChangelog(prBody);
    expect(result).toBe(
      '• **Universal mouse hotkeys:** Bind any mouse button.\n• **Global font scaling:** 85%–130%.'
    );
    expect(result).not.toContain('Long intro');
    expect(result).not.toContain('Verification');
    expect(result).not.toContain('Created with');
  });

  it('caps bullet count and truncates long descriptions', () => {
    const manyBullets = Array.from({ length: 8 }, (_, i) => `- Change ${i + 1}`).join('\n');
    const result = extractChangelog(manyBullets, { maxBullets: 3 });
    expect(result).toContain('• Change 3');
    expect(result).toContain('+5 more');
    expect(result).not.toContain('Change 4');
  });

  it('produces a short 2-bullet summary for opened PRs', () => {
    const body = '- First thing\n- Second thing\n- Third thing';
    const summary = extractShortSummary(body);
    expect(summary).toContain('• First thing');
    expect(summary).toContain('• Second thing');
    expect(summary).toContain('+1 more');
  });
});

describe('extractVercelPreviewUrl', () => {
  it('parses previewUrl from vercel[bot] base64 metadata', () => {
    const payload = Buffer.from(
      JSON.stringify({
        projects: [{ name: 'duotown', previewUrl: 'duotown-git-feat-abc.vercel.app' }],
      })
    ).toString('base64');
    const comment = `[vc]: #hash123:${payload}\nSome table`;
    expect(extractVercelPreviewUrl(comment)).toBe(
      'https://duotown-git-feat-abc.vercel.app'
    );
  });

  it('falls back to markdown [Preview](url) link', () => {
    const comment = '| Ready | [Preview](https://duotown-preview.vercel.app) |';
    expect(extractVercelPreviewUrl(comment)).toBe('https://duotown-preview.vercel.app');
  });
});

describe('buildNotification', () => {
  const baseRepo = {
    full_name: 'luke-sean-caruana/duotown',
    html_url: 'https://github.com/luke-sean-caruana/duotown',
    default_branch: 'main',
  };

  it('skips draft PRs and posts compact merged PR changelogs without extra fields', async () => {
    const draft = await buildNotification(
      'pull_request',
      {
        action: 'opened',
        repository: baseRepo,
        pull_request: { number: 4, title: 'WIP', draft: true, html_url: 'https://gh/4' },
      },
      { repo: baseRepo.full_name }
    );
    expect(draft).toBeNull();

    const merged = await buildNotification(
      'pull_request',
      {
        action: 'closed',
        repository: baseRepo,
        pull_request: {
          number: 4,
          title: 'Add Gacha Page',
          merged: true,
          html_url: 'https://github.com/luke-sean-caruana/duotown/pull/4',
          body: '- New Gacha capsule view\n\n## Verification\n- tests pass',
          additions: 120,
          deletions: 30,
          changed_files: 5,
          user: { login: 'luke-sean-caruana' },
          merged_by: { login: 'benji' },
        },
      },
      { repo: baseRepo.full_name }
    );

    expect(merged?.channel).toBe('changelog');
    expect(merged?.embed.title).toBe('Patch Notes · #4 Add Gacha Page');
    expect(merged?.embed.color).toBe(COLORS.prMerged);
    expect(merged?.embed.description).toBe('• New Gacha capsule view');
    expect(merged?.embed.fields).toBeUndefined();
    expect(merged?.embed.footer?.text).toBe('luke-sean-caruana');
  });

  it('deduplicates PR squash pushes to main while posting direct pushes', async () => {
    const prPush = await buildNotification(
      'push',
      {
        ref: 'refs/heads/main',
        repository: baseRepo,
        commits: [{ id: '1234567', message: 'Add mouse hotkeys (#3)', author: { username: 'luke' } }],
      },
      { repo: baseRepo.full_name }
    );
    expect(prPush).toBeNull();

    const directPush = await buildNotification(
      'push',
      {
        ref: 'refs/heads/main',
        repository: baseRepo,
        compare: 'https://github.com/luke-sean-caruana/duotown/compare/aaa...bbb',
        commits: [
          {
            id: 'abcdef123456',
            message: 'Tune fish tension curve',
            author: { username: 'benji' },
          },
        ],
      },
      { repo: baseRepo.full_name }
    );
    expect(directPush?.channel).toBe('changelog');
    expect(directPush?.embed.title).toBe('Patch Notes · main');
    expect(directPush?.embed.description).toContain('Tune fish tension curve');
  });

  it('builds a compact version tag changelog comparing against the previous tag', async () => {
    const mockGh = {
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
          html_url: 'https://github.com/luke-sean-caruana/duotown/pull/4',
          body: '- Added dedicated Gacha Page\n- Pity counter polish',
        },
      ]),
    };

    const msg = await buildNotification(
      'push',
      {
        ref: 'refs/tags/v1.4.0',
        after: 'aaaa111',
        repository: baseRepo,
        sender: { login: 'luke-sean-caruana' },
      },
      { repo: baseRepo.full_name, gh: mockGh, productionUrl: 'https://duotown.vercel.app' }
    );

    expect(msg?.channel).toBe('changelog');
    expect(msg?.embed.title).toBe('Patch Notes · v1.4.0');
    expect(msg?.embed.description).toContain('• Added dedicated Gacha Page');
    expect(msg?.embed.description).toContain('v1.3.0..v1.4.0');
    expect(msg?.embed.fields).toBeUndefined();
  });

  it('posts a 2-line production build drop without repeating PR changelog', async () => {
    const mockGh = {
      getCommitPulls: vi.fn().mockResolvedValue([
        {
          number: 3,
          title: 'Mouse hotkeys & scaling',
          merged_at: '2026-12-31T18:08:13Z',
          html_url: 'https://github.com/luke-sean-caruana/duotown/pull/3',
          body: '- Universal mouse hotkeys',
        },
      ]),
      getTags: vi.fn().mockResolvedValue([{ name: 'v1.3.0', commit: { sha: '8d4c29e123' } }]),
    };

    const msg = await buildNotification(
      'status',
      {
        context: 'Vercel',
        state: 'success',
        sha: '8d4c29e123',
        description: 'Deployment has completed',
        target_url: 'https://vercel.com/luke-73c6/duotown/abc',
        branches: [{ name: 'main' }],
        repository: baseRepo,
        commit: {
          sha: '8d4c29e123',
          commit: { message: 'Add mouse hotkeys (#3)' },
          author: { login: 'luke-sean-caruana' },
        },
      },
      { repo: baseRepo.full_name, gh: mockGh, productionUrl: 'https://duotown.vercel.app' }
    );

    expect(msg?.channel).toBe('builds');
    expect(msg?.embed.title).toBe('New Build Live · v1.3.0');
    expect(msg?.embed.url).toBe('https://duotown.vercel.app');
    expect(msg?.embed.color).toBe(COLORS.buildProdSuccess);
    expect(msg?.embed.description).toBe(
      '[duotown.vercel.app](https://duotown.vercel.app)\n[#3](https://github.com/luke-sean-caruana/duotown/pull/3) · Mouse hotkeys & scaling'
    );
    expect(msg?.embed.fields).toBeUndefined();
  });

  it('skips preview builds by default and posts compact preview when enabled', async () => {
    const mockGh = {
      getCommitPulls: vi.fn().mockResolvedValue([
        {
          number: 4,
          title: 'Gacha Page',
          merged_at: null,
          html_url: 'https://github.com/luke-sean-caruana/duotown/pull/4',
        },
      ]),
      getIssueComments: vi.fn().mockResolvedValue([
        {
          user: { login: 'vercel[bot]' },
          body: '| Ready | [Preview](https://duotown-pr4.vercel.app) |',
        },
      ]),
    };

    const payload = {
      context: 'Vercel',
      state: 'success',
      sha: '9999999',
      branches: [{ name: 'feat/gacha' }],
      repository: baseRepo,
      commit: { sha: '9999999', commit: { message: 'Add gacha page' } },
    };

    const skipped = await buildNotification('status', payload, {
      repo: baseRepo.full_name,
      gh: mockGh,
      notifyPreviewBuilds: false,
    });
    expect(skipped).toBeNull();

    const enabled = await buildNotification('status', payload, {
      repo: baseRepo.full_name,
      gh: mockGh,
      notifyPreviewBuilds: true,
    });
    expect(enabled?.embed.title).toBe('Preview Live · PR #4');
    expect(enabled?.embed.url).toBe('https://duotown-pr4.vercel.app');
  });

  it('ignores pending Vercel statuses and non-Vercel statuses', async () => {
    const pending = await buildNotification(
      'status',
      { context: 'Vercel', state: 'pending', repository: baseRepo },
      { repo: baseRepo.full_name }
    );
    const other = await buildNotification(
      'status',
      { context: 'ci/lint', state: 'success', repository: baseRepo },
      { repo: baseRepo.full_name }
    );
    expect(pending).toBeNull();
    expect(other).toBeNull();
  });
});

describe('helpers', () => {
  it('routes webhooks with fallback to DISCORD_WEBHOOK_URL', () => {
    expect(
      resolveWebhookUrl('builds', {
        DISCORD_WEBHOOK_URL: 'https://discord.com/api/webhooks/main',
        DISCORD_BUILDS_WEBHOOK_URL: 'https://discord.com/api/webhooks/builds',
      })
    ).toBe('https://discord.com/api/webhooks/builds');

    expect(
      resolveWebhookUrl('prs', {
        DISCORD_WEBHOOK_URL: 'https://discord.com/api/webhooks/main',
      })
    ).toBe('https://discord.com/api/webhooks/main');
  });

  it('detects PR merge commit subjects and formats compact commit lists', () => {
    expect(looksLikePrMergeCommit('Add hotkeys (#2)')).toBe(true);
    expect(looksLikePrMergeCommit('Merge pull request #5 from foo/bar')).toBe(true);
    expect(looksLikePrMergeCommit('Fix reeling speed')).toBe(false);

    const formatted = formatCommitList(
      [{ id: '1234567890', message: 'Fix reel', author: { username: 'benji' } }],
      'https://github.com/luke-sean-caruana/duotown'
    );
    expect(formatted).toBe(
      '• [`1234567`](https://github.com/luke-sean-caruana/duotown/commit/1234567890) Fix reel'
    );
  });

  it('retries once on Discord 429 rate limits', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ retry_after: 0.01 }),
      })
      .mockResolvedValueOnce({ ok: true, status: 204 });

    const res = await postToDiscord(
      'https://discord.com/api/webhooks/test',
      { embeds: [] },
      { fetchImpl: fetchMock }
    );
    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
