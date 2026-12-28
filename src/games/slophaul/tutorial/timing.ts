import { arcadeLesson } from "../../../tutorial/arcade";

export const { script, timing } = arcadeLesson([
  {
    id: "crew",
    chapter: "The crew",
    say: "One crane, three deliveries. Each phone works a different cable.",
  },
  {
    id: "pull",
    chapter: "Your winch",
    say: "Hold Pull to move along your arrow. Ease out goes the other way.",
  },
  { id: "team", say: "Work two winches together to lift the cargo over red bumpers." },
  {
    id: "brake",
    chapter: "Landing",
    say: "Everyone let go to brake and lower the cargo into the green ring.",
  },
  {
    id: "clean",
    say: "Fast and clean earns extra. Hit a bumper? Land in the gold center to win back fifty points.",
  },
]);
