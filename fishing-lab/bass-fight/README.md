# Bass Fight

A playable prototype of casting, hooking and fighting one bass. Open `index.html`.

- **Cast:** hold Space or the left mouse button to pull back, let go to throw. Longer goes further. Aim with the mouse or A/D. A quick click throws to that spot. Press again in the air to drop it short.
- **Tempt:** A/D drags the bait. Ignore nibbles; click when it bites. R or right click reels in.
- **Fight:** lean the way the arrows point with A/D or the mouse, and click or press Space to reel. A full bar lands it, an empty bar loses it.

Files:

- `paint.js`: the pixel canvas, camera, sea, splashes and sound.
- `bass.js`: the fish, a body on a bendable spine that is redrawn as a flat sprite for each pose.
- `fight.js`: the game. `CAST` is the throw, `MOVES` is what the fish does on the line, and `GAIN` and `DRAIN` set how hard it is.

256 pixels wide is the default; `index.html?width=320` is finer.

`index.html?still` stops the clock, so frames can be stepped with `step(1 / 120)` and `draw()`.
