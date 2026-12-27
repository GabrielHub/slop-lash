import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { FIXTURES } from "@/dev/fixtures";
import { StaticRoomProvider } from "@/room/context";
import { RoomFrame } from "@/room/shell";
import { GAME_TYPES } from "./core/types";
import { quizslopUi } from "./quizslop/ui";
import { forgetFailedGameUis, loadGameUi } from "./ui-registry";

const chunk = vi.hoisted(() => ({ broken: false }));
vi.mock("./quizslop/ui", async (original) => {
  const { quizslopUi: ui } = await original<typeof import("./quizslop/ui")>();
  return {
    get quizslopUi() {
      if (chunk.broken) throw new Error("Failed to load chunk");
      return ui;
    },
  };
});

afterEach(() => {
  chunk.broken = false;
  forgetFailedGameUis();
});

test("a failed load stays failed until it is forgotten, then loads", async () => {
  chunk.broken = true;
  const failed = loadGameUi("QUIZSLOP");
  await expect(failed).rejects.toThrow("Failed to load chunk");
  chunk.broken = false;
  // A fresh promise here would send a suspended room round again instead of to its error boundary.
  expect(loadGameUi("QUIZSLOP")).toBe(failed);
  forgetFailedGameUis();
  await expect(loadGameUi("QUIZSLOP")).resolves.toBe(quizslopUi);
});

test.each(GAME_TYPES)("a loaded %s room renders without suspending", async (game) => {
  const { view } = FIXTURES[game][0];
  const render = () =>
    renderToStaticMarkup(
      <StaticRoomProvider view={view}>
        <RoomFrame layout="recap" />
      </StaticRoomProvider>,
    );
  const ui = await loadGameUi(game);
  // A synchronous render draws the fallback for anything that suspends.
  expect(render()).toContain(`data-game="${ui.theme}"`);
});
