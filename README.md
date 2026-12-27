# Card Room

A public, real-time multiplayer **Big Two / Capsa Banting–inspired** card-shedding browser game for 4 friends. No accounts, chips, betting, virtual currency, or community cards — the last player holding cards loses.

## Monorepo Structure

```text
card-room/
├── packages/shared/       # Shared types, Zod schemas, Socket.IO event contracts & pure game engine
│   └── src/
│       ├── constants/     # GameRulesConfig, ranks, suits, limits
│       ├── types/         # Card, EvaluatedCombination, Room/Game/Chat payloads
│       ├── schemas/       # Zod validation schemas
│       ├── events/        # Typed ClientToServer / ServerToClient event maps
│       └── game/          # deck, rules, combinations, comparator, validator, turn-manager, hints, engine
├── apps/server/           # Node.js + Express + Socket.IO authoritative backend (in-memory Maps)
│   └── src/
│       ├── game/          # Re-exports shared deterministic game engine
│       ├── rooms/         # Room lifecycle, host migration, reconnect grace, turn timers
│       ├── sockets/       # Typed Socket.IO handlers + integration tests
│       ├── chat/          # Room-scoped chat history (max 100 messages / 300 chars)
│       ├── middleware/    # In-memory rate limiters
│       └── utils/         # Env validation, crypto session tokens & room codes
└── apps/web/              # Next.js App Router + React + Tailwind v4 + Zustand + Motion frontend
    ├── app/               # Root layout, page, global styles
    ├── cards/             # Reusable playing card & card back components
    ├── chat/              # Collapsible Room Chat panel & mobile drawer
    ├── components/ui/     # Reusable UI primitives (Button, Input, Badge)
    ├── game/              # LobbyView, GameTable, HowToPlayModal, ResultModal
    ├── hooks/             # Socket.IO lifecycle, reconnect & latency ping hook
    ├── lib/               # Socket client singleton, session helpers
    ├── room/              # HomeView & CardRoomApp shell
    └── stores/            # Zustand game state store
```

## Game Rules Implemented

- **Ranks (weak → strong):** `3 < 4 < 5 < 6 < 7 < 8 < 9 < 10 < J < Q < K < A < 2`
- **Suits (weak → strong):** `♦ Diamonds (Bata) < ♣ Clubs (Keriting) < ♥ Hearts (Love Merah) < ♠ Spades (Love Hitam)`
- **Public lobbies:** Choose Main and enter a name to take an open seat, or Tonton to watch the lobby and game without using a seat. No code is required.
- **Dealing:** 52-card deck shuffled with Fisher–Yates + `crypto.randomInt`. Exactly four connected, ready players are required. Each receives 13 cards. Spectators do not count.
- **Opening:** Everyone discards their threes simultaneously before play. Remaining threes are discarded after 20 seconds. The holder of 3♠ opens with any legal combination.
- **Combinations:**
  1. **Single** — 1 card; compare rank, then suit.
  2. **Double** — 2 of the same rank; compare rank, then highest suit.
  3. **Triple** — 3 of the same rank; compare rank, then highest suit.
  4. **Full House** — 3 + 2 of different ranks; compare triple rank, pair rank, then triple suit & pair suit.
  5. **Straight (Urutan)** — Exactly 5 consecutive distinct ranks (excludes `2` by default, no wraparound, equal length only). Compare highest rank, then suit of highest card.
  6. **Flush** — Exactly five cards of one suit, including suited sequences. Compare ranks from highest to lowest, then suit. Normal plays are limited to five cards.
  7. **Boom (Bomb)** — 4 of the same rank. Can open a trick or beat a lower Boom. Counter a single, pair or triple of twos with exactly one, two or three complete Booms respectively to win immediately. Spectators can enter a lobby before play starts or watch an ongoing game with its room code.
- **Turns & Timers:** Clockwise play, 20s server-controlled deadline. When all opponents pass, the trick winner automatically plays their leftmost card if their next lead times out. Other timeouts skip the turn. Passing does not permanently eliminate a player from a trick. When all others pass consecutively, the table clears and the last successful player leads.
- **Win Condition:** Players place in the order they empty their hands. The last player with cards loses. Spectators can watch public play using the room code.

## Local Development

### Prerequisites
- Node.js `>= 20`
- pnpm `9.x`

### Setup & Run

```bash
pnpm install
```

Copy environment examples:
```bash
cp apps/server/.env.example apps/server/.env
cp apps/web/.env.example apps/web/.env.local
```

Start both backend (`:4000`) and frontend (`:3000`):
```bash
pnpm dev
```

### Verification Commands

```bash
pnpm lint       # ESLint across all packages
pnpm typecheck  # TypeScript check across shared, server, and web
pnpm test       # Vitest unit + multi-client Socket.IO integration tests
pnpm build      # Production build for shared, server, and web
```

## Environment Variables

### Backend (`apps/server/.env`)
```env
PORT=4000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:3000
TURN_DURATION_SECONDS=20
RECONNECT_GRACE_SECONDS=60
ROOM_EXPIRATION_MINUTES=60
```
For multiple allowed origins in production, comma-separate them in `CLIENT_ORIGIN`.

### Frontend (`apps/web/.env.local`)
```env
NEXT_PUBLIC_SOCKET_URL=http://localhost:4000
NEXT_PUBLIC_APP_TITLE=Card Room
```

## Deployment (Vercel + Railway)

1. **Backend on Railway (Singapore region recommended):**
   - Leave Root Directory unset. The root `railway.json` builds the shared package and starts the Socket.IO server. On Railway the default client origin is `https://fourfold-rouge.vercel.app`. Override it with `CLIENT_ORIGIN` if needed.
   - Set environment variables: `NODE_ENV=production`, `CLIENT_ORIGIN=https://<your-vercel-domain>`, `TURN_DURATION_SECONDS=20`, `RECONNECT_GRACE_SECONDS=60`, `ROOM_EXPIRATION_MINUTES=60`.
   - Health endpoint: `GET /health`.
   - Note: Disable idle sleep where possible on your Railway service.

2. **Frontend on Vercel:**
   - Import the repository and set **Root Directory** to `apps/web`.
   - `apps/web/vercel.json` is preconfigured to build `@card-room/shared` then `@card-room/web`.
   - Set environment variable: `NEXT_PUBLIC_SOCKET_URL=https://<your-railway-domain>` (uses HTTPS/WSS automatically).

## Known Limitations (In-Memory MVP)
- Rooms, active games, sessions, and chat history are stored in in-memory `Map` structures on a **single persistent backend instance**. Restarting the server clears all active rooms and chat history.
- No database, Redis, accounts, or permanent chat history are included in MVP v1.
