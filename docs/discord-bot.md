# Discord Auto-Poster

Automatically posts **PRs**, **changelogs**, and **new Vercel builds** into your Discord server via GitHub Actions + Discord Webhooks (no hosted bot server needed).

## What Gets Posted

| Event | Trigger | What appears in Discord |
|---|---|---|
| **Pull Requests** | PR opened, reopened, or marked ready for review | PR title, author, branch, diff stats, and cleaned changelog summary (drafts are skipped) |
| **PR Merged + Changelog** | PR merged into `main` | Merged PR title, parsed changelog bullets (verification/boilerplate stripped), diff stats, and PR link |
| **Version Changelogs** | Version tag pushed (`v1.4.0`, etc.) or GitHub Release published | Version diff link (`v1.3.0..v1.4.0`), changelog highlights, and live play link |
| **Direct Push Changelogs** | Commits pushed directly to `main` (skipped automatically for PR merges to avoid duplicates) | Commit list with short SHAs, authors, and compare link |
| **New Build Dropped** | Vercel finishes a Production or Preview deployment (`status` event) | Live `duotown.vercel.app` link (or PR Preview link), version tag, commit, PR highlights, or build failure alert |
| **Manual Test / Announcement** | **Actions → Discord Auto-Poster → Run workflow** | Send a test ping, re-post the latest build, or post a custom announcement |

## Setup (2 Minutes)

1. In Discord, open the channel where you want updates → **Edit Channel** → **Integrations** → **Webhooks** → **New Webhook**.
2. Name it whatever you like (e.g. `Duotown Bot`) and click **Copy Webhook URL**.
3. Add it as a GitHub Actions secret named `DISCORD_WEBHOOK_URL`:
   - In GitHub: **Settings → Secrets and variables → Actions → New repository secret**, OR
   - From the terminal: `gh secret set DISCORD_WEBHOOK_URL`
4. Test it:
   ```bash
   gh workflow run discord-notify.yml -f mode=test
   ```

## Optional Multi-Channel Routing & Settings

If you want PRs, changelogs, and builds in separate channels, add any of these optional GitHub Actions secrets (any unset one falls back to `DISCORD_WEBHOOK_URL`):

- `DISCORD_PRS_WEBHOOK_URL`
- `DISCORD_CHANGELOG_WEBHOOK_URL`
- `DISCORD_BUILDS_WEBHOOK_URL`

Optional GitHub Actions repository variables (**Settings → Secrets and variables → Actions → Variables**):

- `PRODUCTION_URL` — defaults to `https://duotown.vercel.app`
- `DISCORD_BOT_NAME` — defaults to `Duotown Bot`
- `DISCORD_BOT_AVATAR_URL` — custom avatar image URL for the webhook posts
- `DISCORD_NOTIFY_PREVIEW_BUILDS` — set to `true` to also post PR preview builds (defaults to `false`, production only)
- `DISCORD_NOTIFY_CLOSED_PRS` — set to `true` to also post unmerged closed PRs

## Local Dry Run

```bash
npx vitest run scripts/__tests__/discord-notify.test.mjs
```
