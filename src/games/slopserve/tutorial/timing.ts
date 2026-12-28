import { arcadeLesson } from "../../../tutorial/arcade";
import { GAME_POINT, PRESSURE_STEP } from "../constants";

export const { script, timing } = arcadeLesson([
  {
    id: "teams",
    chapter: "Court",
    say: `Coral against Aqua. First team to ${GAME_POINT} points wins.`,
  },
  {
    id: "aim",
    say: "Auto aim changes sides. Tap a lane to lock it, or hold and drag to steer one shot.",
  },
  {
    id: "swing",
    chapter: "Swing",
    say: "Tap Swing, or enable motion. Hold on tight and use a small wrist flick.",
  },
  {
    id: "timing",
    say: "Watch your name on the TV. Tap, release or flick when the banner turns green.",
  },
  {
    id: "lanes",
    chapter: "Smash",
    say: "In doubles, only the player in the target lane can return the ball.",
  },
  {
    id: "read",
    say: "See READ? Pick where your rival will hit. A good read buys time and bonus Heat.",
  },
  {
    id: "heat",
    say: `Fill your Heat meter to smash. From shot ${PRESSURE_STEP}, hit perfect or get a good read.`,
  },
]);
