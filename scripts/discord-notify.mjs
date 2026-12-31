#!/usr/bin/env node
/**
 * Duotown Discord Auto-Poster (compact, scannable embeds)
 *
 * Posts short Discord embeds via webhook for:
 *  - Pull requests (opened / ready, merged with crisp changelog bullets)
 *  - Changelogs (version tags v*, GitHub releases, direct pushes to main)
 *  - New Vercel builds dropping (production live link; preview optional)
 *  - Manual test / latest-build / announcement dispatches
 *
 * Zero external dependencies (Node 20+ built-in fetch).
 */

import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const COLORS = {
  prOpened: 0x3b82f6, // blue
  prMerged: 0xa855f7, // purple
  prClosed: 0x6b7280, // gray
  changelog: 0xf59e0b, // gold
  pushMain: 0x14b8a6, // teal
  buildProdSuccess: 0x22c55e, // green
  buildPreviewSuccess: 0x06b6d4, // cyan
  buildFailure: 0xef4444, // red
  announcement: 0x6366f1, // indigo
};

export const DEFAULT_PRODUCTION_URL = 'https://duotown.vercel.app';
export const DEFAULT_BOT_NAME = 'Duotown Bot';

/**
 * Truncate text cleanly without breaking mid-word when possible.
 */
export function truncate(text, maxLength = 500) {
  if (!text) return '';
  const str = String(text).trim();
  if (str.length <= maxLength) return str;
  const slice = str.slice(0, Math.max(0, maxLength - 1));
  const lastBreak = Math.max(slice.lastIndexOf('\n'), slice.lastIndexOf(' '));
  const cut = lastBreak > maxLength * 0.65 ? slice.slice(0, lastBreak) : slice;
  return `${cut.trimEnd()}…`;
}

/**
 * Strip HTML comments, verification/test sections, and bot/agent footers from markdown.
 */
function stripBoilerplate(body) {
  if (!body || typeof body !== 'string') return '';

  const cleaned = body
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\r\n/g, '\n');

  const lines = cleaned.split('\n');
  const kept = [];
  let skippingSection = false;

  const stopHeadingPattern =
    /^#{1,4}\s+(verification|testing|test plan|checks|screenshots?|checklist|how to test|ci|deployment)\b/i;
  const anyHeadingPattern = /^#{1,4}\s+/;
  const footerLinePattern =
    /^(created with\b|co-authored-by:|signed-off-by:|🤖\s*generated with\b)/i;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (stopHeadingPattern.test(trimmed)) {
      skippingSection = true;
      continue;
    }
    if (skippingSection && anyHeadingPattern.test(trimmed)) {
      skippingSection = false;
    }
    if (skippingSection) continue;
    if (footerLinePattern.test(trimmed)) continue;
    kept.push(rawLine.trimEnd());
  }

  return kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extract a concise, bullet-first changelog from a PR or release body.
 * Prefers bullet items (capped at maxBullets), otherwise returns a short 1-2 line summary.
 */
export function extractChangelog(
  body,
  { maxBullets = 5, maxLineLength = 120, maxLength = 550 } = {}
) {
  const cleaned = stripBoilerplate(body);
  if (!cleaned) return '';

  const rawBullets = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[-*•]\s+/.test(l))
    .map((l) => l.replace(/^[-*•]\s+/, '').trim())
    .filter(Boolean);

  if (rawBullets.length > 0) {
    const shown = rawBullets
      .slice(0, maxBullets)
      .map((b) => `• ${truncate(b, maxLineLength)}`);
    if (rawBullets.length > maxBullets) {
      shown.push(`• *+${rawBullets.length - maxBullets} more*`);
    }
    return truncate(shown.join('\n'), maxLength);
  }

  // No bullets: split first paragraph into clean bulleted sentences
  const firstPara = cleaned
    .split(/\n\s*\n/)
    .map((p) => p.replace(/^#{1,4}\s+/gm, '').trim())
    .find(Boolean);

  if (!firstPara) return '';
  const sentences = firstPara
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, Math.min(maxBullets, 3));
  return truncate(
    sentences.map((s) => `• ${truncate(s, maxLineLength)}`).join('\n'),
    Math.min(maxLength, 360)
  );
}

/**
 * Extract a single-line summary for opened PRs.
 */
export function extractShortSummary(body, maxLength = 200) {
  const cleaned = stripBoilerplate(body);
  if (!cleaned) return '';

  const bullets = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[-*•]\s+/.test(l))
    .map((l) => l.replace(/^[-*•]\s+/, '').trim())
    .filter(Boolean);

  if (bullets.length > 0) {
    const shown = bullets.slice(0, 2).map((b) => `• ${truncate(b, 90)}`);
    if (bullets.length > 2) shown.push(`• *+${bullets.length - 2} more*`);
    return truncate(shown.join('\n'), maxLength);
  }

  const firstLine = cleaned
    .split('\n')
    .map((l) => l.replace(/^#{1,4}\s+/, '').trim())
    .find(Boolean);

  return truncate(firstLine || '', maxLength);
}

/**
 * Extract the Vercel preview URL from a `vercel[bot]` PR comment.
 */
export function extractVercelPreviewUrl(commentBody) {
  if (!commentBody || typeof commentBody !== 'string') return null;

  const vcMatch = commentBody.match(/\[vc\]:\s*#[^:]+:([A-Za-z0-9+/=]+)/);
  if (vcMatch) {
    try {
      const decoded = Buffer.from(vcMatch[1], 'base64').toString('utf8');
      const data = JSON.parse(decoded);
      const preview = data?.projects?.[0]?.previewUrl;
      if (typeof preview === 'string' && preview.trim()) {
        return preview.startsWith('http') ? preview.trim() : `https://${preview.trim()}`;
      }
    } catch {
      // Fall through to markdown link parsing
    }
  }

  const linkMatch = commentBody.match(/\[Preview\]\((https:\/\/[^)\s]+)\)/i);
  return linkMatch ? linkMatch[1] : null;
}

/**
 * Format a compact list of commits.
 */
export function formatCommitList(commits, repoUrl, maxCommits = 6) {
  if (!Array.isArray(commits) || commits.length === 0) return '';

  const nonMerge = commits.filter((c) => {
    const subject = getCommitSubject(c);
    return !/^Merge branch ['"].+['"] into /i.test(subject);
  });
  const source = nonMerge.length > 0 ? nonMerge : commits;
  const shown = source.slice(0, maxCommits);

  const lines = shown.map((c) => {
    const sha = (c.id || c.sha || '').slice(0, 7);
    const subject = truncate(getCommitSubject(c), 85);
    const commitUrl =
      c.url && c.url.startsWith('https://github.com/')
        ? c.url
        : repoUrl && sha
          ? `${repoUrl}/commit/${c.id || c.sha}`
          : null;
    const shaLabel = commitUrl ? `[\`${sha}\`](${commitUrl})` : `\`${sha}\``;
    return `• ${shaLabel} ${subject}`;
  });

  if (source.length > maxCommits) {
    lines.push(`• *+${source.length - maxCommits} more*`);
  }

  return lines.join('\n');
}

function getCommitSubject(commit) {
  const msg = commit?.message || commit?.commit?.message || '';
  return String(msg).split('\n')[0].trim();
}

/**
 * Detect whether a commit looks like a GitHub PR merge/squash commit.
 */
export function looksLikePrMergeCommit(subject) {
  if (!subject) return false;
  return (
    /^Merge pull request #\d+\b/i.test(subject) || /\(#\d+\)\s*$/.test(subject.trim())
  );
}

/**
 * Strip trailing `(#123)` from a squash-merge commit subject when PR # is already shown.
 */
function cleanSubject(subject) {
  return String(subject || '')
    .replace(/\s*\(#\d+\)\s*$/, '')
    .trim();
}

/**
 * Normalize a GitHub API fetch helper.
 */
export function createGitHubClient({ token, repo, fetchImpl = fetch } = {}) {
  async function api(path) {
    if (!repo) return null;
    const url = path.startsWith('http')
      ? path
      : `https://api.github.com/repos/${repo}${path.startsWith('/') ? path : `/${path}`}`;
    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'duotown-discord-notify',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetchImpl(url, { headers });
    if (!res.ok) return null;
    return res.json();
  }

  return {
    api,
    async getCommitPulls(sha) {
      if (!sha) return [];
      const data = await api(`/commits/${sha}/pulls`);
      return Array.isArray(data) ? data : [];
    },
    async getPrCommits(prNumber) {
      if (!prNumber) return [];
      const data = await api(`/pulls/${prNumber}/commits?per_page=20`);
      return Array.isArray(data) ? data : [];
    },
    async getIssueComments(issueNumber) {
      if (!issueNumber) return [];
      const data = await api(`/issues/${issueNumber}/comments?per_page=20`);
      return Array.isArray(data) ? data : [];
    },
    async getTags() {
      const data = await api('/tags?per_page=20');
      return Array.isArray(data) ? data : [];
    },
    async compare(base, head) {
      if (!base || !head) return null;
      return api(`/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`);
    },
    async getLatestMergedPrs(limit = 5) {
      const data = await api(
        `/pulls?state=closed&sort=updated&direction=desc&per_page=${limit}`
      );
      if (!Array.isArray(data)) return [];
      return data.filter((p) => p.merged_at);
    },
  };
}

async function findPreviewUrlForPr(gh, prNumber) {
  if (!gh || !prNumber) return null;
  const comments = await gh.getIssueComments(prNumber);
  for (let i = comments.length - 1; i >= 0; i -= 1) {
    const c = comments[i];
    if (c?.user?.login === 'vercel[bot]' || (c?.body && c.body.includes('[vc]: #'))) {
      const url = extractVercelPreviewUrl(c.body);
      if (url) return url;
    }
  }
  return null;
}

/**
 * Pick the right webhook URL for a given notification channel.
 */
export function resolveWebhookUrl(channel, env = process.env) {
  const map = {
    prs: env.DISCORD_PRS_WEBHOOK_URL,
    changelog: env.DISCORD_CHANGELOG_WEBHOOK_URL,
    builds: env.DISCORD_BUILDS_WEBHOOK_URL,
  };
  return (map[channel] || env.DISCORD_WEBHOOK_URL || '').trim();
}

function formatPrFooter(pr, isMerged) {
  const parts = [];
  if (pr.user?.login) parts.push(pr.user.login);
  if (typeof pr.additions === 'number' || typeof pr.deletions === 'number') {
    parts.push(`+${pr.additions ?? 0}/-${pr.deletions ?? 0}`);
  }
  if (typeof pr.changed_files === 'number') {
    parts.push(`${pr.changed_files} ${pr.changed_files === 1 ? 'file' : 'files'}`);
  }
  if (isMerged && pr.merged_by?.login && pr.merged_by.login !== pr.user?.login) {
    parts.push(`merged by ${pr.merged_by.login}`);
  }
  return parts.join(' · ');
}

/**
 * Build a compact Discord embed for a `pull_request` event.
 */
export async function buildPullRequestMessage(event, ctx) {
  const action = event?.action;
  const pr = event?.pull_request;
  if (!pr) return null;

  const repoName = event?.repository?.full_name || ctx.repo || 'duotown';
  const repoUrl = event?.repository?.html_url || `https://github.com/${repoName}`;

  if (action === 'opened' && pr.draft) return null;

  const isMerged = action === 'closed' && Boolean(pr.merged);
  const isOpened = action === 'opened' || action === 'reopened' || action === 'ready_for_review';
  const isClosedUnmerged = action === 'closed' && !pr.merged;

  if (isClosedUnmerged && ctx.notifyClosedPrs !== true) return null;
  if (!isMerged && !isOpened && !isClosedUnmerged) return null;

  let description = isMerged
    ? extractChangelog(pr.body, { maxBullets: 6, maxLineLength: 115, maxLength: 750 })
    : '';

  if (!description && isMerged && ctx.gh) {
    const prCommits = await ctx.gh.getPrCommits(pr.number);
    description = formatCommitList(prCommits, repoUrl, 6);
  }

  const title = isMerged
    ? `Patch Notes · #${pr.number} ${truncate(pr.title, 160)}`
    : isClosedUnmerged
      ? `Closed #${pr.number} · ${truncate(pr.title, 180)}`
      : action === 'reopened'
        ? `Reopened #${pr.number} · ${truncate(pr.title, 180)}`
        : `PR #${pr.number} · ${truncate(pr.title, 180)}`;

  const color = isMerged
    ? COLORS.prMerged
    : isClosedUnmerged
      ? COLORS.prClosed
      : COLORS.prOpened;

  const footerText = isMerged
    ? pr.user?.login || ''
    : formatPrFooter(pr, false);

  return {
    channel: isMerged ? 'changelog' : 'prs',
    fallbackChannel: 'prs',
    embed: {
      title,
      url: pr.html_url,
      color,
      ...(description ? { description } : {}),
      ...(footerText ? { footer: { text: footerText } } : {}),
    },
  };
}

/**
 * Build a compact Discord embed for a `push` event (version tags or direct pushes to main).
 */
export async function buildPushMessage(event, ctx) {
  const ref = event?.ref || '';
  if (event?.deleted) return null;

  const repoName = event?.repository?.full_name || ctx.repo || 'duotown';
  const repoUrl = event?.repository?.html_url || `https://github.com/${repoName}`;
  const defaultBranch = event?.repository?.default_branch || 'main';
  const productionUrl = ctx.productionUrl || DEFAULT_PRODUCTION_URL;

  // Case 1: Version tag push (e.g. refs/tags/v1.4.0)
  if (ref.startsWith('refs/tags/')) {
    const tag = ref.slice('refs/tags/'.length);
    if (!/^v?\d+\.\d+/.test(tag)) return null;

    const headSha = event?.after || event?.head_commit?.id;
    let prevTag = null;
    let commits = [];
    let compareUrl = `${repoUrl}/releases/tag/${encodeURIComponent(tag)}`;

    if (ctx.gh) {
      const tags = await ctx.gh.getTags();
      const versionTags = tags.filter((t) => /^v?\d+\.\d+/.test(t.name));
      const idx = versionTags.findIndex((t) => t.name === tag);
      if (idx >= 0 && idx + 1 < versionTags.length) {
        prevTag = versionTags[idx + 1].name;
      } else if (idx === -1 && versionTags.length > 0 && versionTags[0].name !== tag) {
        prevTag = versionTags[0].name;
      }

      if (prevTag) {
        compareUrl = `${repoUrl}/compare/${encodeURIComponent(prevTag)}...${encodeURIComponent(tag)}`;
        const cmp = await ctx.gh.compare(prevTag, tag);
        if (cmp?.commits) commits = cmp.commits;
      }
    }

    let summary = '';
    if (ctx.gh && headSha) {
      const pulls = await ctx.gh.getCommitPulls(headSha);
      const merged = pulls.find((p) => p.merged_at);
      if (merged) {
        summary = extractChangelog(merged.body, {
          maxBullets: 6,
          maxLineLength: 110,
          maxLength: 600,
        });
      }
    }

    if (!summary) {
      summary =
        formatCommitList(commits, repoUrl, 6) ||
        truncate(event?.head_commit?.message || '', 240);
    }

    const links = [`[Play live](${productionUrl})`];
    if (prevTag) links.push(`[Diff \`${prevTag}..${tag}\`](${compareUrl})`);

    const description = [summary, links.join(' · ')].filter(Boolean).join('\n\n');

    return {
      channel: 'changelog',
      embed: {
        title: `Patch Notes · ${tag}`,
        url: compareUrl,
        color: COLORS.changelog,
        description,
      },
    };
  }

  // Case 2: Direct push to main
  if (ref === `refs/heads/${defaultBranch}`) {
    const commits = Array.isArray(event?.commits) ? event.commits : [];
    if (commits.length === 0) return null;

    if (commits.every((c) => looksLikePrMergeCommit(getCommitSubject(c)))) {
      return null;
    }

    if (commits.length === 1 && ctx.gh && event?.after) {
      const pulls = await ctx.gh.getCommitPulls(event.after);
      if (pulls.some((p) => p.merged_at)) return null;
    }

    const compareUrl = event?.compare || `${repoUrl}/commits/${defaultBranch}`;

    return {
      channel: 'changelog',
      embed: {
        title: `Patch Notes · ${defaultBranch}`,
        url: compareUrl,
        color: COLORS.pushMain,
        description: formatCommitList(commits, repoUrl, 6),
        ...(event?.sender?.login ? { footer: { text: event.sender.login } } : {}),
      },
    };
  }

  return null;
}

/**
 * Build a compact Discord embed for a GitHub `release` event.
 */
export async function buildReleaseMessage(event, ctx) {
  if (event?.action !== 'published') return null;
  const release = event?.release;
  if (!release || release.draft) return null;

  const productionUrl = ctx.productionUrl || DEFAULT_PRODUCTION_URL;
  const tag = release.tag_name || 'Release';
  const title =
    release.name && release.name !== tag
      ? `Release ${tag} · ${truncate(release.name, 160)}`
      : `Release ${tag}`;

  const body = extractChangelog(release.body, {
    maxBullets: 6,
    maxLineLength: 110,
    maxLength: 600,
  });

  const description = [body, `[Play live](${productionUrl})`]
    .filter(Boolean)
    .join('\n\n');

  return {
    channel: 'changelog',
    embed: {
      title,
      url: release.html_url,
      color: COLORS.changelog,
      description,
    },
  };
}

/**
 * Build a crisp 2-line Discord embed when a Vercel build drops (via GitHub `status` event).
 * Does NOT repeat PR changelogs already posted on merge.
 */
export async function buildCommitStatusMessage(event, ctx) {
  const context = String(event?.context || '');
  const state = String(event?.state || '').toLowerCase();

  if (!/^vercel\b/i.test(context)) return null;
  if (!['success', 'failure', 'error'].includes(state)) return null;

  const repoName = event?.repository?.full_name || ctx.repo || 'duotown';
  const repoUrl = event?.repository?.html_url || `https://github.com/${repoName}`;
  const defaultBranch = event?.repository?.default_branch || 'main';
  const productionUrl = ctx.productionUrl || DEFAULT_PRODUCTION_URL;

  const branches = Array.isArray(event?.branches) ? event.branches.map((b) => b.name) : [];
  const isProduction = branches.includes(defaultBranch);

  if (!isProduction && ctx.notifyPreviewBuilds !== true) {
    return null;
  }

  const sha = event?.sha || event?.commit?.sha || '';
  const shortSha = sha.slice(0, 7);
  const commitMsg = cleanSubject(getCommitSubject(event?.commit));
  const commitUrl = sha ? `${repoUrl}/commit/${sha}` : repoUrl;

  let linkedPr = null;
  let previewUrl = null;
  let versionTag = null;

  if (ctx.gh && sha) {
    const [pulls, tags] = await Promise.all([
      ctx.gh.getCommitPulls(sha),
      isProduction ? ctx.gh.getTags() : Promise.resolve([]),
    ]);
    linkedPr = pulls.find((p) => p.merged_at) || pulls[0] || null;

    if (isProduction && Array.isArray(tags)) {
      const matchedTag = tags.find((t) => t?.commit?.sha === sha);
      if (matchedTag) versionTag = matchedTag.name;
    }

    if (!isProduction && linkedPr) {
      previewUrl = await findPreviewUrlForPr(ctx.gh, linkedPr.number);
    }
  }

  const isSuccess = state === 'success';
  const liveUrl = isProduction ? productionUrl : previewUrl || event?.target_url || commitUrl;
  const displayHost = liveUrl.replace(/^https?:\/\//, '');

  const title = isSuccess
    ? isProduction
      ? versionTag
        ? `New Build Live · ${versionTag}`
        : 'New Build Live'
      : linkedPr
        ? `Preview Live · PR #${linkedPr.number}`
        : `Preview Live · ${branches[0] || shortSha}`
    : isProduction
      ? 'Build Failed'
      : linkedPr
        ? `Preview Failed · PR #${linkedPr.number}`
        : 'Preview Failed';

  const lines = [];
  if (isSuccess) {
    lines.push(`[${displayHost}](${liveUrl})`);
  } else if (event?.target_url) {
    lines.push(`[View Vercel logs](${event.target_url})`);
  }

  const refBits = [];
  if (linkedPr) refBits.push(`[#${linkedPr.number}](${linkedPr.html_url})`);
  else if (shortSha) refBits.push(`[\`${shortSha}\`](${commitUrl})`);
  const summaryText = truncate(linkedPr?.title || commitMsg, 90);
  if (summaryText) refBits.push(summaryText);
  if (refBits.length > 0) lines.push(refBits.join(' · '));

  return {
    channel: 'builds',
    embed: {
      title,
      url: liveUrl,
      color: isSuccess
        ? isProduction
          ? COLORS.buildProdSuccess
          : COLORS.buildPreviewSuccess
        : COLORS.buildFailure,
      description: lines.join('\n'),
    },
  };
}

/**
 * Fallback handler for `deployment_status` events.
 */
export async function buildDeploymentStatusMessage(event, ctx) {
  const ds = event?.deployment_status;
  const dep = event?.deployment;
  if (!ds || !dep) return null;

  const state = String(ds.state || '').toLowerCase();
  if (!['success', 'failure', 'error'].includes(state)) return null;

  const envName = String(ds.environment || dep.environment || 'Preview');
  const isProduction = /prod/i.test(envName);
  if (!isProduction && ctx.notifyPreviewBuilds !== true) return null;

  const productionUrl = ctx.productionUrl || DEFAULT_PRODUCTION_URL;
  const liveUrl = isProduction
    ? productionUrl
    : ds.environment_url || ds.target_url || productionUrl;
  const isSuccess = state === 'success';

  return {
    channel: 'builds',
    embed: {
      title: isSuccess
        ? isProduction
          ? 'New Build Live'
          : `Preview Live · ${dep.ref || (dep.sha || '').slice(0, 7)}`
        : `${envName} Build Failed`,
      url: liveUrl,
      color: isSuccess
        ? isProduction
          ? COLORS.buildProdSuccess
          : COLORS.buildPreviewSuccess
        : COLORS.buildFailure,
      description: isSuccess
        ? `[${liveUrl.replace(/^https?:\/\//, '')}](${liveUrl})`
        : ds.description || 'Deployment failed.',
    },
  };
}

/**
 * Build a compact Discord embed for manual `workflow_dispatch` triggers.
 */
export async function buildManualDispatchMessage(event, ctx) {
  const inputs = event?.inputs || {};
  const mode = inputs.mode || 'test';
  const repoName = event?.repository?.full_name || ctx.repo || 'duotown';
  const repoUrl = event?.repository?.html_url || `https://github.com/${repoName}`;
  const productionUrl = ctx.productionUrl || DEFAULT_PRODUCTION_URL;

  if (mode === 'latest-build' && ctx.gh) {
    const [latestPrs, tags] = await Promise.all([
      ctx.gh.getLatestMergedPrs(1),
      ctx.gh.getTags(),
    ]);
    const latestPr = latestPrs[0] || null;
    const latestTag = tags.find((t) => /^v?\d+\.\d+/.test(t.name))?.name || null;
    const bullets = latestPr
      ? extractChangelog(latestPr.body, { maxBullets: 4, maxLineLength: 100, maxLength: 400 })
      : '';

    const lines = [`[${productionUrl.replace(/^https?:\/\//, '')}](${productionUrl})`];
    if (bullets) lines.push(bullets);

    return {
      channel: 'builds',
      embed: {
        title: latestTag ? `Latest Build · ${latestTag}` : 'Latest Build Live',
        url: productionUrl,
        color: COLORS.buildProdSuccess,
        description: lines.join('\n\n'),
      },
    };
  }

  if (mode === 'announcement' && inputs.message) {
    return {
      channel: 'changelog',
      embed: {
        title: inputs.title ? truncate(inputs.title, 180) : 'Duotown Update',
        url: productionUrl,
        color: COLORS.announcement,
        description: truncate(inputs.message, 1000),
      },
    };
  }

  return {
    channel: 'builds',
    embed: {
      title: 'Duotown Bot Online',
      url: productionUrl,
      color: COLORS.buildProdSuccess,
      description: `Posting PRs, changelogs, and live builds → [${productionUrl.replace(/^https?:\/\//, '')}](${productionUrl})`,
      footer: { text: repoName },
    },
  };
}

/**
 * Route an incoming GitHub event to the right message builder.
 */
export async function buildNotification(eventName, eventPayload, ctx) {
  switch (eventName) {
    case 'pull_request':
      return buildPullRequestMessage(eventPayload, ctx);
    case 'push':
      return buildPushMessage(eventPayload, ctx);
    case 'release':
      return buildReleaseMessage(eventPayload, ctx);
    case 'status':
      return buildCommitStatusMessage(eventPayload, ctx);
    case 'deployment_status':
      return buildDeploymentStatusMessage(eventPayload, ctx);
    case 'workflow_dispatch':
      return buildManualDispatchMessage(eventPayload, ctx);
    default:
      return null;
  }
}

/**
 * Sanitize a Discord embed so it always obeys Discord API limits.
 */
export function sanitizeEmbed(embed) {
  if (!embed || typeof embed !== 'object') return embed;
  const out = { ...embed };
  if (out.title) out.title = truncate(out.title, 250);
  if (out.description) out.description = truncate(out.description, 4000);
  if (out.url && !/^https?:\/\//i.test(out.url)) delete out.url;
  if (out.author) {
    const a = { ...out.author };
    if (!a.name) {
      delete out.author;
    } else {
      a.name = truncate(a.name, 250);
      if (!a.url || !/^https?:\/\//i.test(a.url)) delete a.url;
      if (!a.icon_url || !/^https?:\/\//i.test(a.icon_url)) delete a.icon_url;
      out.author = a;
    }
  }
  if (Array.isArray(out.fields)) {
    out.fields = out.fields
      .filter((f) => f && f.name && f.value && String(f.value).trim())
      .slice(0, 25)
      .map((f) => ({
        name: truncate(f.name, 250),
        value: truncate(f.value, 1000),
        inline: Boolean(f.inline),
      }));
  }
  return out;
}

/**
 * POST the embed payload to a Discord webhook with 429 retry handling.
 */
export async function postToDiscord(webhookUrl, payload, { fetchImpl = fetch } = {}) {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const res = await fetchImpl(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      return { ok: true, status: res.status };
    }

    if (res.status === 429 && attempt < maxAttempts) {
      let retryMs = 1500;
      try {
        const body = await res.json();
        if (typeof body?.retry_after === 'number') {
          retryMs = Math.ceil(body.retry_after * 1000) + 200;
        }
      } catch {
        // use default retry delay
      }
      await new Promise((r) => setTimeout(r, Math.min(retryMs, 10000)));
      continue;
    }

    const errText = await res.text().catch(() => '');
    throw new Error(`Discord webhook failed (${res.status}): ${errText.slice(0, 300)}`);
  }
}

async function main() {
  const env = process.env;
  const dryRun =
    process.argv.includes('--dry-run') ||
    env.DISCORD_DRY_RUN === '1' ||
    env.DISCORD_DRY_RUN === 'true';

  const eventName = env.GITHUB_EVENT_NAME || '';
  const eventPath = env.GITHUB_EVENT_PATH || '';

  if (!eventName || !eventPath) {
    console.error(
      'Missing GITHUB_EVENT_NAME or GITHUB_EVENT_PATH. Run inside GitHub Actions or pass them locally with --dry-run.'
    );
    process.exit(1);
  }

  const eventPayload = JSON.parse(fs.readFileSync(eventPath, 'utf8'));
  const repo = env.GITHUB_REPOSITORY || eventPayload?.repository?.full_name || '';
  const gh = createGitHubClient({ token: env.GITHUB_TOKEN, repo });

  const ctx = {
    repo,
    gh,
    productionUrl: (env.PRODUCTION_URL || DEFAULT_PRODUCTION_URL).replace(/\/$/, ''),
    notifyPreviewBuilds: env.DISCORD_NOTIFY_PREVIEW_BUILDS === 'true',
    notifyClosedPrs: env.DISCORD_NOTIFY_CLOSED_PRS === 'true',
  };

  const result = await buildNotification(eventName, eventPayload, ctx);
  if (!result) {
    console.log(`Skipped notification for event "${eventName}" (no post needed).`);
    return;
  }

  const webhookPayload = {
    username: env.DISCORD_BOT_NAME || DEFAULT_BOT_NAME,
    ...(env.DISCORD_BOT_AVATAR_URL ? { avatar_url: env.DISCORD_BOT_AVATAR_URL } : {}),
    embeds: [sanitizeEmbed(result.embed)],
  };

  if (dryRun) {
    console.log(
      JSON.stringify({ channel: result.channel, payload: webhookPayload }, null, 2)
    );
    return;
  }

  const webhookUrl =
    resolveWebhookUrl(result.channel, env) ||
    (result.fallbackChannel ? resolveWebhookUrl(result.fallbackChannel, env) : '');

  if (!webhookUrl) {
    console.log(
      `::warning::Discord webhook secret not configured (expected DISCORD_WEBHOOK_URL). Skipping "${eventName}" notification.`
    );
    return;
  }

  await postToDiscord(webhookUrl, webhookPayload);
  console.log(`Posted "${result.embed.title}" to Discord (${result.channel}).`);
}

const isMain =
  process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1]);
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
