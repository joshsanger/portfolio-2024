# Joshua Sanger — Portfolio (Remix 3)

Personal portfolio built with **Remix 3** (`remix@^3.4.0`), featuring a custom interactive **Living ASCII Solar Tide** WebGL2 hero (adapted from `living-ascii` / Afterglow) with Canvas 2D fallback, ASCII word-scramble navigation, and Web Animations slice-glitch interactions.

## Commands

```sh
npm install
npm run hmr        # live server + browser component HMR (port 3000)
npm run dev        # node --watch server (port 3000)
npm run start      # production server (no build step required)
npm test           # run Remix tests
npm run typecheck  # TypeScript check
```

## Notes

- Run `curl http://localhost:3000` for the terminal ANSI banner easter egg.
- Click/tap anywhere on the hero canvas to send an expanding ASCII wave pulse across the 3D tide, and move the cursor for subtle parallax.
- Respects `prefers-reduced-motion: reduce`.
