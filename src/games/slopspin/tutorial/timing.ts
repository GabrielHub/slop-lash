import { arcadeLesson } from "../../../tutorial/arcade";
import { TOTAL_ROUNDS, ULT_READY_MS } from "../constants";

export const { script, timing } = arcadeLesson([
  {
    id: "tops",
    chapter: "Build",
    say: "Pick a Basic, a Skill and an Ult. Lock them in for the whole match.",
  },
  {
    id: "launch",
    chapter: "Launch",
    say: "Find your color and swipe to launch. A longer swipe gives you more spin.",
  },
  {
    id: "basic",
    chapter: "Attack",
    say: "Your top steers itself. Tap Rush or Hook to strike the nearest rival.",
  },
  { id: "counter", say: "Time your Skill. Counter reflects a hit. Burst pushes nearby tops away." },
  {
    id: "ult",
    chapter: "Ultimate",
    say: `Your Ult charges in ${ULT_READY_MS / 1000} seconds. Fire Comet or Vortex once per round.`,
  },
  {
    id: "ghost",
    chapter: "Ghost",
    say: "Knocked out? Tap the ring to plant a pulse. It shoves everyone nearby after a short delay.",
  },
  {
    id: "rim",
    chapter: "Ring out",
    say: "The rim turns red for the last five seconds. Knock rivals over it to send them flying.",
  },
  {
    id: "win",
    say: `Last top spinning or most spin at the bell wins. Most wins after ${TOTAL_ROUNDS} rounds takes the match.`,
  },
]);
