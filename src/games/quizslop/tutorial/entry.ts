import type { TutorialEntry } from "@/tutorial/spec";
import { practice } from "./practice";
import { script } from "./script";
import { timing } from "./timing";

export const tutorial: TutorialEntry = {
  game: "QUIZSLOP",
  ambient: "confetti",
  script,
  timing,
  practice,
  load: () => import("./scene").then((module) => module.scene),
};
