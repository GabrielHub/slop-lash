/** The longest player name; longer ones are cut. */
export const MAX_PLAYER_NAME_LENGTH = 20;

/** The longest answer or chat message a player (or AI) can submit. */
export const MAX_ANSWER_LENGTH = 200;

/**
 * How long after the end a finished game still hands host controls to someone
 * online, so "Play again" never dies with a host who walked off at the results.
 */
export const REMATCH_WINDOW_MS = 30 * 60_000;

/** The slowest presence heartbeat the server accepts. */
export const MAX_HEARTBEAT_INTERVAL_MS = 30_000;

/** Sentinel response text indicating a player forfeited (did not submit in time). */
export const FORFEIT_MARKER = "[forfeit]";

/**
 * The forfeit sentinel shares the response text column with player-authored text,
 * so submit boundaries must reject text that would impersonate it. Scoring treats a
 * forfeited response as an uncontested loss, which a player could otherwise claim by
 * typing the marker themselves.
 */
export function isForfeitMarker(text: string): boolean {
  return text === FORFEIT_MARKER;
}
