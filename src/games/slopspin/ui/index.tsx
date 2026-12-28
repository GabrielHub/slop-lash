"use client";

import { useEffect, useRef } from "react";
import { spinAudio } from "@/games/core/arcade-audio";
import { arenaModel, useArcadeWarmup } from "@/games/core/arcade-stage";
import { rankBy } from "@/games/core/player-rankings";
import { GAME_META } from "@/games/meta";
import { modeOf, useModeView, useRoom } from "@/room/context";
import { useGrowthCue } from "@/room/effects";
import type { GameUi } from "@/room/game-ui";
import { useMoment } from "@/room/moment";
import { tutorial } from "../tutorial/entry";
import { Arena, Bowl } from "./arena";
import { COLORS } from "./draw";
import { TopIcon } from "./top-icon";
import css from "./spin.module.css";

function Scoreboard({ phone }: { phone: boolean }) {
  const {
    view: { room, players, me },
  } = useRoom();
  const aim = useRef(null);
  const { seats, winners, spin, events } = useModeView("SLOPSPIN");
  const final = room.status === "FINISHED";
  const ranks = rankBy(players, (p) => {
    const seat = seats.indexOf(p.id);
    return final ? p.score : spin[seat] + (winners.includes(seat) ? 1 : 0);
  });
  const champions = ranks.filter(({ player, rank }) =>
    final ? rank === 1 && player.score > 0 : winners.includes(seats.indexOf(player.id)),
  );
  const winner = champions.length === 1 ? champions[0].player : null;
  const won = champions.some(({ player }) => player.id === me?.playerId);
  const tie = champions.length > 1;
  useMoment(
    [
      {
        at: 0,
        sound: final ? "game-over" : "winner-reveal",
        confetti: phone ? (won ? "personal" : undefined) : final ? "final" : undefined,
        haptic: won ? [18, 40, 40] : undefined,
      },
    ],
    { when: champions.length > 0 },
  );

  return (
    <section className={css.results} data-victory={!!winner && !phone}>
      {winner && !phone && (
        <div className={css.trophy} aria-hidden="true">
          <Bowl seat={-1} events={events} aim={aim} victor={seats.indexOf(winner.id)} />
        </div>
      )}
      <span className={css.label}>
        {final ? "Final standings" : "Round " + room.round + " result"}
      </span>
      <h2
        className={css.call}
        style={{ color: winner ? COLORS[seats.indexOf(winner.id)] : undefined }}
      >
        {winner
          ? phone && won
            ? "You win!"
            : winner.name + " wins!"
          : tie
            ? "Shared win!"
            : "No winner"}
      </h2>
      <ol>
        {ranks.map(({ player }) => {
          const seat = seats.indexOf(player.id);
          return (
            <li key={player.id} style={{ color: COLORS[seat] }}>
              <TopIcon seat={seat} />
              <b className={css.name}>{player.name}</b>
              {!final && <span>{winners.includes(seat) ? "+1" : spin[seat] + "%"}</span>}
              <strong>
                {player.score} {player.score === 1 ? "win" : "wins"}
              </strong>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Screen({ phone }: { phone: boolean }) {
  const {
    view: { room },
  } = useRoom();
  return room.phase === "RESULT" || room.status === "FINISHED" ? (
    <Scoreboard key={room.phase} phone={phone} />
  ) : (
    <Arena phone={phone} />
  );
}

const loadArena = () => import("./scene");

function StageEffects() {
  const {
    view: { room },
  } = useRoom();
  const { ready } = useModeView("SLOPSPIN");
  useArcadeWarmup(arenaModel, loadArena, spinAudio);
  useEffect(() => {
    if (room.phase !== "BATTLE") return;
    const motor = spinAudio.loop("rotor", { fadeIn: 0.12, gain: 0.65 });
    return () => motor.stop(0.16);
  }, [room.phase]);
  useGrowthCue(
    ready.filter(Boolean).length,
    room.phaseGeneration,
    "submitted",
    room.phase === "BUILD" || room.phase === "LAUNCH",
  );
  return null;
}

export const slopspinUi: GameUi = {
  name: GAME_META.SLOPSPIN.name,
  realtime: true,
  tagline: GAME_META.SLOPSPIN.tagline,
  theme: GAME_META.SLOPSPIN.theme,
  ambient: "stars",
  chrome: ({ room }) => ({
    stageRail: room.status === "LOBBY" || room.phase === "TUTORIAL",
    phoneBar: true,
  }),
  tutorial,
  howTo: ["Pick three abilities", "Swipe to launch and tap to attack", "Out? Plant ghost pulses"],
  Stage: () => <Screen phone={false} />,
  Controller: () => <Screen phone />,
  StageEffects,
  phaseLabel: ({ room }) =>
    room.phase === "BUILD"
      ? "Build"
      : room.phase === "LAUNCH"
        ? "Launch"
        : room.phase === "BATTLE"
          ? "Battle"
          : room.phase === "RESULT"
            ? "Results"
            : "Final",
  advanceLabel: ({ room }) =>
    room.phase === "BUILD"
      ? "Use defaults"
      : room.phase === "LAUNCH"
        ? "Skip round"
        : room.phase === "BATTLE"
          ? "Resolve battle"
          : room.round === room.totalRounds
            ? "Final scores"
            : "Next round",
  sceneKey: ({ room }) => (room.status === "PLAYING" ? "arena" : room.status),
  needsInput: (view) => {
    const mode = modeOf(view, "SLOPSPIN");
    const me = view.me?.playerId;
    return (
      !!me &&
      !!mode &&
      ["BUILD", "LAUNCH"].includes(view.room.phase) &&
      !mode.ready[mode.seats.indexOf(me)]
    );
  },
  playsOwnPhaseCue: ({ room }) => room.phase === "RESULT" || room.status === "FINISHED",
  ambientEnergy: ({ room }) => (room.phase === "BATTLE" ? "hype" : "calm"),
};
