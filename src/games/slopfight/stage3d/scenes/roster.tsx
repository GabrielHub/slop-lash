"use client";

// ROSTER: the line-up. All four champions hop off their pedestals and walk
// out together, a step apart (hops, slithers, flies: each creature's own
// gait), to their roster marks on the roster wide (the base shot). Each card
// rises behind its champion as it arrives, and The Voice has one line for
// the round: where it is and who opens it. Each champion was introduced when
// it was forged, so nobody gets a second introduction here.
//
// The schedule is pure (walk.ts: rosterSchedule) and keyed to the phase
// clock, so a stage that mounts mid-phase shows the walk-out already done
// (cards up, no repeated line).

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Vector3 } from "three";
import { getArena } from "../../arenas";
import { signatureMove, type Champion } from "../../sheet";
import { TOY_COLOR_VALUES } from "../../vocab";
import { useStage } from "../services";
import { Card, faceZ } from "../ui3d/card";
import { MoveRow } from "../ui3d/chips";
import { UI_COLORS } from "../ui3d/materials";
import { stageSfx } from "../ui3d/sound";
import { fitTextSize, StageText } from "../ui3d/text";
import { WalkingChampion } from "./champions";
import { cameraPoint, nodePoint, pedestalTop, SceneMarquee, usePhaseSeconds, useSceneData, yawToward } from "./common";
import { ScoreboardSign, type PhaseSceneProps } from "./phase-scene";
import type { SceneFighter } from "./scene-data";
import { pedestalWalk, ROSTER_LINE_S, rosterSchedule, walkDuration, type RosterBeat, type WalkPath } from "./walk";
import type { ArenaNodes } from "../arena/nodes";

/** Roster card size (world units) and how far upstage of its mark it stands. */
export const ROSTER_CARD_W = 1.4;
export const ROSTER_CARD_H = 0.76;
const CARD_BEHIND = 0.95;
/** Room left between the card's top and the top of the roster wide's frame. */
const CARD_TOP_MARGIN = 0.32;
/** The card's centre never drops below this (it stands above the champions' heads). */
const CARD_MIN_Y = 1.6;

/** A mark for a slot (world, on the floor). */
export function rosterMark(nodes: ArenaNodes | null, slot: number): [number, number, number] {
  const mark = nodes?.marks.roster[slot];
  const point = nodePoint(mark, [-2.25 + 1.5 * slot, 0, -0.4]);
  return [point[0], 0, point[2]];
}

interface Walker {
  fighter: SceneFighter;
  champion: Champion;
  path: WalkPath;
  mark: [number, number, number];
  point: Vector3;
}

export function RosterScene({ input, nodes }: PhaseSceneProps) {
  const services = useStage();
  const data = useSceneData({ feeds: false });
  const phaseSeconds = usePhaseSeconds(input);
  const round = input.round;

  // Who walks, in slot order, and their paths.
  const fighters = useMemo(() => (data?.fighters ?? []).filter((fighter) => fighter.champion), [data]);
  const fighterKey = fighters.map((fighter) => `${fighter.id}:${fighter.version}`).join("|");
  const shot = useMemo(() => rosterCamera(nodes), [nodes]);
  const camera = useMemo(() => cameraPoint(nodes, "Cam_Roster", [0, 1.9, 6.6]), [nodes]);
  const walkers = useMemo<Walker[]>(
    () =>
      fighters.map((fighter) => {
        const mark = rosterMark(nodes, fighter.slot);
        const path = pedestalWalk(pedestalTop(nodes, fighter.slot), mark, yawToward(mark, camera));
        return { fighter, champion: fighter.champion!, path, mark, point: new Vector3(...path.from) };
      }),
    // Rebuilt only when the cast or the set changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fighterKey, nodes, camera],
  );
  const beats = useMemo(() => rosterSchedule(walkers.map((walker) => walkDuration(walker.path))), [walkers]);

  // The Voice's one line for the round: where it is, and who opens it.
  const opener = useMemo(() => {
    const first = (data?.mode.fights ?? []).filter((fight) => fight.round === round).toSorted((x, y) => x.step - y.step)[0];
    const name = (id: string | undefined) => fighters.find((fighter) => fighter.id === id)?.champion?.name;
    const a = name(first?.a);
    const b = name(first?.b);
    return a && b ? { a, b } : null;
  }, [data, fighters, round]);
  const line = useMemo(() => services.voice.voice.lineup(round, input.arena, opener), [services, round, input.arena, opener]);
  useEffect(() => {
    if (line) services.voice.prefetch(line);
  }, [services, line]);

  // Cards up so far (state: they mount as they rise); those already up at mount skip the rise.
  const mountedAt = useRef<number | null>(null);
  const [cards, setCards] = useState<readonly boolean[]>([]);
  const cardKey = useRef("");
  const fired = useRef({ arrived: new Set<number>(), said: false });

  useFrame(() => {
    const t = phaseSeconds();
    if (mountedAt.current === null) mountedAt.current = t;
    const up = beats.map((beat) => t >= beat.cardAt);
    const key = up.map(Number).join("");
    if (key !== cardKey.current) {
      cardKey.current = key;
      setCards(up);
    }
    if (!fired.current.said && t >= ROSTER_LINE_S) {
      fired.current.said = true;
      if (line && t < ROSTER_LINE_S + 3) services.voice.say(line);
    }
    beats.forEach((beat, index) => {
      if (fired.current.arrived.has(index) || t < beat.arrive) return;
      fired.current.arrived.add(index);
      // The crowd greets each arrival (not the ones a late mount missed).
      if (t < beat.arrive + 1) {
        services.cheer(0.4);
        stageSfx(services).play("crowdCheer", { intensity: 0.3, gain: 0.4 });
      }
    });
  });

  const arenaName = getArena(input.arena).name;
  return (
    <>
      {!cards.some(Boolean) && <SceneMarquee nodes={nodes} text="THE ROSTER" sub={`Round ${round} · ${arenaName}`} />}
      <ScoreboardSign nodes={nodes} lines={[`ROUND ${round}`, arenaName.toUpperCase()]} />
      {walkers.map((walker, index) => (
        <WalkingChampion
          key={walker.fighter.id}
          champion={walker.champion}
          path={walker.path}
          point={walker.point}
          seed={walker.fighter.slot + 1}
          time={() => phaseSeconds() - (beats[index]?.start ?? 0)}
        />
      ))}
      {walkers.map((walker, index) =>
        cards[index] ? (
          <RosterCard
            key={walker.fighter.id}
            fighter={walker.fighter}
            champion={walker.champion}
            mark={walker.mark}
            shot={shot}
            settled={isSettled(beats[index], mountedAt.current)}
          />
        ) : null,
      )}
    </>
  );
}

function isSettled(beat: RosterBeat | undefined, mountedAt: number | null): boolean {
  return !!beat && mountedAt !== null && mountedAt > beat.cardAt + 1.2;
}

/** The top of a camera's frame (world y) at a horizontal distance, for an anchor looking down at its target. */
export function frameTopAt(camera: { position: readonly number[]; target: readonly number[]; fov: number }, distance: number): number {
  const [cx, cy, cz] = camera.position as [number, number, number];
  const [tx, ty, tz] = camera.target as [number, number, number];
  const pitch = Math.atan2(cy - ty, Math.hypot(tx - cx, tz - cz));
  const up = (camera.fov * Math.PI) / 360 - pitch;
  return cy + distance * Math.tan(up);
}

/**
 * Where a champion's roster card stands (world): upstage of its mark, as
 * high as the roster wide allows (its top a margin under the frame's top
 * edge) so it clears the champions' heads.
 */
export function rosterCardPosition(mark: readonly number[], camera: RosterCamera): [number, number, number] {
  const z = mark[2]! - CARD_BEHIND;
  const distance = Math.hypot(mark[0]! - camera.position[0]!, z - camera.position[2]!);
  const y = Math.max(CARD_MIN_Y, frameTopAt(camera, distance) - CARD_TOP_MARGIN - ROSTER_CARD_H / 2);
  return [mark[0]!, y, z];
}

export interface RosterCamera {
  position: readonly number[];
  target: readonly number[];
  /** Vertical field of view, degrees. */
  fov: number;
}

/** Cam_Roster as plain numbers (the garage's anchor when the set has none). */
export function rosterCamera(nodes: ArenaNodes | null): RosterCamera {
  const anchor = nodes?.cameras.Cam_Roster;
  if (!anchor) return { position: [0, 1.9, 6.6], target: [0, 0.6, -0.4], fov: 38 };
  return { position: anchor.position.toArray(), target: anchor.target.toArray(), fov: anchor.fov };
}

interface RosterCardProps {
  fighter: SceneFighter;
  champion: Champion;
  mark: readonly number[];
  shot: RosterCamera;
  settled: boolean;
}

/** The line-up spotlights one signature move. Full stats stay on the phone. */
export function RosterCard({ fighter, champion, mark, shot, settled }: RosterCardProps) {
  const W = ROSTER_CARD_W;
  const H = ROSTER_CARD_H;
  const position = rosterCardPosition(mark, shot);
  const yaw = yawToward(position, shot.position);
  const palette = champion.palette;
  const primary = TOY_COLOR_VALUES[palette.primary].hex;
  const owner = fighter.ownerName ? `by ${fighter.ownerName}` : "House champion";
  const move = signatureMove(champion);
  const z = faceZ();
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <Card
        enter={settled ? "none" : "rise"}
        enterDistance={2.6}
        width={W}
        height={H}
        accent={primary}
        title={champion.name}
        bandHeight={0.25}
        titleSize={fitTextSize(champion.name, W * 0.86, 0.16)}
        seed={fighter.slot + 3}
        idle={0.5}
        glow={0.14}
      >
        <Suspense fallback={null}>
          <StageText
            size={fitTextSize(owner, W * 0.88, 0.105)}
            color={UI_COLORS.ink}
            outline={0}
            glow={0.12}
            position={[0, -0.008, z + 0.006]}
            castShadow={false}
          >
            {owner}
          </StageText>
        </Suspense>
        <MoveRow
          name={move.name}
          type={move.type}
          width={W - 0.24}
          size={0.112}
          position={[0, -0.212, z + 0.004]}
          appearDelay={settled ? 0 : 0.48}
          sound={!settled}
        />
      </Card>
    </group>
  );
}
