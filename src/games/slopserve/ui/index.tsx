"use client";

import { useEffect } from "react";
import { assetUrl } from "@/lib/asset-url";
import { createSoundBank } from "@/lib/sounds";
import { bounceAt } from "./match-frame";
import { GAME_META } from "@/games/meta";
import type { GameUi } from "@/room/game-ui";
import { modeOf, useModeView, useRoom } from "@/room/context";
import { useCue } from "@/room/effects";
import { useMoment } from "@/room/moment/use-moment";
import { GAME_POINT } from "../constants";
import { champion, contactWindow, opposite, receiver } from "../rally";
import { tutorial } from "../tutorial/entry";
import { Controller, ControllerLobby } from "./controller";
import { Stage } from "./stage";

const foley = createSoundBank("slopserve", {
  strike: { src: assetUrl("/sfx/slopfight/fight-strike-1.mp3") },
  smash: { src: assetUrl("/sfx/slopfight/fight-strike-3.mp3") },
  bounce: { src: assetUrl("/sfx/slopfight/foundry-pop-1.mp3") },
});

function StageEffects() {
  const {
    view: { room },
    clockOffsetMs,
    live,
  } = useRoom();
  const { match } = useModeView("SLOPSERVE");
  const { teams, turn, shot, flightMs } = match;
  const source = teams[opposite(turn)].lane;
  const target = teams[turn].lane;
  const { phase, phaseStartedAt, step } = room;
  const bounce = bounceAt(flightMs, contactWindow(step, match).early);
  useEffect(() => {
    if (live) foley.preload();
  }, [live]);
  // Keep the bounce on the ball's clock. Late viewers skip past impacts.
  useEffect(() => {
    if (!live || phase !== "RALLY") return;
    const elapsed = Date.now() + clockOffsetMs - phaseStartedAt;
    if (elapsed >= bounce) return;
    const id = window.setTimeout(
      () =>
        foley.play("bounce", {
          pan: target ? 0.45 : -0.45,
          gain: 0.64,
          semitones: -3,
        }),
      bounce - elapsed,
    );
    return () => window.clearTimeout(id);
  }, [phase, phaseStartedAt, clockOffsetMs, live, bounce, target]);
  useMoment(
    [
      {
        at: 0,
        run: () =>
          foley.play(shot === "smash" ? "smash" : "strike", {
            pan: source ? 0.45 : -0.45,
            gain: 0.75,
            semitones: shot === "smash" ? 2 : shot === "perfect" ? 9 : 6,
          }),
        shake: shot === "smash" ? "soft" : undefined,
      },
    ],
    { when: phase === "RALLY" },
  );
  useCue(room.phase, "winner-reveal", room.phase === "POINT");

  useMoment([{ at: 0, sound: "celebration", confetti: "final" }], {
    when: room.phase === "FINAL" && champion(match) >= 0,
  });
  return null;
}

export const slopserveUi: GameUi = {
  name: GAME_META.SLOPSERVE.name,
  theme: GAME_META.SLOPSERVE.theme,
  tagline: GAME_META.SLOPSERVE.tagline,
  howTo: ["Tap on green or hold, aim and release", "Read the next lane", "Build Heat together"],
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
