import { arcadeLesson } from "../../../tutorial/arcade";
import { DASH_MS, TOTAL_ROUNDS } from "../constants";

export const { script, timing } = arcadeLesson([
  {
    id: "tops",
    chapter: "Launch",
    say: "Find your color. Win by outlasting every other top in the ring.",
  },
  { id: "launch", say: "Swipe to launch. A longer swipe gives your top more spin." },
  {
    id: "dash",
    chapter: "Dash",
    say: `Swipe again to dash into a rival. Your dash recharges in ${DASH_MS / 1000} seconds.`,
  },
  { id: "bank", say: "You can also tap to aim. Bank off the wall and hit from the side." },
  {
    id: "counter",
    chapter: "Counter",
    say: "Tap Counter just before a hit to bounce a rival back. You get one per round.",
  },
  {
    id: "rim",
    chapter: "Ring out",
    say: "The rim turns red for the last five seconds. Knock a rival over it for a ring-out.",
  },
  {
    id: "win",
    say: `Most spin at the bell wins the round. Most wins after ${TOTAL_ROUNDS} rounds takes the match.`,
  },
]);
