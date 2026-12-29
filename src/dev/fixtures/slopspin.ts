import {
  BATTLE_MS,
  BUILD_SECONDS,
  ULT_READY_MS,
  LAUNCH_SECONDS,
  RESULT_SECONDS,
  TOTAL_ROUNDS,
} from "@/games/slopspin/constants";
import type { Input } from "@/games/slopspin/battle";
import { DEFAULT_LOADOUT, type Loadout } from "@/games/slopspin/abilities";
import { FIXTURE_NOW, fixturePlayer, fixtureView, type Fixture } from "./base";

const launches = [
  { x: 0.6, y: -0.8 },
  { x: -0.8, y: 0.6 },
  { x: 0.89, y: 0.45 },
  { x: -0.6, y: -0.7 },
];
const events: Input[] = [
  { seat: 1, at: 640, move: "basic" },
  { seat: 2, at: 1000, move: "skill" },
  { seat: 0, at: 1600, move: "basic" },
  { seat: 3, at: 2800, move: "skill" },
  { seat: 1, at: ULT_READY_MS + 500, move: "ult" },
  { seat: 0, at: ULT_READY_MS + 3000, move: "ult" },
];
const alternate: Loadout = { basic: "hook", skill: "burst", ult: "vortex" };

function fixture(
  phase: string,
  label: string,
  count = 4,
  elapsed = 0,
  suffix = "",
  moves = events,
): Fixture {
  const lobby = phase === "LOBBY";
  const final = phase === "FINAL";
  const result = phase === "RESULT" || final;
  const players = ["Reese", "Ziggy", "Mina", "Orbit"]
    .slice(0, count)
    .map((name, i) =>
      fixturePlayer(name, name, { score: final ? [3, 1, 1, 0][i] : result && i === 0 ? 1 : 0 }),
    );
  const started = FIXTURE_NOW - elapsed;
  const duration =
    phase === "BUILD"
      ? BUILD_SECONDS * 1000
      : phase === "LAUNCH"
        ? LAUNCH_SECONDS * 1000
        : result
          ? RESULT_SECONDS * 1000
          : BATTLE_MS;
  const visible = phase === "BATTLE" || result;
  return {
    id: "slopspin-" + phase.toLowerCase() + (count === 2 ? "-duel" : suffix),
    label,
    view: fixtureView(
      players,
      {
        gameType: "SLOPSPIN",
        status: lobby ? "LOBBY" : final ? "FINISHED" : "PLAYING",
        phase,
        phaseStartedAt: started,
        phaseDeadline: lobby || final ? null : started + duration,
        round: lobby ? 0 : final ? TOTAL_ROUNDS : 1,
        totalRounds: TOTAL_ROUNDS,
        maxPlayers: 4,
      },
      {
        kind: "SLOPSPIN",
        seats: players.map((p) => p.id),
        ready: players.map((_, i) => visible || i === 1),
        loadouts: players.map((_, i) => (i % 2 ? alternate : DEFAULT_LOADOUT)),
        launches: players.map((_, i) => (visible ? launches[i] : null)),
        events: phase === "BATTLE" ? moves.filter((event) => event.seat < count) : [],
        spin: result ? [38, 0, 16, 0] : [],
        winners: result ? [0] : [],
      },
    ),
  };
}

export const slopspinFixtures = [
  fixture("LOBBY", "Arena lobby"),
  fixture("BUILD", "Build your top"),
  fixture("LAUNCH", "Aim a launch"),
  fixture("BATTLE", "Four-way clash", 4, 700),
  fixture("BATTLE", "Vortex cinematic", 4, ULT_READY_MS + 500, "-vortex"),
  fixture("BATTLE", "Comet cinematic", 4, ULT_READY_MS + 3000, "-comet"),
  fixture("BATTLE", "Overlapping ultimates", 4, ULT_READY_MS - 500, "-ults", [
    ...events.filter((event) => event.move !== "ult"),
    ...launches.map((_, seat) => ({ seat, at: ULT_READY_MS + seat * 100, move: "ult" as const })),
  ]),
  fixture("BATTLE", "Duel with open rim", 2, 15000),
  fixture("RESULT", "Round winner"),
  fixture("FINAL", "Match standings"),
];
