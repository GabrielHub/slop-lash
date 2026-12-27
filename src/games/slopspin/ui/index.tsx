"use client";

import { rankBy } from "@/games/core/player-rankings";
import { GAME_META } from "@/games/meta";
import { modeOf, useModeView, useRoom } from "@/room/context";
import { useGrowthCue } from "@/room/effects";
import type { GameUi } from "@/room/game-ui";
import { useMoment } from "@/room/moment";
import { tutorial } from "../tutorial/entry";
import { Arena } from "./arena";
import { COLORS, drawTop } from "./draw";
import css from "./spin.module.css";

function TopIcon({ seat }: { seat: number }) {
  return (
    <canvas
      width={180}
      height={180}
      className={css.number}
      aria-label={"Top " + (seat + 1)}
      ref={(node) => {
        const ctx = node?.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(0.6, 0, 0, 0.6, 90, 90);
        ctx.clearRect(-150, -150, 300, 300);
        drawTop(ctx, seat, 0, false);
      }}
    />
  );
}

function Scoreboard({ phone }: { phone: boolean }) {
  const {
    view: { room, players, me },
  } = useRoom();
  const { seats, winners, spin } = useModeView("SLOPSPIN");
  const final = room.status === "FINISHED";
  const ranks = rankBy(players, (p) => (final ? p.score : spin[seats.indexOf(p.id)]));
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
    <section className={css.results}>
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
              {!final && <span>{spin[seat]}%</span>}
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

function StageEffects() {
  const {
    view: { room },
  } = useRoom();
  const { ready } = useModeView("SLOPSPIN");
  useGrowthCue(
    ready.filter(Boolean).length,
    room.phaseGeneration,
    "submitted",
    room.phase === "LAUNCH",
  );
  return null;
}

export const slopspinUi: GameUi = {
  name: GAME_META.SLOPSPIN.name,
  tagline: GAME_META.SLOPSPIN.tagline,
  theme: GAME_META.SLOPSPIN.theme,
  ambient: "stars",
  tutorial,
  howTo: ["Swipe far to launch", "Dash into rival tops", "Most spin wins the round"],
  Stage: () => <Screen phone={false} />,
  Controller: () => <Screen phone />,
  StageEffects,
  phaseLabel: ({ room }) =>
    room.phase === "LAUNCH"
      ? "Launch"
      : room.phase === "BATTLE"
        ? "Battle"
        : room.phase === "RESULT"
          ? "Results"
          : "Final",
  advanceLabel: ({ room }) =>
    room.phase === "LAUNCH"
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
    return !!me && !!mode && view.room.phase === "LAUNCH" && !mode.ready[mode.seats.indexOf(me)];
  },
  playsOwnPhaseCue: ({ room }) => room.phase === "RESULT" || room.status === "FINISHED",
  ambientEnergy: ({ room }) => (room.phase === "BATTLE" ? "hype" : "calm"),
};
