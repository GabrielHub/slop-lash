import { expect, test } from "vite-plus/test";
import { isRoomCode, normalizeRoomCodeValue } from "./room-code";

test("normalizes and validates current room codes", () => {
  expect(normalizeRoomCodeValue(" abc234 ")).toBe("ABC234");
  expect(isRoomCode("abc234")).toBe(true);
  expect(isRoomCode("ABCI01")).toBe(false);
  expect(isRoomCode("ABC23")).toBe(false);
});
