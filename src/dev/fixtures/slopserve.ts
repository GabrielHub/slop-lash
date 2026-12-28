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
const decider = playShot(playShot(rally, 11, 1, 0), 12, 0, 0);
const point = playShot(smash, 4, 0, LATE_MS);
const duel = newMatch(players.slice(0, 2).map((p) => p.id));
const attack = playShot(duel, 0, 1, 0);
const read = playShot(attack, 1, 0, 0, 0);

function scene(phase: string, match: typeof start, step = 0, id?: string): Fixture {
  const finished = phase === "FINAL";
  const status = finished ? "FINISHED" : phase === "LOBBY" ? "LOBBY" : "PLAYING";
  const duration =
    phase === "RALLY"
      ? match.flightMs + contactWindow(step, match).late
      : phase === "POINT"
        ? 1_800
        : 3_500;
  const roster = players
    .filter((p) => match.teams.some((team) => team.players.includes(p.id)))
    .map((p, index) => ({ ...p, score: match.teams[index % 2].points }));
  return {
    id: "slopserve-" + (id ?? (phase === "RALLY" ? match.shot : phase).toLowerCase()),
    label: phase === "RALLY" ? "Rally · " + (id ?? match.shot) : phase,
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
      { kind: "SLOPSERVE", match, prediction: null },
    ),
  };
}

export const slopserveFixtures: Fixture[] = [
  scene("LOBBY", newMatch(players.map((p) => p.id))),
  scene("SERVE", start),
  scene("RALLY", rally, 2),
  scene("RALLY", smash, 4),
  scene("RALLY", attack, 1, "predict"),
  scene("RALLY", read, 2, "read"),
  scene("RALLY", decider, 13, "decider"),
  scene("POINT", point, 4),
  scene("FINAL", point),
];
