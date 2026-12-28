# Architecture

Slop-Lash is a Next.js application backed by Convex. React consumes live state
directly through typed Convex hooks, while server-side actions integrate with AI
and media providers. This document records the durable boundaries; code and
checked-in schemas remain the source of truth for implementation details.

## Runtime Boundaries

### Next.js and React

Next.js 16.5 and React 19 own routing, rendering, layouts, and browser UI. The
root Convex provider creates the browser client from `NEXT_PUBLIC_CONVEX_URL`.
Every room screen reads one main subscription through the room provider
(`src/room/context.tsx`) rather than keeping a parallel client cache:
`views.room` for hosts and players, or `views.watch` for a TV opened from the
room code alone. A few fast-moving or heavy feeds have their own narrow queries.

SlopFight's champion sheets are one of those: `slopfight/stage.sheets` sends
them, and `RoomProvider` merges them into the view, so a bet never resends them.
A screen that is only a phone's controller subscribes with
`surface: "controller"`, and SlopFight then leaves out what only the stage
draws, such as the fight's event log and the standings.

Use the hook that matches the operation:

| Hook                | Use                                                                          |
| ------------------- | ---------------------------------------------------------------------------- |
| `useQuery`          | Bounded reactive reads that should update when Convex data changes           |
| `usePaginatedQuery` | Reactive collections that can outgrow one bounded page                       |
| `useMutation`       | Transactional, deterministic writes to Convex state                          |
| `useAction`         | External APIs, nondeterministic setup, media work, or Node.js-only execution |

Mutations guard capabilities and revalidate game phase, round, participant, and
generation identifiers at the write boundary. The UI may be optimistic, but
Convex remains authoritative.

Room creation and joining use actions because they generate or hash
cryptographic capability material, then delegate the durable write to an
internal mutation. Normal game transitions call public mutations directly.

## Rooms and the Game Engine

Every game mode runs on one engine (`convex/engine.ts`). A `games` row holds
the room's `status` (LOBBY, PLAYING, FINISHED), its `phase`, `step`, and
`round`, a `phaseGeneration` that increases on every transition, and an
optional `phaseDeadline`. `enterPhase` is the only code that changes a phase.

A mode (`convex/<mode>/mode.ts`, registered in `convex/modes.ts`) supplies:

- `start`, which picks the first phase;
- `isComplete`, which says whether everyone present has acted;
- `next`, which closes the current phase, filling gaps such as forfeits or
  timed-out votes, and returns the next phase or `FINISH`;
- optional `createRoom`, `onEnter`, `onFinish`, and `onPlayerRemoved` hooks;
- an optional `rematch` hook, which sets up the mode's own state when a
  finished game is played again (MatchSlop seeds a fresh persona);
- `keepsRecaps` when finished rooms should outlive the one-hour cleanup.

Scoring happens on the server as soon as the result is shown: SlopLash scores
each matchup when it is revealed, and QuizSlop marks answers and Slop Calls
when answers lock. Screens display those numbers rather than recomputing them.

A phase whose only wait is on AI (a MatchSlop persona writing its profile or a
reply) gets a watchdog deadline: the engine still advances when it passes, but
screens show no countdown.

Games advance in one of three ways:

- A player action calls `settle`, which advances when everyone present is done.
- A deadline fires `tick`.
- The host presses next.

Each path checks the phase generation, so a double tap, a late timer, or a
stale vote can never advance twice.

Each host or player tab sends a presence heartbeat every 5 seconds, or every 30
once its game has been finished for more than 30 minutes. The reply carries the
server clock, which countdowns run on. A TV opened from the room code alone has
no heartbeat; it samples that clock on its own, and not while its tab is hidden.

Heartbeats also run room maintenance at most once every 15 seconds across all
tabs. Maintenance shares one roster read to settle phases waiting on absent
players and to hand host controls to a present player after the host has been
gone for about 30 seconds. Its throttle lives in `roomMaintenance`, separate
from `games`, so checking it does not invalidate room views. A newly occupied
room or a returning participant gets a 15-second resume grace period, so the
first returning phone cannot settle a vote before the other phones reconnect.
Finished rooms retain host failover for 30 minutes (`REMATCH_WINDOW_MS` in
`src/games/core/constants.ts`) while they are still the room's live game,
keeping "Play again" available to the remaining players. A five-minute safety
sweep uses the deadline index to recover missed ticks; idle lobbies and results
do not receive scheduled maintenance. If a mode throws while advancing, the
engine ends the game rather than leaving the room stuck.

### Play again

A room code is a chain of games. Each `games` row carries a `gameNumber` (1 for
a new room, +1 for each "Play again"), and the newest game for a code is the
live one: `findGameByCode` returns it, so joining and `views.watch` always land
there. `findGameByNumber` reaches an older one.

`rooms.playAgain` (host only, FINISHED only) inserts the next game with the same
code and settings, gives every carried player a fresh seat with a score of 0,
and moves their sessions to the new game in place. Capability strings don't
change, so every phone and TV follows through the subscription it already
holds. It carries AI seats, the caller, and humans whose tab is online or
dropped within a minute of the end; a player who left mid-game, or tapped Done
(`rooms.leave`), stays on the finished game, whose view then reports the
rematch in `room.next` so that seat can join it in one tap. Presence for the
old game is cleared, because the presence component refuses a tab that beats
into a second room. A Free Play rematch claims a daily slot in the same
transaction, and refuses with a readable message once the cap is spent.

The finished game is never touched, so its recap and leaderboard projection
stay valid. Recaps are addressed by number: `/game/CODE/recap` is game 1 and
`/game/CODE/recap?game=N` is game N (`views.recap` takes `gameNumber`).

AI work is a job (`convex/jobs.ts`). Each job has:

- a `prepare` step, which reads what the model needs;
- a Node.js runner (`convex/jobRunner.ts`);
- an `apply` step, which writes the result if the job is still current;
- a `fallback`, which writes a safe default if the call fails or times out.

A failed model call always yields a forfeit, an abstention, or a canned line,
so AI never blocks a phase.

Players hold a capability (session) per seat. A player whose tab is gone can
reclaim their seat from any device by joining again with the same name; a seat
held by a live tab cannot be taken. A TV can watch any room by its code
(`views.watch`), which shows only what the shared screen may show.

### Screens

A game's UI is a `GameUi` (`src/room/game-ui.ts`, registered in
`src/games/ui-registry.ts`) with two screens:

- `Stage` is the shared big screen.
- `Controller` is one player's phone.

The registry loads each game's screens as a separate chunk, so a room downloads
only the game it plays. `RoomFrame` waits for that chunk behind a Suspense
boundary and supplies the UI through `GameUiProvider`. Joining, hosting, and
opening a room with a stored seat start the download early.

Shared room components read the UI with `useGameUi`, not from the registry, so
games can import them without a cycle back through it. Nothing in the room shell
may statically import a game's `ui/` or `tutorial/`, and neither the shell nor a
game's screens may statically reach zod, three.js, or the fight sim.
`src/room/static-imports.test.ts` checks this.

The shared shell (`src/room/shell.tsx`) owns the header, countdown, lobby, host
controls, reconnects, and final-screen footer. It composes the screens on
three routes:

- `/stage/CODE` shows the stage only.
- `/controller/CODE` shows the controller only.
- `/game/CODE` docks the controller beside the stage for players on a desktop.

A game can take over parts of that frame. With `ownsLobby`, the shell renders
the game's `Stage` and `Controller` in the lobby too, keeps one stage scene
from the lobby into play (so a 3D canvas never remounts), and skips its
"Round 1" opener; the game then draws the join code, players and Start itself,
from `useLobby` and the parts exported by `src/room/lobby.tsx`. `chrome(view)`
hides the TV rail (with its countdown ring) or the phone bar for a view; mute
and the ⋯ menu stay reachable from a corner button, and the host dock is
unaffected. `HostExtras` adds game rows to the host section of the phone's ⋯
sheet. SlopFight uses all three. Its 3D stage is the one `next/dynamic` import
in its `GameUi`, so `/controller` never loads three.js.

The three phone arcade games set `GameUi.realtime`. They cut directly to
each active scene on the TV and phone so a transition cannot hide a timed
input. The TV skips the opening and rematch title cards. The host dock
starts hidden and wakes on pointer, keyboard or gamepad activity.

The recap page renders the same stage, read-only, for a finished game, through
`StaticRoomProvider`. Recaps are not `live`, so sounds, confetti, and narration
stay quiet there. Dev fixtures (`src/dev/fixtures/`) render static room views
through the same frame at `/dev/ui`.

Games share building blocks rather than copying them:

- `src/room/parts.tsx` holds `DoneTracker` (who is in, on the stage or a
  phone).
- `src/room/moment/` is the moment kit: `useMoment` (staged beats on one
  clock), `Stamp`, `CountUp`, `TypeOn`, confetti and haptics.
- `src/room/effects.ts` holds `useCue` (a sound when something changes).
- `src/lib/format.ts` formats places and signed points.

Shared parts draw with the base color tokens (`surface`, `edge`, `ink`, `win`,
and so on). A game's theme (`data-game` on the shell) remaps those tokens to
its own palette, so one component renders in each game's colors.

### How-to-play videos

Each tutorial draws its scene from the playhead `t`, so every screen in a
room shows the same frame. SlopLash, MatchSlop, QuizSlop and SlopFight have
narration. SlopServe, SlopSpin and SlopHaul teach controls through captioned animations
and sound effects. Their `timing.ts` files use `arcadeLesson` to time each
caption and supply the same duration to the player and the room engine.

- `src/tutorial/` is the engine. `timeline.ts` holds the script and timing
  types, cues (`cues.word("type", "send")` is when that word is said), easings
  and closed-form springs. `clock.tsx` and `kit.tsx` hold sequences, camera,
  stamps, phones and wipes. `player.tsx` runs the playhead, captions, chapters,
  voice and sound cues. `registry.ts` loads a game's entry for the how-to-play
  page; a room reads it from `GameUi.tutorial`.
- For narrated games, `src/games/<game>/tutorial/` holds `entry.ts` (what the page and
  the room import), `script.ts` (the voice-over, one id per line), `timing.ts`
  (when every word is said) and `scene.tsx` (loaded only where it draws). Scenes
  key every beat off cues, never off typed-in seconds, so a re-recorded voice
  moves the picture with it.
- The voice is pre-recorded with ElevenLabs: `vp run tutorials:voice [game]`
  (`scripts/tutorials/voice.ts`) renders the script as one performance, cuts
  and paces the lines, forced-aligns every word to the final MP3, and writes
  `public/tutorials/<game>/voice.mp3` plus `timing.ts`. Re-run it after editing
  a script; takes are cached, so re-cutting costs nothing.
- In a room, the host's "How-to-play video" option (`games.tutorial`) makes
  the first Start play it in the lobby (`tutorialStartedAt`); the engine starts
  the game when it ends (`startAfterTutorial`), and a second Start skips it.
  The TV plays it with sound. Phones show where to look, the chapter, and the
  host's skip, and can play it themselves when there is no TV. A game's
  `practice` question (QuizSlop's) appears on phones mid-video; answers go
  through `tutorial.pick` and reach the scene through `useTutorialLive`.
- `/how-to-play/<game>` plays any video on its own, with a scrubber;
  `?live=4` fills a pretend lobby so a practice question plays as in a room.
  `node scripts/tutorials/frames.mjs <game> --every 1 --sheet` captures frames
  for review (`--query live=4` passes that on).

### Sounds and static assets

Reference files in `public/sfx`, `public/models`, `public/fonts`, and
`public/tutorials` through `assetUrl()` (`src/lib/asset-url.ts`). It adds a hash
of the directory's contents, computed in `next.config.ts`, and production serves
any URL there with a `v` query as immutable for a year. A tutorial's `voice.mp3`
carries its own hash, written into `timing.ts`.

Only a live stage fetches the shared sounds ahead of time (`warmSharedSounds`).
SlopFight brings its own, so its stage, like every phone, fetches a shared one
when it first plays.

### Convex data and functions

Convex stores rooms, sessions, players, rounds, prompts, responses, votes,
reactions, generation jobs, usage, mode state, and leaderboard projections.
Queries use bounded indexed reads. Mutations keep related state transitions
atomic, and actions delegate persistence back to guarded mutations.

The deployment is greenfield. No legacy database records are imported or read at
runtime. Finished SlopLash and SlopFight games are kept for their recaps;
scheduled cleanup targets expired credentials, stale lobbies, abandoned games,
and finished games of the other modes without deleting active rooms.

## Convex Components

The installed components have deliberately separate responsibilities:

| Component | Responsibility                                                       | Not responsible for                               |
| --------- | -------------------------------------------------------------------- | ------------------------------------------------- |
| Presence  | Ephemeral room membership and online/offline signals                 | Durable sessions, players, scores, or game phases |
| Workpool  | Bounded concurrency and completion callbacks for independent AI jobs | Game phases, which the engine owns                |

AI jobs use durable `generationJobs` rows, keyed per game, for idempotency and
stale-result guards. Workpool executes the external call, and its completion
callback applies the result, or the fallback, in one guarded mutation.

SlopFight's streaming forge uses the critical Workpool with automatic retries
disabled. Its forge wrapper owns repair and model fallback; generation tokens
guard partial updates in `slopFightForgeStreams` and final writes to the fighter
row. The stage reads the streams, while an authenticated owner query reads only
that player's forge progress; full room views do not subscribe to stream rows.
Drawing input is
bounded by shared stroke and point limits so a full room remains within
Convex's document and response budgets.

SlopFight fights run on the server. As soon as both champions and the matchup
notes are settled, `convex/slopfight/fightSim.ts` runs the deterministic sim and
stores the outcome, which clients receive only once the FIGHT phase starts. Each
stage then replays the same sim from the fight's `startsAt`; no client reports a
result. If the sim fails twice, the fight's seed picks the winner.

SlopFight times up to three Hype chances to attacks in the simulation. Each
player gets one attempt per chance. Convex checks the side and server time
and pays 25 points per hit at the result. Attempts live on `slopFightHype`
so they leave the replay and fighter sheets alone. Only the live stage
subscribes to the counters, which are copied into the fight record on close.

SlopServe turns a tap, a drag and release or a local motion event into a
single aimed swing. The TV cue and phone haptic share the contact window.
The phone keeps its motion listener across rallies with `controllerSceneKey`.
Convex checks the room, phase generation, receiving player and contact time.
The defending player can predict the next lane once per flight. Convex
resolves the guess when the next swing lands. Auto aim targets the other
lane. Tapping a lane locks it and a drag steers one swing. From shot 12 a
return needs perfect timing unless the defending player read that shot.
The TV cue, phone ring, haptics and server deadline all follow
`contactWindow`. Sensor samples stay on the phone.

SlopSpin keeps ability choices private until setup ends and launch vectors
private until the battle. The server and screens run the same fixed-step
simulation from those inputs and the server-timed moves in
`slopspin/play.events`. Only an eliminated entrant can send a Ghost Pulse
target. The server checks cooldowns and the remaining battle time before
recording each input and updating its knockout prediction. The TV camera
tracks Ult casts without pausing gameplay or shifting phone coordinates.
A phone can hold one ability tap for the last 220 ms of its cooldown. The
queued tap expires on a phase change or loss of focus. The battle HUD
shows the same three slots as the phone and highlights available counters
during an opposing ultimate's wind-up.

SlopHaul splits the crew and scores from the moving rig. Each phone sends
changes in cable direction and renews a held pull before it expires. The
stage and phones replay `slophaul/play.rig` from the latest checkpoint in
20 ms steps. Two active winches lift the load. The simulation checks the
load's height for clearance and requires a grounded stop to score. The
TV calls for active cables to release near the goal. After the first
delivery it gives directions only when the crew stalls, bumps cargo or is
running out of time. Sliding a thumb through the middle of the controls
brakes the winch. Landing in the inner half of the target radius after a
bump recovers the clean landing bonus. When a delivery is projected,
the server schedules a check,
replays the latest inputs and advances through the engine only if the load
has settled. The phase deadline resolves any remaining load.

SlopServe, SlopSpin and SlopHaul warm up their stage renderer, model and
sound effects while players join the live lobby. SlopHaul phones also
preload the harbor so the crew can start pulling immediately. SlopSpin
controllers load the arena on demand. All three games have a 2D
fallback when WebGL2 is unavailable.

The Blender scripts export the models under `public/models/`.
From the repository root, run `blender -b --factory-startup -P` with
`scripts/slopserve/players.py`, `scripts/slopspin/arena.py` or
`scripts/slophaul/harbor.py` to rebuild one game's assets.
Run `node scripts/slopfight/sfx/render.mjs --arcade` to regenerate the
three games' sound effects and manifest under `public/sfx/arcade/`.

SlopLash voting reactions and QuizSlop reveal reactions each have two small live
queries. The stage's effects read everyone's reactions as anonymous emoji events
(`sloplash/reactions.live`, `quizslop/play.reactions`). A player's reaction
buttons read only the emojis that player sent (`sloplash/reactions.mine`,
`quizslop/play.myReactions`). All four check the room and phase generation. Full
room views exclude the live reaction range; SlopLash loads reactions for
attribution once the matchup is revealed. Reaction effects wait for their
initial snapshot so reloading does not replay old events.

## Convex Usage

Development and production deployments share the team's usage allowance, and
Database I/O is the tightest limit.

- A query re-runs, and reads its documents in full, whenever one of them
  changes. Returning fewer fields saves bandwidth but not reads, so keep
  frequent writes and heavy fields in their own rows and queries.
- Use `vp test` and the `/dev/ui` fixtures for routine work. A live room on a
  local frontend still uses the cloud development deployment and AI credits;
  end test rooms and close their tabs.
- `vp exec convex insights --details --json` lists write conflicts and
  resource-limit problems from the last 72 hours (add `--prod` for production).
  The Convex dashboard has the usage breakdown by function.
- To judge a fix, compare the same functions over equal intervals before and
  after it ships. The monthly total never goes down.

## AI Boundary

AI SDK 7 provides generation and streaming primitives. Models are selected
through the Vercel AI Gateway rather than hand-written provider transports. A
catalog model with an `anthropicModelId` is the one exception: it runs through
`@ai-sdk/anthropic` against the Anthropic API, so Claude Haiku bills the
owner's Claude Console credits. `src/lib/ai-gateway.ts` makes that choice in
one place. Decision models such as Jev use the Gateway's decision API
(`experimental_decide`) and answer fixed-choice questions instead of writing
text. Gateway, Anthropic, Fal, and host secrets live in the Convex deployment
environment and are available only to backend functions. Speech generation
stays on the Gateway.

Game code never calls the SDK directly: every model call goes through the task
layer in `src/lib/ai/` (`runStructured`, `runText`, `decideChoices`), which
handles instruction caching, retries, budgets, and the `aiCalls` log. See
[`docs/ai-calls.md`](./ai-calls.md).

Free Play rooms (`games.freePlay`) are created without the host password.
`rooms.create` pins them to Claude Haiku for writing and Jev for judging. It
also refuses the narrator and extra AI players, and Free Play MatchSlop rooms
skip portraits. A transactional `freePlayUsage` counter enforces the daily cap
inside room creation. Free Play SlopLash AI ballots go to Jev first when the
Gateway key is set; without it, or when Jev fails, Haiku casts them
(`castBallots` in `src/games/sloplash/ai.ts`). Each call records its usage
under the model that answered.

SlopLash and SlopFight have a narrator, voiced through `convex/narrator.ts` and
played on the host's screen. The action converts the speech model's WAV to mono
MP3 (`src/lib/wav-to-mp3.ts`) before sending it, and a muted host requests no
narration. SlopFight's lines are spoken verbatim. SlopLash narration is a hybrid
pipeline: deterministic cues preserve prompts and jokes verbatim, while selected
transitions use a short bounded text-model pass before speech synthesis. Its
host client queues complete speech clips in event order and drops stale waiting
work only when its bounded queue is full.

The browser receives no provider secrets. Its only required backend setting is
`NEXT_PUBLIC_CONVEX_URL`, which identifies the public Convex deployment.

## Deployment and Toolchain

Vercel hosts the Next.js application, and Convex hosts functions, components,
scheduled jobs, and data. Production secrets are configured independently in
Convex, including when the project is connected to Vercel.

Vite Plus is the repository toolchain:

- `vp install` installs with the pinned package manager and runtime.
- `vp check`, `vp lint`, and `vp test` run direct Vite Plus tooling.
- `vp exec` runs checked-in binaries such as TypeScript and Convex.
- `vp run <task>` runs package tasks.

Next.js lifecycle commands are package tasks: use `vp run dev`, `vp run build`,
and `vp run start`. Direct `vp dev`, `vp build`, and `vp preview` invoke Vite and
are not substitutes for the Next.js commands.

For setup, environment variables, and the full command table, see the
[project README](../README.md#running-locally).
