import type { GameType } from "@/games/core/types";
import type { TutorialEntry } from "./spec";

/**
 * Every game's tutorial, for the how-to-play page, which fetches only its own.
 * A room reads its game's from `GameUi.tutorial` instead.
 */
export const TUTORIALS: Record<GameType, () => Promise<TutorialEntry>> = {
  SLOPLASH: () => import("@/games/sloplash/tutorial/entry").then((module) => module.tutorial),
  MATCHSLOP: () => import("@/games/matchslop/tutorial/entry").then((module) => module.tutorial),
  QUIZSLOP: () => import("@/games/quizslop/tutorial/entry").then((module) => module.tutorial),
  SLOPFIGHT: () => import("@/games/slopfight/tutorial/entry").then((module) => module.tutorial),
  SLOPSERVE: () => import("@/games/slopserve/tutorial/entry").then((module) => module.tutorial),
  SLOPSPIN: () => import("@/games/slopspin/tutorial/entry").then((module) => module.tutorial),
  SLOPHAUL: () => import("@/games/slophaul/tutorial/entry").then((module) => module.tutorial),
};

const loading = new Map<GameType, Promise<TutorialEntry>>();

/** One promise per game, so a component can read it with `use()`. */
export function loadTutorial(game: GameType): Promise<TutorialEntry> {
  let promise = loading.get(game);
  if (!promise) {
    promise = TUTORIALS[game]();
    loading.set(game, promise);
  }
  return promise;
}
