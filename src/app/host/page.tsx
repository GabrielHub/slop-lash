import { HostFromQuery } from "./host-from-query";

/** `/host?game=QUIZSLOP` preselects a game, e.g. from a finished game's "Play again". */
export default function HostPage() {
  return <HostFromQuery />;
}
