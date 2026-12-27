import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vite-plus/test";
import { GAME_TYPES } from "@/games/core/types";
import { GAME_META } from "@/games/meta";

// One stray static import puts a heavy module back into every room's first
// download without breaking anything visible, so the import graph is checked here.

const SRC = path.resolve(import.meta.dirname, "..");
const HEAVY = [/^zod(\/|$)/, /^three(\/|$)/, /^@react-three\//, /^games\/slopfight\/sim\/fight\.ts$/];
/** A static `import`/`export ... from`; `import()` and `import type` never match. */
const STATIC_IMPORT = /^(?:import|export)\s+(?!type\b)(?:([\w$*{},\s]+?)\s+from\s+)?["']([^"']+)["']/gm;
/** `{ type A, type B }`, which compiles away like `import type`. */
const ONLY_TYPES = /^\{(\s*type\s[^,}]+,?)+\s*\}$/;

function resolve(from: string, specifier: string): string | null {
  const base = specifier.startsWith("@/")
    ? path.join(SRC, specifier.slice(2))
    : specifier.startsWith(".")
      ? path.resolve(path.dirname(from), specifier)
      : null;
  if (!base) return null;
  const file = ["", ".ts", ".tsx", ".js", "/index.ts", "/index.tsx"]
    .map((suffix) => base + suffix)
    .find((candidate) => existsSync(candidate) && statSync(candidate).isFile());
  if (!file) throw new Error(`${from} imports ${specifier}, which this test cannot find`);
  return file;
}

/** Everything `entry` statically reaches (paths from src/, or package names), each with its import chain. */
function staticGraph(entry: string): Map<string, string> {
  const chains = new Map([[entry, entry]]);
  const queue = [path.join(SRC, entry)];
  for (const file of queue) {
    const chain = chains.get(nameOf(file))!;
    for (const [, clause, specifier] of readFileSync(file, "utf8").matchAll(STATIC_IMPORT)) {
      if (clause && ONLY_TYPES.test(clause)) continue;
      const target = resolve(file, specifier);
      const name = target ? nameOf(target) : specifier;
      if (chains.has(name)) continue;
      chains.set(name, `${chain} > ${name}`);
      if (target && /\.[jt]sx?$/.test(target)) queue.push(target);
    }
  }
  return chains;
}

const nameOf = (file: string) => path.relative(SRC, file).replaceAll(path.sep, "/");

const reached = (graph: Map<string, string>, banned: RegExp[]) =>
  [...graph].filter(([name]) => banned.some((ban) => ban.test(name))).map(([, chain]) => chain);

describe("what a room downloads first", () => {
  test("the shell carries no game's screens or tutorial", () => {
    const graph = staticGraph("room/shell.tsx");
    expect([...graph.keys()]).toContain("games/ui-registry.ts");
    expect(reached(graph, [...HEAVY, /^games\/\w+\/(ui|tutorial)\//])).toEqual([]);
  });

  test.each(GAME_TYPES)("%s's screens stay light", (game) => {
    const folder = `games/${GAME_META[game].theme}`;
    const graph = staticGraph(`${folder}/ui/index.tsx`);
    expect([...graph.keys()]).toContain(`${folder}/tutorial/entry.ts`);
    expect(reached(graph, HEAVY)).toEqual([]);
  });
});
