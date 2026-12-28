"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useConvex, useQuery } from "convex/react";
import type { FunctionArgs, FunctionReference, FunctionReturnType } from "convex/server";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { GameType } from "@/games/core/types";
import { withSheets } from "@/games/slopfight/live-sheets";
import { getConvexErrorMessage } from "@/lib/convex-errors";
import { useRoomPresence } from "./presence";

export type RoomView = FunctionReturnType<typeof api.views.room>;
export type RoomInfo = RoomView["room"];
export type RoomPlayer = RoomView["players"][number];
export type ModeView<K extends GameType> = Extract<RoomView["mode"], { kind: K }>;

/** Any public mutation that acts as a room seat. */
type RoomMutation = FunctionReference<"mutation", "public", { capability: string }>;
export type RoomArgs<M extends RoomMutation> = Omit<FunctionArgs<M>, "capability">;

/** Calls a room mutation as this screen's seat; the capability is filled in. */
export type RoomRunner = <M extends RoomMutation>(
  mutation: M,
  args: RoomArgs<M>,
) => Promise<FunctionReturnType<M>>;

export interface RoomContextValue {
  view: RoomView;
  /** Null for read-only screens such as recaps. */
  capability: string | null;
  /** How far the server clock is ahead of this device's. */
  clockOffsetMs: number;
  /** A static scene's exact initial instant, shared by SSR and hydration. */
  hydrationNow?: number;
  /** A room in progress: sounds, confetti, and narration play. Recaps are not live. */
  live: boolean;
  run: RoomRunner;
}

const RoomContext = createContext<RoomContextValue | null>(null);

/** The dev labs can provide scene data without mounting a live room. */
export function useOptionalRoom(): RoomContextValue | null {
  return useContext(RoomContext);
}

export function useRoom(): RoomContextValue {
  const room = useOptionalRoom();
  if (!room) throw new Error("useRoom must be used inside a room");
  return room;
}

/** Whether this screen may subscribe to live data: recaps and dev fixtures never reach the backend. */
export const canSubscribe = (room: Pick<RoomContextValue, "live" | "capability">) =>
  room.live && room.capability !== "fixture";

/** The room's mode view if it is a `kind` room, else null. Not a hook. */
export function modeOf<K extends GameType>(view: RoomView, kind: K): ModeView<K> | null {
  return view.mode.kind === kind ? (view.mode as ModeView<K>) : null;
}

/** The current mode's view, narrowed to the game the component was written for. */
export function useModeView<K extends GameType>(kind: K): ModeView<K> {
  const { view } = useRoom();
  const mode = modeOf(view, kind);
  if (!mode) throw new Error(`Expected a ${kind} room, got ${view.mode.kind}`);
  return mode;
}

export function usePlayers(): {
  players: RoomPlayer[];
  byId: (id: Id<"players"> | string | null | undefined) => RoomPlayer | undefined;
} {
  const { players } = useRoom().view;
  return useMemo(() => {
    const index = new Map<string, RoomPlayer>(players.map((player) => [player.id, player]));
    return { players, byId: (id) => (id ? index.get(id) : undefined) };
  }, [players]);
}

/** One interval for every countdown on the page, however many are mounted. */
const CLOCK_TICK_MS = 250;
const clockListeners = new Set<() => void>();
let clockNow = Date.now();
let clockTimer: number | undefined;

function subscribeClock(listener: () => void) {
  clockListeners.add(listener);
  if (clockTimer === undefined) {
    clockNow = Date.now();
    clockTimer = window.setInterval(() => {
      clockNow = Date.now();
      for (const notify of clockListeners) notify();
    }, CLOCK_TICK_MS);
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0) {
      window.clearInterval(clockTimer);
      clockTimer = undefined;
    }
  };
}

let hydrationClock: number | undefined;
/**
 * The clock that server rendering and hydration read, in whole seconds. The
 * server reads it fresh; the browser reads it once per page load, so every
 * hydrating component (hydration can yield for seconds) agrees with the first
 * one, and anything offset from it, such as the fixture clock, hydrates to the
 * same time the server rendered.
 */
export function readHydrationClock(): number {
  const now = Math.floor(Date.now() / 1_000) * 1_000;
  if (typeof window === "undefined") return now;
  return (hydrationClock ??= now);
}

/** React only repaints when the selected value (e.g. a whole second) changes. */
export function useServerClock<T extends number | string | boolean>(select: (now: number) => T): T {
  const { clockOffsetMs, hydrationNow } = useRoom();
  return useSyncExternalStore(
    subscribeClock,
    () => select(clockNow + clockOffsetMs),
    () => select(hydrationNow ?? readHydrationClock() + clockOffsetMs),
  );
}

/** For screens that need subsecond updates. */
export function useServerNow(): number {
  return useServerClock((now) => now);
}

/**
 * Runs room mutations with a pending flag and a readable error. An error that
 * arrives after the phase moved on (a vote that lost the race with the timer)
 * is dropped: the screen has already moved on with it.
 */
export function useRoomAction() {
  const { run, view } = useRoom();
  const { phaseGeneration } = view.room;
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<{ message: string; phaseGeneration: number } | null>(null);

  const act = useCallback(
    async <M extends RoomMutation>(mutation: M, args: RoomArgs<M>): Promise<boolean> => {
      setPending(true);
      setFailure(null);
      try {
        await run(mutation, args);
        return true;
      } catch (cause) {
        setFailure({
          message: getConvexErrorMessage(cause, "Something went wrong"),
          phaseGeneration,
        });
        return false;
      } finally {
        setPending(false);
      }
    },
    [run, phaseGeneration],
  );

  // Errors belong to the phase they happened in.
  const error = failure?.phaseGeneration === phaseGeneration ? failure.message : null;
  return { act, pending, error };
}

const readOnly: RoomRunner = () => Promise.reject(new Error("This screen is read-only"));

/**
 * A room that never changes: a finished game's recap, or a dev fixture. Without
 * a runner, actions fail as read-only.
 */
export function StaticRoomProvider({
  view,
  capability = null,
  clockOffsetMs = 0,
  hydrationNow,
  live = false,
  run = readOnly,
  children,
}: Partial<Omit<RoomContextValue, "view">> & { view: RoomView; children: ReactNode }) {
  const value = useMemo(
    () => ({ view, capability, clockOffsetMs, hydrationNow, live, run }),
    [view, capability, clockOffsetMs, hydrationNow, live, run],
  );
  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

/**
 * The view with SlopFight's champion sheets, which come in their own query so
 * a bet never resends them. Every query of one client updates in a single
 * step, to the same database moment, so a forge that lands turns READY and
 * brings its sheet in the same render. Only a new game's sheets (a rematch)
 * are waited for: until they arrive the last complete view stays up, since
 * dropping to the fallback would unmount the 3D stage. Undefined on first load.
 */
function useCompleteView(view: RoomView | undefined, surface: "controller" | undefined) {
  const sheets = useQuery(
    api.slopfight.stage.sheets,
    view?.mode.kind === "SLOPFIGHT"
      ? // As views.room does: a display host on /controller shows the stage.
        { gameId: view.room.id, surface: view.me?.playerId ? surface : undefined }
      : "skip",
  );
  const complete = useMemo(() => (view ? withSheets(view, sheets) : null), [view, sheets]);
  const [last, setLast] = useState(complete);
  if (complete && complete !== last) setLast(complete);
  return view && (complete ?? last ?? undefined);
}

/**
 * A live room. With a capability it shows that seat's view and keeps the seat
 * marked as here; without one it is a spectator watching the shared screen.
 * `surface` says the screen is only a phone's controller, which gets a
 * smaller view.
 */
export function RoomProvider({
  roomCode,
  capability,
  surface,
  fallback,
  children,
}: {
  roomCode: string;
  capability: string | null;
  surface?: "controller";
  fallback: ReactNode;
  children: ReactNode;
}) {
  const convex = useConvex();
  const seated = useQuery(api.views.room, capability ? { capability, surface } : "skip");
  const watching = useQuery(api.views.watch, capability ? "skip" : { roomCode });
  const latest = capability ? seated : watching;
  const view = useCompleteView(latest, surface);
  const clockOffsetMs = useRoomPresence(
    capability,
    latest?.room.id ?? null,
    // Finishing is a room's last phase change.
    latest?.room.status === "FINISHED" ? latest.room.phaseStartedAt : null,
  );
  const run = useCallback<RoomRunner>(
    (mutation, args) =>
      capability
        ? convex.mutation(mutation as RoomMutation, { ...args, capability })
        : readOnly(mutation, args),
    [capability, convex],
  );
  const value = useMemo(
    () => (view ? { view, capability, clockOffsetMs, live: true, run } : null),
    [view, capability, clockOffsetMs, run],
  );
  if (!value) return fallback;
  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}
