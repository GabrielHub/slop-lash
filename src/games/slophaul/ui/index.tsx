"use client";

import { useQuery } from "convex/react";
import { harborModel, useArcadeWarmup } from "@/games/core/arcade-stage";
import { haulAudio } from "@/games/core/arcade-audio";
import { api } from "../../../../convex/_generated/api";
import { GAME_META } from "@/games/meta";
import { canSubscribe, useModeView, useRoom } from "@/room/context";
import type { GameUi } from "@/room/game-ui";
import { useMoment } from "@/room/moment";
import { usePhaseCountdown } from "@/room/timer";
import { HAUL_MS } from "../constants";
import { course, onCenter, type Rig } from "../rig";
import { tutorial } from "../tutorial/entry";
import { Cargo } from "./cargo";
import { Controls } from "./controls";
import { Field } from "./field";
import css from "./haul.module.css";

function StageBoard({ snapshot }: { snapshot: Rig }) {
  const {
    view: { room, players },
  } = useRoom();
  const { seats } = useModeView("SLOPHAUL");
  const { remaining } = usePhaseCountdown();
  return (
    <section className={css.stage}>
      <div className={css.table}>
        <Field snapshot={snapshot} ids={seats} remaining={remaining} />
        <h2 className={css.manifest}>
          <span>
            {room.round}/{room.totalRounds}
          </span>
          {course(room.round).name}
        </h2>
        <div className={css.status}>
          <span>Crew · {players[0]?.score ?? 0} pts</span>
          <b role="timer" className={css.time} data-urgent={remaining <= 5}>
            {remaining}s
          </b>
        </div>
      </div>
    </section>
  );
}

function Receipt({ phone }: { phone: boolean }) {
  const {
    view: { room, players },
  } = useRoom();
  const { rig, points, deliveries } = useModeView("SLOPHAUL");
  const final = room.status === "FINISHED";
  const success = final ? deliveries > 0 : rig.delivered;
  const title = final
    ? deliveries === room.totalRounds
      ? "Full haul!"
      : "Shift over"
    : success
      ? "Delivered!"
      : rig.at < HAUL_MS
        ? "Load skipped"
        : "Out of time";
  useMoment([
    {
      at: 0,
      sound: phone
        ? undefined
        : final
          ? "game-over"
          : success
            ? "winner-reveal"
            : "phase-transition",
      confetti: success ? (phone ? "personal" : final ? "final" : undefined) : undefined,
      haptic: success ? [20, 45, 45] : 55,
    },
  ]);
  const score = players[0]?.score ?? 0;
  const detail = !rig.bumps
    ? "Clean +50"
    : onCenter(rig, room.round)
      ? "Center save +50"
      : rig.bumps === 1
        ? "1 bump"
        : rig.bumps + " bumps";
  return (
    <section className={css.receipt}>
      <div className={css.ticket}>
        <small>{final ? "Crew total" : `Delivery ${room.round} / ${room.totalRounds}`}</small>
        <h2>{title}</h2>
        <div className={css.freight}>
          {(final ? [1, 2, 3] : [room.round]).map((round) => (
            <svg key={round} viewBox="-52 -56 104 108" aria-label={course(round).name}>
              <Cargo round={round} />
            </svg>
          ))}
        </div>
        <b>{final ? score : "+" + points} pts</b>
        <p>
          {final
            ? `${deliveries} of ${room.totalRounds} delivered`
            : success
              ? `${(rig.at / 1000).toFixed(1)}s · ${detail}`
              : room.round < room.totalRounds
                ? "New cargo coming up"
                : "Last load of the shift"}
        </p>
      </div>
    </section>
  );
}

function LiveHaul({ phone }: { phone: boolean }) {
  const {
    view: { room },
  } = useRoom();
  const { rig } = useModeView("SLOPHAUL");
  const data = useQuery(api.slophaul.play.rig, {
    gameId: room.id,
    generation: room.phaseGeneration,
    roomCode: room.code,
  });
  return phone ? (
    <Controls snapshot={data ?? rig} syncing={!data} />
  ) : (
    <StageBoard snapshot={data ?? rig} />
  );
}

function Screen({ phone }: { phone: boolean }) {
  const room = useRoom();
  const { rig } = useModeView("SLOPHAUL");
  if (room.view.room.phase !== "HAUL") return <Receipt phone={phone} />;
  if (canSubscribe(room)) return <LiveHaul phone={phone} />;
  return phone ? <Controls snapshot={rig} syncing={false} /> : <StageBoard snapshot={rig} />;
}

const loadHarbor = () => import("./harbor");

function StageEffects() {
  useArcadeWarmup(harborModel, loadHarbor, haulAudio);
  return null;
}

// The first timed lift starts as soon as the crew leaves the lobby.
function ControllerLobby() {
  const { live } = useRoom();
  useArcadeWarmup(live ? harborModel : null, loadHarbor);
  return <p className="text-center font-bold text-ink">Hold to pull. Let go to brake.</p>;
}

export const slophaulUi: GameUi = {
  name: GAME_META.SLOPHAUL.name,
  realtime: true,
  theme: GAME_META.SLOPHAUL.theme,
  tagline: GAME_META.SLOPHAUL.tagline,
  ambient: "stars",
  tutorial,
  howTo: [
    "Hold Pull or Ease out",
    "Work two winches to lift over bumpers",
    "All let go to land inside the green ring",
  ],
  Stage: () => <Screen phone={false} />,
  StageEffects,
  Controller: () => <Screen phone />,
  ControllerLobby,
  chrome: ({ room }) => ({ stageRail: room.status === "LOBBY", phoneBar: false }),
  ownsStageClock: () => true,
  playsOwnPhaseCue: ({ room }) => room.phase === "RESULT" || room.status === "FINISHED",
  phaseLabel: ({ room }) =>
    room.phase === "HAUL" ? "Hauling" : room.phase === "RESULT" ? "Delivery" : "Crew total",
  advanceLabel: ({ room }) =>
    room.phase === "HAUL"
      ? "Skip load"
      : room.round < room.totalRounds
        ? "Next load"
        : "Crew total",
};
