import { expect, test } from "vite-plus/test";
import { stableHash } from "./hash";

test("stable seeds match the unsigned 32-bit FNV-1a reference vectors", () => {
  expect(stableHash("")).toBe(0x811c9dc5);
  expect(stableHash("a")).toBe(0xe40c292c);
  expect(stableHash("foobar")).toBe(0xbf9cf968);
});
