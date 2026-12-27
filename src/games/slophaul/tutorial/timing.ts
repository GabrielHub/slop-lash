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
  { id: "team", say: "Call your moves. Two angled pulls can move the load straight across." },
  {
    id: "brake",
    chapter: "Landing",
    say: "Release to brake. Let the load settle inside the landing circle.",
  },
  { id: "clean", say: "Dodge the bumpers. Quick deliveries and clean runs earn bonus points." },
]);
