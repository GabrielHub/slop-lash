import type { Id } from "../../../convex/_generated/dataModel";
import type { Match } from "../../../convex/slopserve/tables";
import { EARLY_MS, FULL_HEAT, GAME_POINT, LATE_MS } from "./constants";

export type Side = Match["turn"];
export const opposite = (side: Side) => (side === 0 ? 1 : 0);
export const teamNames = ["Coral", "Aqua"] as const;

export function newMatch(ids: Id<"players">[]): Match {
  return {
    teams: teamNames.map((_, side) => ({
      players: ids.filter((_, i) => i % 2 === side),
      points: 0,
      heat: 0,
      lane: 0,
    })),
    turn: 0,
    shot: "serve",
    flightMs: 0,
    miss: null,
    longest: 0,
  };
}

export function receiver(match: Match) {
  const { players, lane } = match.teams[match.turn];
  return players[lane] ?? players[0];
}

export function champion(match: Match) {
  return match.teams.findIndex((team) => team.points >= GAME_POINT);
}

/** Serve alternates sides, rotating through the partners on each side. */
export function nextServe(match: Match): Match {
  const points = match.teams[0].points + match.teams[1].points;
  const turn = points % 2 === 0 ? 0 : 1;
  const teams = match.teams.slice();
  teams[turn] = { ...teams[turn], lane: points % 4 < 2 ? 0 : 1 };
  return { ...match, teams, turn, miss: null, shot: "serve", flightMs: 0 };
}

/** As exchanges get longer the green zone shrinks toward perfect contact. */
export function contactWindow(step: number) {
  const pressure = Math.min(190, Math.max(0, step - 3) * 24);
  return { early: EARLY_MS - pressure, late: LATE_MS - pressure };
}

/** Negative means early. Swing time comes only from the server. */
export function gradeSwing(offset: number, step = 1) {
  const { early, late } = contactWindow(step);
  if (offset < -early) return "early";
  if (offset >= late) return "late";
  return offset >= -120 && offset < 180 ? "perfect" : "drive";
}

/** A full team meter fires on the next successful return, never on a serve. */
export function playShot(match: Match, step: number, aim: Side, offset: number): Match {
  const { turn } = match;
  const other = opposite(turn);
  const teams = match.teams.map((team) => ({ ...team }));
  const hitter = teams[turn];
  const target = teams[other];
  const grade = step === 0 ? "serve" : gradeSwing(offset, step);
  if (grade === "early" || grade === "late") {
    target.points++;
    hitter.heat = 0;
    return { ...match, teams, miss: grade };
  }

  const shot = grade !== "serve" && hitter.heat === FULL_HEAT ? "smash" : grade;
  if (shot === "smash") hitter.heat = 0;
  else if (shot !== "serve")
    hitter.heat = Math.min(FULL_HEAT, hitter.heat + (shot === "perfect" ? 2 : 1));
  const stretch = step > 1 && target.lane !== aim ? 110 : 0;
  const boost = shot === "smash" ? 300 : shot === "perfect" ? 145 : 0;
  const flightMs = 1_600 - Math.min(380, step * 40) - stretch - boost;
  target.lane = aim;
  return {
    teams,
    turn: other,
    shot,
    flightMs,
    miss: null,
    longest: Math.max(match.longest, step + 1),
  };
}
