import { LATE_MS } from "@/games/slopserve/constants";
import { contactWindow, newMatch, playShot } from "@/games/slopserve/rally";
import { FIXTURE_NOW, fixturePlayer, fixtureView, type Fixture } from "./base";

const players = ["Jules", "River", "Sasha", "Miles"].map((name) => fixturePlayer(name, name));
const start = newMatch(players.map((p) => p.id));
start.teams[0].points = 3;
start.teams[1].points = 4;
const serve = playShot(start, 0, 1, 0);
const rally = playShot(serve, 1, 0, 0);
rally.teams[1].heat = 4;
const smash = playShot(playShot(rally, 2, 1, 0), 3, 0, 0);
const point = playShot(smash, 4, 0, LATE_MS);

function scene(phase: string, match: typeof start, step = 0): Fixture {
  const finished = phase === "FINAL";
  const status = finished ? "FINISHED" : phase === "LOBBY" ? "LOBBY" : "PLAYING";
  const duration =
    phase === "RALLY"
      ? match.flightMs + contactWindow(step).late
      : phase === "POINT"
        ? 2_400
        : 5_000;
  const roster = players.map((p, index) => ({ ...p, score: match.teams[index % 2].points }));
  return {
    id: "slopserve-" + (phase === "RALLY" ? match.shot : phase).toLowerCase(),
    label: phase === "RALLY" ? "Rally · " + match.shot : phase,
    view: fixtureView(
      roster,
      {
        gameType: "SLOPSERVE",
        maxPlayers: 4,
        status,
        phase,
        round: status === "LOBBY" ? 0 : 1,
        totalRounds: 1,
        step,
        phaseStartedAt: FIXTURE_NOW,
        phaseDeadline: status === "PLAYING" ? FIXTURE_NOW + duration : null,
      },
      { kind: "SLOPSERVE", match },
    ),
  };
}

export const slopserveFixtures: Fixture[] = [
  scene("LOBBY", newMatch(players.map((p) => p.id))),
  scene("SERVE", start),
  scene("RALLY", rally, 2),
  scene("RALLY", smash, 4),
  scene("POINT", point, 4),
  scene("FINAL", point),
];
