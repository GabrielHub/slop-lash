import type { TutorialEntry } from "@/tutorial/spec";
import { script } from "./script";
import { timing } from "./timing";

export const tutorial: TutorialEntry = {
  game: "SLOPFIGHT",
  ambient: "confetti",
  script,
  timing,
  load: () => import("./scene").then((module) => module.scene),
};
