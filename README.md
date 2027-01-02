# Duotown

A two-person game jam project.

Luke Sean Caruana is a gay

## Team

- Benji Mitchell: Gigachad
- Luke Caruana: Resident Bug Author

## Baitroo

A small pixel-art fishing game about a debt. You have one week, Monday to Sunday. Each morning you wake in your grandfather's shack and sail from its jetty. Pick one water, spend your bait on fish, then pay Harbormaster Vane at dusk. What is left buys tackle that lasts the run, and then it is home to bed. Miss one payment and it grows; miss two and you lose the boat.

- `src/run`: the week, with no browser code. `run.ts` holds the payments and moves between daybreak, the shack, story, chart, sea, dusk, event and shop; `tackle.ts`, `events.ts` and `story.ts` are the content, mostly from the v2 campaign. `journal.ts` has a page for each fish: common fish come written, and the rest are written up when the run that landed them ends.
- `src/fishing`: the rules of a day on the water, with no browser code. `game.ts` is the loop, `casting.ts` the throw, `swimming.ts` how each fish moves, `tempt.ts` the bite, `reelPhysics.ts` the fight, `fish.ts` and `waters.ts` the data.
- `src/art` and `src/audio`: canvas scenes, sprites and synthesized sound. `art/scene` is the 3D sea, angler and bass, from the Bass Fight prototype.
- `src/art/shack`: the shack's rooms, each painted for morning and evening. `rooms.ts` says how they join up. The pictures are baked from small 3D models, so change `scripts/paint-shack` and run `node scripts/paint-shack/bake.mjs` rather than editing them.
- `src/ui`: the React screens.

### Run Locally

```bash
npm install
npm run dev
```

### Build & Test

```bash
npx tsc --noEmit
npm test
npm run build
```

### Live Build & Discord Auto-Updates

- **Play live:** https://duotown.vercel.app
- **Discord notifications:** PRs, changelogs, and Vercel production/preview build drops are posted automatically via GitHub Actions — see [`docs/discord-bot.md`](docs/discord-bot.md).
