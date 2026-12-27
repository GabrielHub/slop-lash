"use client";

import { GAME_META } from "@/games/meta";
import type { GameUi } from "@/room/game-ui";
import { modeOf, useModeView, useRoom } from "@/room/context";
import { useCue } from "@/room/effects";
import { useMoment } from "@/room/moment/use-moment";
import { GAME_POINT } from "../constants";
import { champion, receiver } from "../rally";
import { tutorial } from "../tutorial/entry";
import { Controller, ControllerLobby } from "./controller";
import { Stage } from "./stage";

function StageEffects() {
  const { room } = useRoom().view;
  const { match } = useModeView("SLOPSERVE");
  useCue(
    room.phaseGeneration,
    match.shot === "smash" ? "stamp-slam" : match.shot === "perfect" ? "vote-reveal" : "submitted",
    room.phase === "RALLY",
  );
  useCue(room.phase, "winner-reveal", room.phase === "POINT");
  useMoment([{ at: 0, shake: "soft" }], {
    when: room.phase === "RALLY" && match.shot === "smash",
  });
  useMoment([{ at: 0, sound: "celebration", confetti: "final" }], {
    when: room.phase === "FINAL" && champion(match) >= 0,
  });
  return null;
}

export const slopserveUi: GameUi = {
  name: GAME_META.SLOPSERVE.name,
  theme: GAME_META.SLOPSERVE.theme,
  tagline: GAME_META.SLOPSERVE.tagline,
  howTo: ["Choose left or right", "Swing as the rings meet", "Build Heat for a smash"],
  ambient: "confetti",
  tutorial,
  Stage,
  Controller,
  ControllerLobby,
  StageEffects,
  chrome: (view) => ({ stageRail: view.room.status === "LOBBY", phoneBar: false }),
  sceneKey: () => "court",
  controllerSceneKey: () => "court",
  playsOwnPhaseCue: () => true,
  ownsStageClock: () => true,
  phaseLabel: ({ room }) => (room.phase === "RALLY" ? `Rally ×${room.step}` : room.phase),
  advanceLabel: ({ room, mode }) => {
    if (room.phase === "RALLY")
      return mode.kind === "SLOPSERVE" && mode.match.replayed ? null : "Replay point";
    return room.phase === "SERVE" ? "Auto-serve" : "Continue";
  },
  titleCard: ({ room, mode }) =>
    room.phase === "SERVE" &&
    mode.kind === "SLOPSERVE" &&
    mode.match.teams.every((team) => !team.points)
      ? {
          id: "opening",
          kicker: "SlopServe",
          title: `First to ${GAME_POINT}`,
          tone: "teal",
          hold: 0.65,
        }
      : null,
  needsInput: (view) => {
    const mode = modeOf(view, "SLOPSERVE");
    return (
      !!mode &&
      (view.room.phase === "SERVE" || view.room.phase === "RALLY") &&
      receiver(mode.match) === view.me?.playerId
    );
  },
};
