# ♞ Chess Review

A chess.com-style **Game Review** web app powered by the real **Stockfish 19** engine, running entirely in your browser via WebAssembly. Paste a PGN, enter a FEN, drop in a board screenshot, or import from **Chess.com** / **Lichess** — get accuracy scores, move classifications, opening names, engine lines and coach feedback.

🔗 **Live demo:** https://chess-review-ravnoor.vercel.app/

## Features

- **Game review** — accuracy for both players, move classifications (Brilliant `!!` … Blunder `??`), eval bar & graph, best-move arrows, explorable variations
- **Openings** — ECO codes and names from a built-in book
- **Coach & Retry mode** — plain-language mistake explanations; retry the position yourself
- **Import anywhere** — PGN, FEN, Chess.com usernames, Chess.com and Lichess game links, share links, and screenshot-to-FEN board recognition (on-device)
- **Themes** — 34 boards, 36 piece sets, 28 backgrounds, 8 sound themes, blindfold mode, 22+ presets
- **4 languages** — English, हिन्दी, Español, ਪੰਜਾਬੀ · **PWA** — installable, works offline

## Privacy

| What you do                                | Where it happens                                                                                                |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Paste a PGN or FEN, analyse, save a review | Only in your browser                                                                                            |
| Import a screenshot                        | Only in your browser                                                                                            |
| Import from Chess.com or Lichess           | **Through this site's server**, which receives the username or game ID and can keep the answer for up to 8 days |
| Something breaks                           | A short error report without game, name or error message goes to the server. It can be switched off             |

No accounts, cookies or visitor statistics. Details: the `/privacy` page of the app and [docs/PRIVACY.md](docs/PRIVACY.md).

## Tech stack

Next.js 15 · React 19 · TypeScript (strict) · Stockfish 19.0.1 WASM · Tailwind CSS 3 · Zustand · Vitest + Playwright

## Quick start

```bash
npm install   # also copies the Stockfish builds into /public/engine
npm run dev   # http://localhost:3000
```

Needs Node.js 22 or newer. No configuration is required. Offline use and updates only work in a production build: `npm run build && npm start`.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) – where things are, how a review runs, offline and updates
- [Analysis](docs/ANALYSIS.md) – presets, accuracy, move labels, limits of screenshots
- [Deployment](docs/DEPLOYMENT.md) – hosts, environment variables, engine builds
- [Release](docs/RELEASE.md) – checklist, smoke test, going back
- [Troubleshooting](docs/TROUBLESHOOTING.md) · [Privacy](docs/PRIVACY.md) · [Security](docs/SECURITY.md) · [Accessibility](docs/ACCESSIBILITY.md) · [Performance](PERFORMANCE.md)
- [Contributing](CONTRIBUTING.md)

## License

Application code © Ravnoor Singh, licensed under GPL-3.0 (see `LICENSE`). Stockfish is GPL-3.0; third-party assets keep their own licenses, see `LICENSES.md`. Security policy: `docs/SECURITY.md`. Piece/board artwork provenance: `src/themes/PROVENANCE.md`.

> Not affiliated with chess.com; no chess.com trademarks or proprietary artwork are used.
