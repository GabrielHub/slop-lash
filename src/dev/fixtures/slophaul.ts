import { HAUL_MS, RESULT_SECONDS, SETTLE_MS, TOTAL_ROUNDS } from "@/games/slophaul/constants";
import { course, deliveryPoints, startRig } from "@/games/slophaul/rig";
import { FIXTURE_NOW, fixturePlayer, fixtureView, type Fixture } from "./base";

function scene(id: string, phase: string, round: number, count: number): Fixture {
  const finished = phase === "FINAL";
  const lobby = phase === "LOBBY";
  const done = finished || phase === "RESULT";
  const delivered = done && id !== "miss";
  const rig = startRig(count, round);
  if (delivered) {
    Object.assign(rig, course(round).target, { at: 15400, delivered: true, settled: SETTLE_MS });
  } else if (done) {
    rig.at = HAUL_MS;
    rig.bumps = 1;
  } else if (round === 3) {
    Object.assign(rig, { x: 504, y: 288, at: 8000, bumps: 1 });
  }
  const points = deliveryPoints(rig, round);
  const players = ["Kiki", "Ben", "Monty", "Nina"]
    .slice(0, count)
    .map((name) => fixturePlayer(name, name, { score: Math.max(0, round - 1) * 195 + points }));
  return {
    id: "slophaul-" + id,
    label: lobby
      ? "Crew lobby"
      : finished
        ? "Shift over"
        : done
          ? delivered
            ? "Delivered"
            : "Missed delivery"
          : course(round).name,
    view: fixtureView(
      players,
      {
        gameType: "SLOPHAUL",
        maxPlayers: 4,
        totalRounds: TOTAL_ROUNDS,
        status: lobby ? "LOBBY" : finished ? "FINISHED" : "PLAYING",
        phase,
        round,
        phaseStartedAt: done ? FIXTURE_NOW : FIXTURE_NOW - rig.at,
        phaseDeadline:
          lobby || finished
            ? null
            : FIXTURE_NOW + (done ? RESULT_SECONDS * 1000 : HAUL_MS - rig.at),
      },
      {
        kind: "SLOPHAUL",
        seats: lobby ? [] : players.map((p) => p.id),
        points,
        deliveries: Math.max(0, round - 1) + Number(delivered),
        rig,
      },
    ),
  };
}

export const slophaulFixtures: Fixture[] = [
  scene("lobby", "LOBBY", 0, 4),
  scene("duck", "HAUL", 1, 2),
  scene("cake", "HAUL", 2, 3),
  scene("ufo", "HAUL", 3, 4),
  scene("result", "RESULT", 2, 3),
  scene("miss", "RESULT", 3, 4),
  scene("final", "FINAL", 3, 4),
];
