import { describe, expect, it } from "vite-plus/test";
import { HYPE_READY_MS, HYPE_WINDOW_MS } from "../../hype";
import { STROKE_COALESCE_MS, STROKES_PER_BATCH } from "../../constants";
import type { Stroke } from "../../strokes";
import { preserveUpgrade } from "../../ai/upgrade";
import { SAMPLES } from "../../samples";
import {
  fightSchedule,
  HYPE_FEEDBACK_MS,
  applyLocal,
  betsWaiting,
  championsWaiting,
  enqueueClear,
  enqueueStroke,
  enqueueUndo,
  nextSeq,
  takeOp,
  MATERIAL_STARTERS,
  withStarter,
  type QueueItem,
} from "./logic";

const stroke = (x: number): Stroke => ({ c: 0, w: 1, p: [x, x, x + 10, x + 10] });

describe("stroke queue", () => {
  it("batches leading strokes, at most one batch per coalesce window", () => {
    let items: QueueItem[] = [];
    for (let index = 0; index < STROKES_PER_BATCH + 3; index += 1) items = enqueueStroke(items, stroke(index));
    const first = takeOp(items, null, 1_000);
    expect(first.op).toEqual({ kind: "add", strokes: items.slice(0, STROKES_PER_BATCH).map((item) => (item as { stroke: Stroke }).stroke) });
    expect(first.rest).toHaveLength(3);
    const tooSoon = takeOp(first.rest, 1_000, 1_100);
    expect(tooSoon.op).toBeNull();
    expect(tooSoon.waitMs).toBe(STROKE_COALESCE_MS - 100);
    const later = takeOp(first.rest, 1_000, 1_000 + STROKE_COALESCE_MS);
    expect(later.op?.kind).toBe("add");
    expect(later.rest).toEqual([]);
  });

  it("undo drops an unsent stroke, else queues a server undo after what came before", () => {
    const one = enqueueStroke([], stroke(1));
    expect(enqueueUndo(one)).toEqual([]);
    expect(enqueueUndo([])).toEqual([{ kind: "undo" }]);
    // A stroke, then an undo the server must run, then a stroke: order is kept.
    const items = enqueueStroke(enqueueUndo([]), stroke(2));
    const head = takeOp(items, null, 0);
    expect(head.op).toEqual({ kind: "undo" });
    expect(takeOp(head.rest, null, 0).op).toEqual({ kind: "add", strokes: [stroke(2)] });
  });

  it("a stroke run stops at an undo", () => {
    const items: QueueItem[] = [
      { kind: "stroke", stroke: stroke(1) },
      { kind: "undo" },
      { kind: "stroke", stroke: stroke(2) },
    ];
    const head = takeOp(items, null, 0);
    expect(head.op).toEqual({ kind: "add", strokes: [stroke(1)] });
    expect(head.rest[0]).toEqual({ kind: "undo" });
  });

  it("clear replaces everything unsent", () => {
    expect(enqueueClear()).toEqual([{ kind: "clear" }]);
  });

  it("seqs increase and never fall below the wall clock", () => {
    expect(nextSeq(5, 1_000)).toBe(1_000);
    expect(nextSeq(1_000, 1_000)).toBe(1_001);
    expect(nextSeq(2_000, 1_500.7)).toBe(2_001);
  });

  it("local strokes follow the queue's edits", () => {
    const strokes = [stroke(1), stroke(2)];
    expect(applyLocal(strokes, { kind: "undo" })).toEqual([stroke(1)]);
    expect(applyLocal(strokes, { kind: "clear" })).toEqual([]);
    expect(applyLocal(strokes, { kind: "stroke", stroke: stroke(3) })).toHaveLength(3);
  });
});

describe("material starters", () => {
  it("start a text and give way to what the player wrote", () => {
    expect(withStarter("", "solid gold")).toBe("solid gold ");
    expect(withStarter("solid gold", "lava")).toBe("lava ");
    expect(withStarter("a cape", "lava")).toBe("a cape lava ");
  });

  it("finished with a part, change that part; alone, change everything", () => {
    for (const { champion } of SAMPLES.slice(0, 12)) {
      const arms = champion.parts.some((part) => part.role === "arm");
      for (const starter of MATERIAL_STARTERS) {
        // A model that made every part of it: the upgrade keeps only what the text asked for.
        const next = { ...champion, parts: champion.parts.map((part) => ({ ...part, finish: starter.finish })) };
        const finishOf = (text: string) =>
          preserveUpgrade(champion, next, text).parts.map((part) => [part.id, part.finish ?? "vinyl"]);
        const before = (id: string) => champion.parts.find((part) => part.id === id)!.finish ?? "vinyl";
        expect(finishOf(withStarter("", starter.phrase))).toEqual(
          champion.parts.map((part) => [part.id, starter.finish]),
        );
        if (!arms) continue;
        expect(finishOf(`${withStarter("", starter.phrase)}arms`)).toEqual(
          champion.parts.map((part) => [part.id, part.role === "arm" ? starter.finish : before(part.id)]),
        );
      }
    }
  });
});

describe("waiting lines", () => {
  it("counts champions not yet done at this round's version", () => {
    const fighters = [
      { status: "READY", version: 2 },
      { status: "READY", version: 1 },
      { status: "FORGING", version: 1 },
    ];
    expect(championsWaiting(fighters, 2)).toBe("Waiting on 2 more champions");
    expect(championsWaiting(fighters.slice(0, 2), 2)).toBe("Waiting on one more champion");
    expect(championsWaiting(fighters.slice(0, 2), 0)).toBe("All forged. Eyes on the TV");
  });

  it("counts the players here who have not bet", () => {
    const players = [
      { id: "a", type: "HUMAN", online: true },
      { id: "b", type: "HUMAN", online: true },
      { id: "c", type: "HUMAN", online: false },
      { id: "d", type: "AI", online: true },
    ];
    expect(betsWaiting(players, { A: [], B: [] })).toBe("Waiting on 2 more bets");
    expect(betsWaiting(players, { A: ["a"], B: [] })).toBe("Waiting on one more bet");
    expect(betsWaiting(players, { A: ["a"], B: ["b"] })).toBe("All bets in. Fight starts soon");
  });
});

it("coalesces simultaneous hits and Hype, skips unchanged samples and holds the verdict for the last tap", () => {
  const ko = 2_500;
  const { times, verdictAt } = fightSchedule(
    [[0, 90, 90], [200, 90, 90], [300, 68, 90], [400, 68, 90], [ko, 0, 90]],
    [{ t: ko, side: "B" }],
    ko,
  );
  const close = ko + HYPE_WINDOW_MS;
  expect(times).toEqual([0, 300, ko - HYPE_READY_MS, ko, close, close + HYPE_FEEDBACK_MS]);
  expect(verdictAt).toBe(close + HYPE_FEEDBACK_MS);
  expect(fightSchedule([], [], ko)).toEqual({ times: [ko], verdictAt: ko });
});
