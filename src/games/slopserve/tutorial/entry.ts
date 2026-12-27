import type { TutorialEntry } from "@/tutorial/spec";
import { script, timing } from "./timing";

export const tutorial: TutorialEntry = {
  game: "SLOPSERVE",
  ambient: "confetti",
  script,
  timing,
  load: () => import("./scene").then((module) => module.scene),
};
