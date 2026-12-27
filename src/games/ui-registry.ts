import { use } from "react";
import type { GameType } from "@/games/core/types";
import type { GameUi } from "@/room/game-ui";

/** Each game's screens are a chunk of their own, so a room fetches only the game it plays. */
const LOADERS: Record<GameType, () => Promise<GameUi>> = {
  SLOPLASH: () => import("@/games/sloplash/ui").then((module) => module.sloplashUi),
  MATCHSLOP: () => import("@/games/matchslop/ui").then((module) => module.matchslopUi),
  QUIZSLOP: () => import("@/games/quizslop/ui").then((module) => module.quizslopUi),
  SLOPFIGHT: () => import("@/games/slopfight/ui").then((module) => module.slopfightUi),
  SLOPSERVE: () => import("@/games/slopserve/ui").then((module) => module.slopserveUi),
  SLOPSPIN: () => import("@/games/slopspin/ui").then((module) => module.slopspinUi),
  SLOPHAUL: () => import("@/games/slophaul/ui").then((module) => module.slophaulUi),
};

type Settling<T> = Promise<T> & { status?: "pending" | "fulfilled" | "rejected" };

const loads = new Map<GameType, Settling<GameUi>>();

/** Fetches a game's screens, once however often it is asked. Call it early to warm the room. */
export function loadGameUi(gameType: GameType): Promise<GameUi> {
  let load = loads.get(gameType);
  if (!load) {
    const started: Settling<GameUi> = LOADERS[gameType]();
    // `use()` reads these fields, so screens that are already here never suspend.
    // A failed preload is handled too: the room that renders the game throws it.
    started.then(
      (value) => void Object.assign(started, { status: "fulfilled", value }),
      (reason: unknown) => void Object.assign(started, { status: "rejected", reason }),
    );
    loads.set(gameType, started);
    load = started;
  }
  return load;
}

/** A game's screens. Suspends only until they first load. */
export function useLoadedGameUi(gameType: GameType): GameUi {
  return use(loadGameUi(gameType));
}

/**
 * Lets the next render fetch again after a failed load; call it once an error
 * boundary shows the failure. Dropping the promise as it fails would instead
 * have the suspended room fetch forever and never reach its boundary.
 */
export function forgetFailedGameUis() {
  for (const [gameType, load] of loads) if (load.status === "rejected") loads.delete(gameType);
}
