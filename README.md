# SlopBox Party Pack

SlopBox Party Pack (repo name `slop-lash`) is a set of party games where humans
and AI models play together in shared rooms. A host opens a room on a TV or
laptop (the stage), and players join from their phones (the controllers) with a
room code.

## Games

| Game      | Players | Pitch                                                                  |
| --------- | ------- | ---------------------------------------------------------------------- |
| SlopLash  | 3-8     | Out-funny the AI. Everyone answers comedy prompts; the room votes.     |
| MatchSlop | 2-8     | Charm an AI date, together.                                            |
| QuizSlop  | 2-8     | Trivia where you bet on friends. Questions come from a static catalog. |
| SlopFight | 2-4     | Draw a fighter, back a winner and tap along with the big hits.         |
| SlopServe | 2-4     | Time your swing and build Heat for a smash. First team to five wins.   |
| SlopSpin  | 2-4     | Build a top, time special moves and haunt the ring after a knockout.   |
| SlopHaul  | 2-4     | Work the crane together to land three ridiculous loads in the dock.    |

Player limits come from each game's constants in `src/games/`. AI players are
available in SlopLash and MatchSlop. In SlopFight, house champions fill the
empty seats. The narrator (SlopLash and SlopFight) is optional and needs the
host password.

See the [QuizSlop](docs/quizslop-game-mode.md) and [SlopFight](docs/slopfight.md)
specs. Each game has a skippable tutorial at `/how-to-play/<game>`.

On the TV, use the lobby's fullscreen button or press **F**. Press **M**
to mute. Move the pointer or tap the screen to reveal hidden controls.

In **SlopServe**, enable motion in the lobby or during play on a supported
phone over HTTPS. Hold the phone securely and use a small wrist flick or
tap when the TV calls for your swing. For a directed return, hold the pad
early, drag left or right and release on the cue. Auto aim
alternates lanes. Tap a lane once to lock it or again to release it. While
the ball travels away, guess the lane of the next return. A correct read
adds 240 ms of flight time, widens the return window and adds Heat on a
successful return. An unread smash has a tighter window. In doubles the
partner who didn't hit the ball calls the guess. A host can replay an
interrupted rally once per point.

In **SlopSpin**, choose a Basic, Skill and Ult for the five-round match.
Lock in your picks before setup ends or get Rush, Counter and Comet. Swipe
farther for more spin at launch, or tap **Quick launch** to aim at the
center with 75% power. The physics simulation handles movement.

| Button | First choice                     | Second choice                               |
| ------ | -------------------------------- | ------------------------------------------- |
| Basic  | Rush straight at the nearest top | Hook around its side                        |
| Skill  | Counter an incoming hit          | Burst pushes nearby tops away               |
| Ult    | Comet chases one rival           | Vortex pulls rivals in and blasts them away |

The three lights under your name match the phone buttons. An Ult charges
for six seconds and fires once per round. The TV follows the cast while
the phones keep the whole arena in view. Knocked out with at least two
rivals left? Drag to aim a Ghost Pulse and release to plant it. It
pushes nearby tops without dealing damage. **Pulse center** aims it for you.
If you miss the launch, you sit out the round. The rim opens in the last
seven seconds. The last top spinning or the highest spin at the bell wins.
Tied leaders share the point.

In **SlopHaul**, each player controls one cable. Hold **Pull** or **Ease out**
to move along its arrow. Slide across the controls to reverse, or pause
in the middle to brake. Two active winches lift the load over bumpers.
Watch the shadow and landing marker, then release together. The cargo
must settle on the green pad for 0.62 seconds. The TV suggests directions
on the first load. On later loads, hints return after a bump, when the
crew stalls after eight seconds, or in the final five seconds. Each load
has a 30-second limit. A delivery earns 100 points plus five per full
second left. Avoid bumps or land in the inner half of the pad to earn
another 50 points.

### Free Play

Anyone can host without the host password. Free Play limits are enforced on the
server (`src/lib/free-play.ts`, `convex/freePlay.ts`): Claude Haiku writes every
AI line, SlopLash allows one AI player, MatchSlop has no portraits, and there is
no narrator. `FREE_PLAY_DAILY_GAME_LIMIT` caps free rooms per UTC day (default
50; `0` turns Free Play off). Free Play needs `ANTHROPIC_API_KEY`.

## Stack

- Next.js 16.5 (App Router), React 19, TypeScript, Tailwind CSS 4
- Convex for the backend, database, and realtime data (with the Presence and
  Workpool components)
- AI SDK through the Vercel AI Gateway; Claude models call the Anthropic API
  directly (`src/lib/ai-gateway.ts`)
- Fal for MatchSlop portraits; Three.js, React Three Fiber, and Rapier for
  SlopFight
- Vite Plus (`vp`) for installs, checks, lint, and tests

## Running locally

### Prerequisites

- Vite Plus (`vp`). The repo pins Node 24 (`devEngines`)
  and pnpm (`packageManager`); `vp` selects both.
- A Convex account. The first `vp run convex:dev` links or creates a
  development deployment.

### Setup

1. Install dependencies:

   ```bash
   vp install
   ```

2. Connect a development Convex deployment. This generates the typed API in
   `convex/_generated/` and writes `CONVEX_DEPLOYMENT` and
   `NEXT_PUBLIC_CONVEX_URL` to `.env.local` (see `.env.example`). Leave it
   running while you work on backend code:

   ```bash
   vp run convex:dev
   ```

3. Set backend secrets on the Convex deployment (not in `.env.local`). Omit the
   value to be prompted:

   ```bash
   vp exec convex env set AI_GATEWAY_API_KEY
   vp exec convex env set ANTHROPIC_API_KEY
   vp exec convex env set HOST_SECRET
   vp exec convex env set FAL_KEY
   ```

   | Variable                     | Purpose                                                         |
   | ---------------------------- | --------------------------------------------------------------- |
   | `AI_GATEWAY_API_KEY`         | Vercel AI Gateway: AI players, judging, and narration           |
   | `ANTHROPIC_API_KEY`          | Direct Claude (Haiku) calls; required for Free Play             |
   | `HOST_SECRET`                | Host password for full (non-Free Play) rooms                    |
   | `FAL_KEY`                    | Optional. MatchSlop portrait generation                         |
   | `FREE_PLAY_DAILY_GAME_LIMIT` | Optional. Free rooms per UTC day (default 50, `0` turns it off) |

   The browser only receives `NEXT_PUBLIC_CONVEX_URL`. Never prefix secrets
   with `NEXT_PUBLIC_`.

4. Start Next.js in a second terminal and open <http://localhost:3000>:

   ```bash
   vp run dev
   ```

Development Convex deployments share the team's usage allowance. For routine UI
work, use the fixtures at `/dev/ui` (add `?layout=` to pick the stage,
controller, or docked view) instead of live rooms. See
[Convex usage](docs/architecture.md#convex-usage).

### Commands

Run `package.json` scripts with `vp run <script>`. Bare `vp dev`, `vp build`, and
`vp preview` are Vite commands and skip the Next.js lifecycle.

| Command                     | Purpose                                         |
| --------------------------- | ----------------------------------------------- |
| `vp run dev`                | Next.js development server                      |
| `vp run build`              | Production build                                |
| `vp run start`              | Serve the production build                      |
| `vp check`                  | Lint and type checks                            |
| `vp lint`                   | Lint only                                       |
| `vp test`                   | Run the tests                                   |
| `vp run typecheck`          | `tsc --noEmit`                                  |
| `vp run convex:dev`         | Sync the development Convex deployment          |
| `vp run convex:codegen`     | Regenerate `convex/_generated/` without syncing |
| `vp run check:theme-colors` | Theme-color guardrail                           |

Content scripts:

| Command                                     | Purpose                                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `vp run quizslop:catalog:validate`          | Check the QuizSlop catalog's structure                                                      |
| `vp run quizslop:catalog:validate-approved` | The same, and fail on content nobody has approved                                           |
| `vp run quizslop:catalog:review`            | Write the catalog to `output/quizslop-catalog-review.md` for review                         |
| `vp run tutorials:voice [game]`             | Re-record how-to-play voices; needs `ELEVENLABS_API_KEY` in the environment or `.env.local` |

`scripts/room-start-smoke.mjs` is a browser smoke test that creates a Free Play
room for each game against a production build. It spends real AI credits and
daily Free Play slots; read the header of the script before running it.

## Architecture

Convex is the source of truth. React reads and writes through Convex hooks
(`useQuery`, `useMutation`, `useAction`) rather than REST routes. Every room
screen reads one main query (`views.room`, or `views.watch` for a TV without a
seat), and a few fast-moving feeds have their own.

- `convex/engine.ts` runs every game: it owns the room lifecycle and every phase
  change. A game supplies its rules in `convex/<game>/mode.ts` (registered in
  `convex/modes.ts`).
- `src/games/<game>/` holds each game's shared logic and its screens: a `Stage`
  for the TV and a `Controller` for phones, loaded on demand through
  `src/games/ui-registry.ts` and described in `src/games/meta.ts`.
- AI calls go through `src/lib/ai/` and `src/lib/ai-gateway.ts`. Workpool bounds
  concurrent AI jobs, and every job has a fallback so AI never blocks a phase.
- Presence tracks who is online; it is not durable game state.
- `convex/crons.ts` recovers missed phase deadlines and deletes stale rooms.

More detail:

- [docs/architecture.md](docs/architecture.md): runtime boundaries and data flow
- [docs/ai-calls.md](docs/ai-calls.md): how model calls are made, cached, and retried
- [docs/prompt-design-guide.md](docs/prompt-design-guide.md): SlopLash prompt writing
- [docs/matchslop-persona-guide.md](docs/matchslop-persona-guide.md): MatchSlop personas

## Deployment

Pushing to `master` deploys to production through Vercel. The Vercel build runs
`convex deploy`, so the same push ships the Convex functions and schema, and
existing production data must validate against the new schema. Backend secrets
live in the Convex production deployment (`vp exec convex env set <NAME> --prod`).

## Contributing

Agent and contributor rules are in [AGENTS.md](AGENTS.md). Run `vp check` after
code changes, and `vp test` and `vp run build` when changing runtime behavior.
