import type { GameType } from "@/games/core/types";
import type { Fixture } from "./base";
import { matchslopFixtures } from "./matchslop";
import { quizslopFixtures } from "./quizslop";
import { rematchFixtures } from "./rematch";
import { slopfightFixtures } from "./slopfight";
import { sloplashFixtures } from "./sloplash";
import { slopserveFixtures } from "./slopserve";
import { slopspinFixtures } from "./slopspin";
import { slophaulFixtures } from "./slophaul";

export type { Fixture } from "./base";

export const FIXTURES: Record<GameType, Fixture[]> = {
  SLOPLASH: [...sloplashFixtures, ...rematchFixtures("sloplash", sloplashFixtures)],
  MATCHSLOP: [...matchslopFixtures, ...rematchFixtures("matchslop", matchslopFixtures)],
  QUIZSLOP: [...quizslopFixtures, ...rematchFixtures("quizslop", quizslopFixtures)],
  SLOPFIGHT: slopfightFixtures,
  SLOPSERVE: slopserveFixtures,
  SLOPSPIN: slopspinFixtures,
  SLOPHAUL: slophaulFixtures,
};

export function findFixture(id: string): Fixture | undefined {
  return Object.values(FIXTURES)
    .flat()
    .find((fixture) => fixture.id === id);
}
