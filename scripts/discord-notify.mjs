#!/usr/bin/env node
/**
 * Duotown Discord Auto-Poster
 *
 * Posts clean Discord embeds via webhook for:
 *  - Pull requests (opened, ready for review, merged) with parsed changelogs
 *  - Changelogs (version tags v*, GitHub releases, and direct pushes to main)
 *  - New builds dropping on Vercel (production & preview commit statuses / deployments)
 *  - Manual test / latest-build / latest-changelog / announcement dispatches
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
export function truncate(text, maxLength = 1800) {
  if (!text) return '';
  const str = String(text).trim();
  if (str.length <= maxLength) return str;
  const slice = str.slice(0, Math.max(0, maxLength - 1));
  const lastBreak = Math.max(slice.lastIndexOf('\n'), slice.lastIndexOf(' '));
  const cut = lastBreak > maxLength * 0.65 ? slice.slice(0, lastBreak) : slice;
  return `${cut.trimEnd()}…`;
}

/**
 * Extract the player/team-facing changelog from a PR or release body.
 * Strips HTML comments, verification/test checklists, and bot/agent footers.
 */
export function extractChangelog(body, maxLength = 1800) {
  if (!body || typeof body !== 'string') return '';

  // Remove HTML comments
  let cleaned = body.replace(/<!--[\s\S]*?-->/g, '');
  // Normalize CRLF
  cleaned = cleaned.replace(/\r\n/g, '\n');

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
      // Resume if another non-verification heading appears after it
      skippingSection = false;
    }
    if (skippingSection) continue;
    if (footerLinePattern.test(trimmed)) continue;

    kept.push(rawLine.trimEnd());
  }

  const collapsed = kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return truncate(collapsed, maxLength);
}

/**
 * Extract the Vercel preview URL from a `vercel[bot]` PR comment.
 * Checks both the structured `[vc]: #<sig>:<base64>` JSON payload and the markdown `[Preview](url)` link.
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
  if (linkMatch) {
    return linkMatch[1];
  }

  return null;
}

/**
 * Format a list of commits into Discord markdown bullets.
 */
export function formatCommitList(commits, repoUrl, maxCommits = 12) {
  if (!Array.isArray(commits) || commits.length === 0) return '';

  const nonMerge = commits.filter((c) => {
    const subject = getCommitSubject(c);
    return !/^Merge branch ['"].+['"] into /i.test(subject);
  });
  const source = nonMerge.length > 0 ? nonMerge : commits;
  const shown = source.slice(0, maxCommits);

  const lines = shown.map((c) => {
    const sha = (c.id || c.sha || '').slice(0, 7);
    const subject = truncate(getCommitSubject(c), 110);
    const author =
      c.author?.username ||
      c.author?.login ||
      c.author?.name ||
      c.commit?.author?.name ||
      'unknown';
    const commitUrl =
      c.url && c.url.startsWith('https://github.com/')
        ? c.url
        : repoUrl && sha
          ? `${repoUrl}/commit/${c.id || c.sha}`
          : null;
    const shaLabel = commitUrl ? `[\`${sha}\`](${commitUrl})` : `\`${sha}\``;
    return `• ${shaLabel} ${subject} *(${author})*`;
  });

  if (source.length > maxCommits) {
    lines.push(`• *…and ${source.length - maxCommits} more commits*`);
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
      const data = await api(`/pulls/${prNumber}/commits?per_page=30`);
      return Array.isArray(data) ? data : [];
    },
    async getIssueComments(issueNumber) {
      if (!issueNumber) return [];
      const data = await api(`/issues/${issueNumber}/comments?per_page=30`);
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
    async getCommit(sha) {
      if (!sha) return null;
      return api(`/commits/${sha}`);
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

/**
 * Find the Vercel preview URL for a given PR number by checking vercel[bot] comments.
 */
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

/**
 * Build a Discord webhook payload for a `pull_request` event.
 */
export async function buildPullRequestMessage(event, ctx) {
  const action = event?.action;
  const pr = event?.pull_request;
  if (!pr) return null;

  const repoName = event?.repository?.full_name || ctx.repo || 'duotown';
  const repoUrl = event?.repository?.html_url || `https://github.com/${repoName}`;

  if (action === 'opened' && pr.draft) {
    return null; // Wait for ready_for_review so drafts don't spam
  }

  const isMerged = action === 'closed' && Boolean(pr.merged);
  const isOpened = action === 'opened' || action === 'reopened' || action === 'ready_for_review';
  const isClosedUnmerged = action === 'closed' && !pr.merged;

  if (isClosedUnmerged && ctx.notifyClosedPrs !== true) {
    return null;
  }
  if (!isMerged && !isOpened && !isClosedUnmerged) {
    return null;
  }

  let description = extractChangelog(pr.body, 1800);
  if (!description && ctx.gh) {
    const prCommits = await ctx.gh.getPrCommits(pr.number);
    const list = formatCommitList(prCommits, repoUrl, 8);
    if (list) description = list;
  }

  const baseRef = pr.base?.ref || 'main';
  const headRef = pr.head?.ref || 'branch';
  const statsParts = [];
  if (typeof pr.additions === 'number' || typeof pr.deletions === 'number') {
    statsParts.push(`+${pr.additions ?? 0} / -${pr.deletions ?? 0}`);
  }
  if (typeof pr.changed_files === 'number') {
    statsParts.push(`${pr.changed_files} ${pr.changed_files === 1 ? 'file' : 'files'}`);
  }
  if (typeof pr.commits === 'number') {
    statsParts.push(`${pr.commits} ${pr.commits === 1 ? 'commit' : 'commits'}`);
  }

  const fields = [
    { name: 'Branch', value: `\`${headRef}\` → \`${baseRef}\``, inline: true },
  ];
  if (statsParts.length > 0) {
    fields.push({ name: 'Diff', value: statsParts.join(' · '), inline: true });
  }
  if (isMerged && pr.merged_by?.login && pr.merged_by.login !== pr.user?.login) {
    fields.push({ name: 'Merged by', value: pr.merged_by.login, inline: true });
  }
  if (Array.isArray(pr.labels) && pr.labels.length > 0) {
    fields.push({
      name: 'Labels',
      value: pr.labels.map((l) => `\`${l.name}\``).join(' '),
      inline: true,
    });
  }

  const prefix = isMerged
    ? 'PR Merged'
    : isClosedUnmerged
      ? 'PR Closed'
      : action === 'reopened'
        ? 'PR Reopened'
        : 'New PR';

  const color = isMerged
    ? COLORS.prMerged
    : isClosedUnmerged
      ? COLORS.prClosed
      : COLORS.prOpened;

  const embed = {
    title: `${prefix} #${pr.number}: ${truncate(pr.title, 200)}`,
    url: pr.html_url,
    color,
    description: description || '*No description provided.*',
    author: pr.user
      ? {
          name: pr.user.login,
          url: pr.user.html_url,
          icon_url: pr.user.avatar_url,
        }
      : undefined,
    fields,
    footer: { text: `${repoName} · Pull Request` },
    timestamp: pr.merged_at || pr.updated_at || new Date().toISOString(),
  };

  return {
    channel: isMerged ? 'changelog' : 'prs',
    fallbackChannel: 'prs',
    embed,
  };
}

/**
 * Build a Discord webhook payload for a `push` event (version tags or direct pushes to main).
 */
export async function buildPushMessage(event, ctx) {
  const ref = event?.ref || '';
  if (event?.deleted) return null;

  const repoName = event?.repository?.full_name || ctx.repo || 'duotown';
  const repoUrl = event?.repository?.html_url || `https://github.com/${repoName}`;
  const defaultBranch = event?.repository?.default_branch || 'main';
  const productionUrl = ctx.productionUrl || DEFAULT_PRODUCTION_URL;

  // Case 1: Version tag push (e.g. refs/tags/v1.4.0) -> Changelog drop!
  if (ref.startsWith('refs/tags/')) {
    const tag = ref.slice('refs/tags/'.length);
    if (!/^v?\d+\.\d+/.test(tag)) {
      return null; // Ignore non-version tags
    }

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

    // Try to pull rich changelog bullets from merged PRs associated with the head commit
    let prChangelog = '';
    let linkedPr = null;
    if (ctx.gh && headSha) {
      const pulls = await ctx.gh.getCommitPulls(headSha);
      const merged = pulls.find((p) => p.merged_at);
      if (merged) {
        linkedPr = merged;
        prChangelog = extractChangelog(merged.body, 1400);
      }
    }

    const commitBullets = formatCommitList(commits, repoUrl, 10);
    const sections = [];
    if (prChangelog) {
      sections.push(prChangelog);
    } else if (commitBullets) {
      sections.push(commitBullets);
    } else if (event?.head_commit?.message) {
      sections.push(truncate(event.head_commit.message, 1400));
    } else {
      sections.push(`Tagged \`${tag}\` on \`${defaultBranch}\`.`);
    }

    const fields = [
      { name: 'Play Live', value: `[${productionUrl.replace(/^https?:\/\//, '')}](${productionUrl})`, inline: true },
    ];
    if (prevTag) {
      fields.push({ name: 'Diff', value: `[\`${prevTag}..${tag}\`](${compareUrl})`, inline: true });
    }
    if (linkedPr) {
      fields.push({
        name: 'Pull Request',
        value: `[#${linkedPr.number} ${truncate(linkedPr.title, 60)}](${linkedPr.html_url})`,
        inline: false,
      });
    }

    const embed = {
      title: `Changelog — ${tag}`,
      url: compareUrl,
      color: COLORS.changelog,
      description: truncate(sections.join('\n\n'), 1900),
      author: event?.sender
        ? {
            name: event.sender.login,
            url: event.sender.html_url,
            icon_url: event.sender.avatar_url,
          }
        : undefined,
      fields,
      footer: { text: `${repoName} · Version Changelog` },
      timestamp: event?.head_commit?.timestamp || new Date().toISOString(),
    };

    return { channel: 'changelog', embed };
  }

  // Case 2: Direct push to default branch (main)
  if (ref === `refs/heads/${defaultBranch}`) {
    const commits = Array.isArray(event?.commits) ? event.commits : [];
    if (commits.length === 0) return null;

    // Deduplicate against PR merges: if every commit is a PR merge/squash commit,
    // the `pull_request` (merged) handler already posted a richer PR changelog!
    const allLookLikePrMerges = commits.every((c) =>
      looksLikePrMergeCommit(getCommitSubject(c))
    );
    if (allLookLikePrMerges) {
      return null;
    }

    // Also check GitHub API for single-commit pushes that came from a merged PR without `(#N)` in subject
    if (commits.length === 1 && ctx.gh && event?.after) {
      const pulls = await ctx.gh.getCommitPulls(event.after);
      if (pulls.some((p) => p.merged_at)) {
        return null;
      }
    }

    const list = formatCommitList(commits, repoUrl, 12);
    const compareUrl = event?.compare || `${repoUrl}/commits/${defaultBranch}`;

    const embed = {
      title: `Changelog — ${commits.length} ${commits.length === 1 ? 'commit' : 'commits'} pushed to \`${defaultBranch}\``,
      url: compareUrl,
      color: COLORS.pushMain,
      description: list,
      author: event?.sender
        ? {
            name: event.sender.login,
            url: event.sender.html_url,
            icon_url: event.sender.avatar_url,
          }
        : undefined,
      fields: [
        { name: 'Compare', value: `[View diff on GitHub](${compareUrl})`, inline: true },
      ],
      footer: { text: `${repoName} · Push to ${defaultBranch}` },
      timestamp: event?.head_commit?.timestamp || new Date().toISOString(),
    };

    return { channel: 'changelog', embed };
  }

  return null;
}

/**
 * Build a Discord webhook payload for a GitHub `release` event.
 */
export async function buildReleaseMessage(event, ctx) {
  if (event?.action !== 'published') return null;
  const release = event?.release;
  if (!release || release.draft) return null;

  const repoName = event?.repository?.full_name || ctx.repo || 'duotown';
  const productionUrl = ctx.productionUrl || DEFAULT_PRODUCTION_URL;
  const tag = release.tag_name || 'Release';
  const title =
    release.name && release.name !== tag
      ? `Release ${tag}: ${truncate(release.name, 180)}`
      : `Release ${tag}`;

  const body = extractChangelog(release.body, 1800) || `New release \`${tag}\` published.`;

  const embed = {
    title,
    url: release.html_url,
    color: COLORS.changelog,
    description: body,
    author: release.author
      ? {
          name: release.author.login,
          url: release.author.html_url,
          icon_url: release.author.avatar_url,
        }
      : undefined,
    fields: [
      {
        name: 'Play Live',
        value: `[${productionUrl.replace(/^https?:\/\//, '')}](${productionUrl})`,
        inline: true,
      },
      { name: 'Tag', value: `\`${tag}\``, inline: true },
    ],
    footer: { text: `${repoName} · GitHub Release` },
    timestamp: release.published_at || new Date().toISOString(),
  };

  return { channel: 'changelog', embed };
}

/**
 * Build a Discord webhook payload when a new Vercel build drops (via GitHub `status` event).
 */
export async function buildCommitStatusMessage(event, ctx) {
  const context = String(event?.context || '');
  const state = String(event?.state || '').toLowerCase();

  // Only react to Vercel build statuses in terminal states
  if (!/^vercel\b/i.test(context)) return null;
  if (!['success', 'failure', 'error'].includes(state)) return null;

  const repoName = event?.repository?.full_name || ctx.repo || 'duotown';
  const repoUrl = event?.repository?.html_url || `https://github.com/${repoName}`;
  const defaultBranch = event?.repository?.default_branch || 'main';
  const productionUrl = ctx.productionUrl || DEFAULT_PRODUCTION_URL;

  const branches = Array.isArray(event?.branches) ? event.branches.map((b) => b.name) : [];
  const isProduction = branches.includes(defaultBranch);

  if (!isProduction && ctx.notifyPreviewBuilds === false) {
    return null;
  }

  const sha = event?.sha || event?.commit?.sha || '';
  const shortSha = sha.slice(0, 7);
  const commitMsg = getCommitSubject(event?.commit);
  const commitUrl = sha ? `${repoUrl}/commit/${sha}` : repoUrl;
  const author =
    event?.commit?.author?.login ||
    event?.commit?.commit?.author?.name ||
    event?.sender?.login ||
    'unknown';
  const authorAvatar = event?.commit?.author?.avatar_url || event?.sender?.avatar_url;
  const authorUrl = event?.commit?.author?.html_url || event?.sender?.html_url;

  // Enrich with linked PR, preview URL, and matching version tag if available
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

  let title;
  if (isSuccess) {
    if (isProduction) {
      title = versionTag
        ? `New Build Dropped — ${versionTag} is Live!`
        : 'New Production Build Dropped!';
    } else if (linkedPr) {
      title = `Preview Build Ready — PR #${linkedPr.number}`;
    } else {
      title = `Preview Build Ready (\`${branches[0] || shortSha}\`)`;
    }
  } else {
    title = isProduction
      ? 'Production Build Failed'
      : linkedPr
        ? `Preview Build Failed — PR #${linkedPr.number}`
        : 'Preview Build Failed';
  }

  const descParts = [];
  if (commitMsg) {
    descParts.push(`**${truncate(commitMsg, 160)}**`);
  }
  if (isSuccess && isProduction && linkedPr?.body) {
    const highlights = extractChangelog(linkedPr.body, 600);
    if (highlights) {
      descParts.push(highlights);
    }
  } else if (!isSuccess && event?.description) {
    descParts.push(`Status: ${event.description}`);
  }

  const fields = [];
  if (isSuccess) {
    fields.push({
      name: isProduction ? 'Play Live' : 'Preview Link',
      value: `[${liveUrl.replace(/^https?:\/\//, '')}](${liveUrl})`,
      inline: true,
    });
  }
  fields.push({
    name: 'Commit',
    value: `[\`${shortSha}\`](${commitUrl})`,
    inline: true,
  });
  if (branches.length > 0) {
    fields.push({
      name: 'Branch',
      value: `\`${isProduction ? defaultBranch : branches[0]}\``,
      inline: true,
    });
  }
  if (linkedPr) {
    fields.push({
      name: 'Pull Request',
      value: `[#${linkedPr.number} ${truncate(linkedPr.title, 70)}](${linkedPr.html_url})`,
      inline: false,
    });
  }
  if (event?.target_url && event.target_url !== liveUrl) {
    fields.push({
      name: 'Vercel Logs',
      value: `[Inspect deployment](${event.target_url})`,
      inline: true,
    });
  }

  const embed = {
    title,
    url: liveUrl,
    color: isSuccess
      ? isProduction
        ? COLORS.buildProdSuccess
        : COLORS.buildPreviewSuccess
      : COLORS.buildFailure,
    description: descParts.join('\n\n') || event?.description || undefined,
    author: {
      name: author,
      url: authorUrl,
      icon_url: authorAvatar,
    },
    fields,
    footer: {
      text: `${repoName} · ${isProduction ? 'Production Build' : 'Preview Build'}`,
    },
    timestamp: event?.updated_at || new Date().toISOString(),
  };

  return { channel: 'builds', embed };
}

/**
 * Build a Discord webhook payload for `deployment_status` (fallback if Vercel enables Deployments API).
 */
export async function buildDeploymentStatusMessage(event, ctx) {
  const ds = event?.deployment_status;
  const dep = event?.deployment;
  if (!ds || !dep) return null;

  const state = String(ds.state || '').toLowerCase();
  if (!['success', 'failure', 'error'].includes(state)) return null;

  const envName = String(ds.environment || dep.environment || 'Preview');
  const isProduction = /prod/i.test(envName);
  if (!isProduction && ctx.notifyPreviewBuilds === false) return null;

  const repoName = event?.repository?.full_name || ctx.repo || 'duotown';
  const repoUrl = event?.repository?.html_url || `https://github.com/${repoName}`;
  const productionUrl = ctx.productionUrl || DEFAULT_PRODUCTION_URL;
  const liveUrl = isProduction
    ? productionUrl
    : ds.environment_url || ds.target_url || repoUrl;

  const sha = dep.sha || '';
  const shortSha = sha.slice(0, 7);
  const isSuccess = state === 'success';

  const embed = {
    title: isSuccess
      ? isProduction
        ? 'New Production Build Dropped!'
        : `Preview Build Ready (\`${dep.ref || shortSha}\`)`
      : `${envName} Build Failed`,
    url: liveUrl,
    color: isSuccess
      ? isProduction
        ? COLORS.buildProdSuccess
        : COLORS.buildPreviewSuccess
      : COLORS.buildFailure,
    description: ds.description || undefined,
    fields: [
      ...(isSuccess
        ? [
            {
              name: isProduction ? 'Play Live' : 'Preview Link',
              value: `[${liveUrl.replace(/^https?:\/\//, '')}](${liveUrl})`,
              inline: true,
            },
          ]
        : []),
      ...(shortSha
        ? [
            {
              name: 'Commit',
              value: `[\`${shortSha}\`](${repoUrl}/commit/${sha})`,
              inline: true,
            },
          ]
        : []),
    ],
    footer: { text: `${repoName} · ${envName} Deployment` },
    timestamp: ds.updated_at || new Date().toISOString(),
  };

  return { channel: 'builds', embed };
}

/**
 * Build a Discord webhook payload for manual `workflow_dispatch` triggers.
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
    const description = latestPr
      ? extractChangelog(latestPr.body, 1400)
      : 'Latest production build is live!';

    return {
      channel: 'builds',
      embed: {
        title: latestTag
          ? `Latest Build Live — ${latestTag}`
          : 'Latest Production Build Live!',
        url: productionUrl,
        color: COLORS.buildProdSuccess,
        description,
        fields: [
          {
            name: 'Play Live',
            value: `[${productionUrl.replace(/^https?:\/\//, '')}](${productionUrl})`,
            inline: true,
          },
          ...(latestPr
            ? [
                {
                  name: 'Latest PR',
                  value: `[#${latestPr.number} ${truncate(latestPr.title, 70)}](${latestPr.html_url})`,
                  inline: false,
                },
              ]
            : []),
        ],
        footer: { text: `${repoName} · Build Announcement` },
        timestamp: new Date().toISOString(),
      },
    };
  }

  if (mode === 'announcement' && inputs.message) {
    return {
      channel: 'changelog',
      embed: {
        title: inputs.title ? truncate(inputs.title, 200) : 'Duotown Update',
        url: productionUrl,
        color: COLORS.announcement,
        description: truncate(inputs.message, 2000),
        footer: { text: `${repoName} · Announcement` },
        timestamp: new Date().toISOString(),
      },
    };
  }

  // Default: test ping
  return {
    channel: 'builds',
    embed: {
      title: 'Duotown Discord Bot is Online!',
      url: repoUrl,
      color: COLORS.buildProdSuccess,
      description: [
        'Auto-posting is wired up for **Duotown / BAITRO**:',
        '• **Pull Requests** — new PRs and merged PR changelogs',
        '• **Changelogs** — version tags (`v*`), GitHub releases, and direct pushes to `main`',
        '• **New Builds** — live Vercel production & preview builds as soon as they finish',
      ].join('\n'),
      fields: [
        {
          name: 'Play Live',
          value: `[${productionUrl.replace(/^https?:\/\//, '')}](${productionUrl})`,
          inline: true,
        },
        { name: 'Repository', value: `[${repoName}](${repoUrl})`, inline: true },
      ],
      footer: { text: `${repoName} · Webhook Test` },
      timestamp: new Date().toISOString(),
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
 * Sanitize a Discord embed so it always obeys Discord API limits (no empty field values or invalid URLs).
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
    notifyPreviewBuilds: env.DISCORD_NOTIFY_PREVIEW_BUILDS !== 'false',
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
