import { afterEach, expect, test, vi } from "vite-plus/test";
import { cuesFor } from "@/tutorial/timeline";
import { slopfightBank, type SlopfightFile } from "../audio";
import { scene } from "./scene";
import { timing } from "./timing";

afterEach(() => {
  vi.restoreAllMocks();
});

test("the video preloads every file its cues play, and none of the loops", () => {
  const preload = vi.spyOn(slopfightBank, "preload").mockImplementation(() => {});
  const play = vi.spyOn(slopfightBank, "play").mockImplementation(() => {});

  scene.preload!();
  const preloaded = new Set<SlopfightFile>(preload.mock.calls[0]![0]);
  // Several runs, so cues with variants rotate through all of them.
  for (let run = 0; run < 6; run += 1) {
    for (const cue of scene.sounds!(cuesFor(timing))) cue.play();
  }
  const missing = play.mock.calls.map(([file]) => file).filter((file) => !preloaded.has(file));
  expect(missing).toEqual([]);
  expect([...preloaded].filter((file) => file.startsWith("loop-"))).toEqual([]);
});
