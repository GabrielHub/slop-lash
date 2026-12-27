import type { ScriptLine, TutorialScript, TutorialTiming } from "./timeline";

/** Short, caption-led demonstrations. Show each whole line at once so it can be read at a glance. */
export function arcadeLesson(lines: ScriptLine[]) {
  const script: TutorialScript = { lead: 0.4, tail: 0.4, lines };
  const timing: TutorialTiming = {
    audio: null,
    durationMs: Math.round((script.lead + 5 * lines.length + script.tail) * 1000),
    lines: lines.map(({ id, say }, index) => {
      const start = script.lead + 5 * index;
      const end = start + 4.8;
      return { id, text: say, start, end, words: [{ text: say, start, end }] };
    }),
  };
  return { script, timing };
}
