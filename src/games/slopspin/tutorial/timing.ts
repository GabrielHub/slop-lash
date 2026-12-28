import { arcadeLesson } from "../../../tutorial/arcade";
import { BATTLE_MS, OPEN_RIM_MS, TOTAL_ROUNDS, ULT_READY_MS } from "../constants";

export const { script, timing } = arcadeLesson([
  {
    id: "tops",
    chapter: "Build",
    say: "Pick a Basic, a Skill and an Ult. Lock them in for the whole match.",
  },
  {
    id: "launch",
    chapter: "Launch",
    say: "Swipe far for full spin, or tap Quick launch to aim straight at center.",
  },
  {
    id: "basic",
    chapter: "Attack",
    say: "Watch your lights on the TV. Tap the left pad to attack the nearest rival.",
  },
  {
    id: "counter",
    say: "Tap the middle pad for your Skill. Counter reflects hits. Burst blasts nearby tops away.",
  },
  {
    id: "ult",
    chapter: "Ultimate",
    say: `Your right pad turns gold after ${ULT_READY_MS / 1000} seconds. Fire your Ult once per round.`,
  },
  {
    id: "ghost",
    chapter: "Ghost",
    say: "Knocked out? Tap the ring to plant a pulse. It shoves everyone nearby after a short delay.",
  },
  {
    id: "rim",
    chapter: "Ring out",
    say: `The rim turns red for the last ${(BATTLE_MS - OPEN_RIM_MS) / 1000} seconds. Knock rivals over it to send them flying.`,
  },
  {
    id: "win",
    say: `Last top spinning or most spin at the bell wins. Most wins after ${TOTAL_ROUNDS} rounds takes the match.`,
  },
]);
