/// <reference types="vite/client" />

import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import type { GameType } from "../src/games/core/types";
import { api } from "./_generated/api";
import { setup } from "./test.harness";

const speech = vi.hoisted(() => ({ audio: new Uint8Array() as Uint8Array }));

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  generateSpeech: async () => ({ audio: { uint8Array: speech.audio } }),
}));

/** One second of 24 kHz mono silence, as the speech model writes it. */
function wav(): Uint8Array {
  const bytes = Buffer.alloc(44 + 48_000);
  bytes.write("RIFF", 0);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(24_000, 24);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(48_000, 40);
  return new Uint8Array(bytes);
}

async function narrate(gameType: GameType) {
  const t = setup();
  const { capability } = await t.action(api.rooms.create, {
    gameType,
    hostSecret: "test-host-secret",
    ttsMode: "ON",
  });
  await t.run(async (ctx) => {
    const game = (await ctx.db.query("games").first())!;
    await ctx.db.patch(game._id, { status: "PLAYING" });
  });
  return t.action(api.narrator.generate, {
    capability,
    eventType: "matchup",
    fallbackText: "Hello",
  });
}

beforeEach(() => {
  vi.stubEnv("HOST_SECRET", "test-host-secret");
  vi.stubEnv("AI_GATEWAY_API_KEY", "test-gateway-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("narrator.generate", () => {
  // The first call loads every backend module, which can be slow on a cold cache.
  test("sends the speech model's WAV as MP3", { timeout: 20_000 }, async () => {
    speech.audio = wav();
    const { audioBase64 } = await narrate("SLOPLASH");
    const sent = Buffer.from(audioBase64, "base64");
    expect(sent[0]).toBe(0xff);
    expect(sent.length).toBeLessThan(speech.audio.length / 4);
  });

  test("sends audio it cannot read as it came", async () => {
    speech.audio = Uint8Array.from([1, 2, 3, 250]);
    const { audioBase64 } = await narrate("SLOPFIGHT");
    expect([...Buffer.from(audioBase64, "base64")]).toEqual([1, 2, 3, 250]);
  });

  test("refuses games without a narrator", async () => {
    await expect(narrate("QUIZSLOP")).rejects.toThrow("This game mode does not support narrator");
  });
});
