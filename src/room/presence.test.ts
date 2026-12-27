import { describe, expect, test } from "vite-plus/test";
import { MAX_HEARTBEAT_INTERVAL_MS, REMATCH_WINDOW_MS } from "@/games/core/constants";
import { heartbeatIntervalMs } from "./presence";

describe("heartbeat cadence", () => {
  const now = Date.parse("2026-07-16T00:00:00.000Z");

  test("stays quick in the lobby, in play, and while a rematch can still start", () => {
    expect(heartbeatIntervalMs(null, now)).toBe(5_000);
    expect(heartbeatIntervalMs(now, now)).toBe(5_000);
    expect(heartbeatIntervalMs(now - REMATCH_WINDOW_MS, now)).toBe(5_000);
  });

  test("slows to the server's limit once the rematch window has passed", () => {
    expect(heartbeatIntervalMs(now - REMATCH_WINDOW_MS - 1, now)).toBe(MAX_HEARTBEAT_INTERVAL_MS);
  });
});
