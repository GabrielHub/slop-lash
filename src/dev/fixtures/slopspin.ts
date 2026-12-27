import {
  BATTLE_MS,
  LAUNCH_SECONDS,
  RESULT_SECONDS,
  TOTAL_ROUNDS,
} from "@/games/slopspin/constants";
import type { Input } from "@/games/slopspin/battle";
import { FIXTURE_NOW, fixturePlayer, fixtureView, type Fixture } from "./base";

const launches = [
  { x: 0.6, y: -0.8 },
  { x: -0.8, y: 0.6 },
  { x: 0.89, y: 0.45 },
  { x: -0.6, y: -0.7 },
];
const events: Input[] = [
  { seat: 1, at: 640, dash: { x: -1, y: 0 } },
  { seat: 2, at: 1000, dash: { x: 0, y: 1 } },
  { seat: 2, at: 1500, dash: "guard" },
  { seat: 3, at: 1600, dash: { x: -0.7, y: 0.7 } },
  { seat: 0, at: 2000, dash: { x: 0.7, y: -0.7 } },
  { seat: 1, at: 3600, dash: { x: 0, y: -1 } },
];

function fixture(phase: string, label: string, count = 4, elapsed = 0): Fixture {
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
    phase === "LAUNCH" ? LAUNCH_SECONDS * 1000 : result ? RESULT_SECONDS * 1000 : BATTLE_MS;
  const visible = phase === "BATTLE" || result;
  return {
    id: "slopspin-" + phase.toLowerCase() + (count === 2 ? "-duel" : ""),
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
        launches: players.map((_, i) => (visible ? launches[i] : null)),
        events: phase === "BATTLE" ? events.filter((event) => event.seat < count) : [],
        spin: result ? [38, 0, 16, 0] : [],
        winners: result ? [0] : [],
      },
    ),
  };
}

export const slopspinFixtures = [
  fixture("LOBBY", "Arena lobby"),
  fixture("LAUNCH", "Aim a launch"),
  fixture("BATTLE", "Four-way clash", 4, 700),
  fixture("BATTLE", "Duel with open rim", 2, 7000),
  fixture("RESULT", "Round winner"),
  fixture("FINAL", "Match standings"),
];
