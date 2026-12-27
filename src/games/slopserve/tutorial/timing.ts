import { arcadeLesson } from "../../../tutorial/arcade";
import { GAME_POINT } from "../constants";

export const { script, timing } = arcadeLesson([
  {
    id: "teams",
    chapter: "Court",
    say: `Coral against Aqua. First team to ${GAME_POINT} points wins.`,
  },
  {
    id: "aim",
    say: "Auto aim changes sides. Tap a lane to lock your aim, then tap again for auto.",
  },
  {
    id: "swing",
    chapter: "Swing",
    say: "Tap Swing, or enable motion. Hold on tight and use a small wrist flick.",
  },
  {
    id: "timing",
    say: "When it’s your turn, swing as the rings meet. Too early or late costs a point.",
  },
  {
    id: "lanes",
    chapter: "Smash",
    say: "In doubles, only the player in the target lane can return the ball.",
  },
  {
    id: "read",
    say: "See Read the return? Guess the lane before your rival hits for more time and bonus Heat.",
  },
  {
    id: "heat",
    say: "Perfect returns build Heat faster. Fill the meter to smash your next return.",
  },
]);
