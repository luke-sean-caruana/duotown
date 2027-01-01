# Fishing Lab

Eight small, unrelated attempts at a fun fishing mechanic. No days, score or story.

Open `index.html` in a browser. There is nothing to install or build.

- Number keys or the menu open an attempt
- Esc goes back to the menu, R restarts
- Everything else is the mouse (Space also works as the mouse button)

Each attempt is one file in `games/`. `engine.js` holds the shared loop, input, sound and fish drawing.
To add another, copy a file in `games/`, then add its script tag to `index.html`. The menu picks it up.
