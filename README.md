# Echo-Draft

A time-loop puzzle game for Reddit. Every loop you survive becomes an ally — your past selves replay your exact movement as echoes, and the only way out is to command them.

> Every loop leaves an echo.

## How it works

Each chamber runs on a fixed loop timer. Whatever path you walk is recorded, and when the loop resets, that recording replays as a translucent **echo**. Rooms must be cleared within a strict **loop limit** — finish under par for bonus points, dawdle and you fail.

Echoes aren't just ghosts — they're tools:

- Stand on a switch pad on Loop 1 and your echo holds it down on Loop 2 while you slip through the exit.
- Line up multiple echoes on twin pads, or use one as a decoy to trigger timed lasers on schedule.
- Orbs, teleporters, drifting bots, water hazards, echo gates, and ordered switch sequences keep every chamber distinct.

## Game modes

- **Adventure** — a 12-chamber campaign that introduces mechanics one at a time, with a roguelike **modifier draft** between chambers (Chrono-dash, Twin Resonance, Phase Swap, Ghost Step…).
- **Daily** — one seeded chamber per day, identical for everyone, with community leaderboards.
- **Tutorial** — 9 guided lessons. Each lesson opens with instructions and an **autoplay demo** where the game solves the chamber itself while real echoes record and replay — watch the mechanic work, then try it yourself.
- **Build Your Own** — a drag-and-drop level editor. Place switches, walls, lasers, teleporters, bots, orbs, exits, and echo gates; tune the loop limit; test instantly; publish to the **Community Vault**.
- **Community Vault** — browse levels created by players, sorted by newest or most played. Authors can delete their own levels.

## Controls

- **Arrow keys** (default) or **WASD** to move — changeable in settings
- **P / Esc / ⚙** — pause menu
- **R** — skip to the next loop (outside demo mode)
- **M** — mute
- Touch controls on mobile

Settings (control scheme, SFX/music volume) persist in `localStorage`.

## Tech stack

- **Frontend**: [Phaser 4](https://phaser.io/) + [Vite](https://vite.dev/) + TypeScript, running inside Reddit's embedded webview
- **Backend**: [Hono](https://hono.dev/) on [Reddit Devvit](https://developers.reddit.com/) serverless runtime
- **Database**: Redis (daily scores, leaderboards, custom levels)
- **Audio**: Web Audio API (synthesized SFX) + file-based background music playlist in `public/music/`

## Project layout

```
src/
  client/            # Phaser game (runs in the Reddit iframe)
    scenes/          # Boot, Preloader, MainMenu, EchoSliceScene, editor, browser, etc.
    audio/           # bgMusic playlist player + synthSfx
    settings.ts      # controls/volume persistence
    splash.*         # inline feed view (tap to play)
  server/            # Hono routes: /api (daily), /api/levels (UGC), /internal (menu/forms)
  shared/            # room types, chamber definitions, tutorial lessons, scoring
```

## Development

Requires Node.js 24+.

```bash
npm install
npm run dev          # devvit playtest — live preview on Reddit
npm run build        # vite build
npm run test:types   # TypeScript check
npm run lint         # ESLint
npm run deploy       # type-check + lint + upload new version
npm run launch       # deploy + publish for review
```

## Credits

Built with the [Phaser](https://github.com/phaserjs/template-vite-ts) Vite + TypeScript template and [Reddit Devvit](https://developers.reddit.com/).
