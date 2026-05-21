# AGENTS.md

## Cursor Cloud specific instructions

### Project Overview

This is a real-time multiplayer Texas Hold'em Poker (德州扑克) H5 game with two operational modes:
- **Standalone** (`server/standalone.js`): Zero-dependency mode with in-memory DB + SSE. Best for quick dev/testing.
- **Full mode** (`server/index.js` + `client/`): Express + Socket.io + MySQL + Redis + Vue 3 SPA.

### Node.js Version

This project requires **Node.js 20** (set via `nvm use 20`). The Docker containers use `node:20-alpine`. Node 22 is NOT compatible with the current Vite/PostCSS config.

### Quick Start (Development)

**Standalone server** (zero deps, recommended for backend testing):
```bash
cd server && node standalone.js
# Serves at http://localhost:3000 with built-in frontend
# Admin: http://localhost:3000/admin (admin / admin123)
```

**Full dev mode** (Vue 3 client + standalone backend):
```bash
# Terminal 1: Backend
cd server && node standalone.js

# Terminal 2: Frontend
cd client && npm run dev
# Serves at http://localhost:5173, proxies /api to :3000
```

### Running Tests

```bash
cd server && npx jest tests/poker-engine.test.js
```

All 24 poker engine tests (hand evaluation, shuffling, side pots) should pass.

### Lint

The client's `package.json` has a lint script but no ESLint config file (`.eslintrc`) exists in the repo. The lint command is non-functional until an ESLint config is added.

### Key Gotchas

1. **Vite config**: The original `vite.config.ts` used `require('autoprefixer')` which is incompatible with Vite 5's ESM config loading. Fixed by using a separate `postcss.config.cjs` file.
2. **vue-tsc**: The pinned `vue-tsc@1.8.27` is incompatible with newer TypeScript/Node versions. `vue-tsc --noEmit` will fail; use `vite build` (which skips type-checking) instead.
3. **Data persistence**: Standalone mode persists to `server/data/db.json`. Delete this file to reset state.
4. **Port usage**: Standalone serves both API and frontend on port 3000. Vite dev server uses 5173 with proxy to 3000.
5. **The standalone server uses SSE** (Server-Sent Events) for real-time updates, while the full-mode Vue client uses Socket.io. They are different real-time transport mechanisms.
