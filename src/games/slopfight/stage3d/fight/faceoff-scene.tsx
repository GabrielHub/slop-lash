"use client";

// FACE_OFF: the stage slams the title and the names ("FACE-OFF" / "THE
// FINAL", PhaseScene's entry) and this scene opens under it on the
// letterboxed, Dutch-tilted `face_off_low`: both champions walk from their
// roster marks to their face-off marks together while The Voice reads each
// walk-on line (the Final and third place get their call first), the shot
// alternating sides; the arena's hazard card and the matchup notes take the
// spotlight one at a time, then leave the frame. Each side’s ring
// sits on the floor in its phone colour, and every bet arrives as the
// bettor's avatar tossed from the crowd onto the fighter they backed, with
// the count per side. The fighters end on the sim's spawns, so FIGHT starts
// where this ends.

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { MathUtils, Vector3, type Group, type PerspectiveCamera, type Vector3Tuple } from "three";
import type { Side } from "../../modifiers";
import type { Champion } from "../../sheet";
import { buildProxyDef, loadRapier } from "../../sim";
import type { ArenaNodes } from "../arena/nodes";
import { easeOutBack } from "../director/noise";
import { Creature, createDriver, type CreatureDriver } from "../creature/creature";
import type { ShotRequest } from "../director/director";
import type { PhaseSceneProps } from "../scenes/phase-scene";
import { useStage } from "../services";
import { Card } from "../ui3d/card";
import { clamp01, easeInOutCubic, easeOutCubic } from "../ui3d/motion";
import { placeOnScreen, screenDepth } from "../ui3d/screen";
import { Chip } from "../ui3d/chips";
import { SIDE_COLORS, UI_COLORS } from "../ui3d/materials";
import { stageSfx } from "../ui3d/sound";
import { AvatarToken, FaceCamera } from "../ui3d/tokens";
import { playerName, sheetsOf, useFightFeed, type FightFeed, type FightRow } from "./feed";
import { STAGE_SPECULAR_MIN_LIGHT } from "./fighters";
import { SideMarker } from "./hud";
import { FightMarquee, rosterMarkOf, spawnOf, useBaseShot } from "./parts";
import {
  cardBodySize,
  cardGap,
  chainFaceOffLines,
  FACE_OFF_PLAN,
  faceOffLines,
  HAZARD_H,
  HAZARD_W,
  NOTE_H,
  NOTE_W,
  notesOf,
  relevantHazard,
  SIDE_SWAP_S,
  SPOTLIGHT_IN_S,
  SPOTLIGHT_OUT_S,
  spotlightPlan,
  walkAt,
  type FaceOffPlan,
  type GapKind,
  type ScreenSpan,
  type WalkPath,
} from "./faceoff-plan";
import { voiceFightOf } from "./voice";

const SIDES: readonly Side[] = ["A", "B"];
const tmpP = new Vector3();
const tmpV = new Vector3();

// ---------------------------------------------------------------------------
// Timing
// ---------------------------------------------------------------------------

/** A champion's body box in its own frame (x to its side, z forward), from its physics proxy, a little padded. */
function sizeOf(champion: Champion): FighterSize {
  const def = buildProxyDef(champion);
  let minX = -0.1;
  let maxX = 0.1;
  let minZ = -0.1;
  let maxZ = 0.1;
  for (const body of def.bodies) {
    const [hx, , hz] = body.head;
    for (const [x, z] of [
      [hx, hz],
      [hx + body.tip[0], hz + body.tip[2]],
    ] as const) {
      minX = Math.min(minX, x - body.radius);
      maxX = Math.max(maxX, x + body.radius);
      minZ = Math.min(minZ, z - body.radius);
      maxZ = Math.max(maxZ, z + body.radius);
    }
  }
  const pad = 0.06;
  return { height: def.height, box: [minX - pad, maxX + pad, minZ - pad, maxZ + pad] };
}

// ---------------------------------------------------------------------------
// The scene
// ---------------------------------------------------------------------------

export function FaceOffScene({ input, nodes }: PhaseSceneProps) {
  const feed = useFightFeed();
  const fight = feed?.current ?? null;
  const sheets = feed && fight ? sheetsOf(feed, fight) : null;
  // Rapier is needed the moment FIGHT starts: load it now.
  useEffect(() => {
    void loadRapier().catch(() => {});
  }, []);
  if (!feed || !fight || !sheets?.A || !sheets.B) return <FaceOffWaiting nodes={nodes} />;
  return (
    <FaceOff key={fight.id} feed={feed} fight={fight} sheets={{ A: sheets.A, B: sheets.B }} phaseStartedAt={input.phaseStartedAt} nodes={nodes} />
  );
}

/** No fight data yet: the marquee and the low face-off framing on the empty marks. */
function FaceOffWaiting({ nodes }: { nodes: ArenaNodes | null }) {
  useBaseShot("face_off_low", { side: "A" });
  return <FightMarquee nodes={nodes} text="FACE-OFF" />;
}

interface FaceOffProps {
  feed: FightFeed;
  fight: FightRow;
  sheets: Record<Side, Champion>;
  phaseStartedAt: number | null;
  nodes: ArenaNodes | null;
}

function FaceOff({ feed, fight, sheets, phaseStartedAt, nodes }: FaceOffProps) {
  const services = useStage();
  const [startedAt] = useState(() => phaseStartedAt ?? services.clock.now);
  const elapsed = useRef(() => (services.clock.now - startedAt) / 1000).current;
  const plan = FACE_OFF_PLAN;
  const [mountedAt] = useState(() => elapsed());
  const arena = fight.arena;

  // Where each fighter enters from and stands.
  const sizes = useMemo(() => ({ A: sizeOf(sheets.A), B: sizeOf(sheets.B) }), [sheets.A, sheets.B]);
  const heights = useMemo(() => ({ A: sizes.A.height, B: sizes.B.height }), [sizes]);
  const slots = useMemo(() => {
    const slot = (id: string) => feed.fighters.find((fighter) => fighter.id === id)?.slot ?? null;
    return { A: slot(fight.a), B: slot(fight.b) };
  }, [feed.fighters, fight.a, fight.b]);
  const walks = useMemo(() => {
    const out = {} as Record<Side, WalkPath>;
    for (const side of SIDES) {
      const to = spawnOf(arena, side).position;
      const sign = side === "A" ? -1 : 1;
      let from = rosterMarkOf(nodes, slots[side]) ?? ([sign * 2.9, 0, 1.1] as [number, number, number]);
      if (Math.hypot(from[0] - to[0], from[2] - to[2]) < 0.5) from = [to[0] + sign * 1.3, 0, to[2] + 0.9];
      const control: Vector3Tuple = [(from[0] + to[0]) / 2, 0, Math.max(from[2], to[2]) + 0.9];
      out[side] = { from, control, to, window: plan.walk[side], restYaw: spawnOf(arena, side).yaw };
    }
    return out;
  }, [arena, nodes, slots, plan]);

  const drivers = useMemo<Record<Side, CreatureDriver>>(
    () => ({ A: createDriver([...walks.A.from], 0), B: createDriver([...walks.B.from], 0) }),
    // The drivers live for the face-off; walks only change if the set reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const chest = useMemo(() => {
    const point = { A: new Vector3(), B: new Vector3() };
    return {
      A: () => point.A.set(drivers.A.position[0], drivers.A.position[1] + heights.A * 0.55, drivers.A.position[2]),
      B: () => point.B.set(drivers.B.position[0], drivers.B.position[1] + heights.B * 0.55, drivers.B.position[2]),
    };
  }, [drivers, heights]);

  useFaceOffDirection({ plan, elapsed, chest });

  // The Voice: as the slam lands, each walk-on line in turn (or the call
  // while the matchup is still out; late walk-ons follow whatever was said).
  const voiced = useRef({ placed: new Set<string>(), endMs: 0 });
  useEffect(() => {
    const voice = services.voice;
    const voiceFight = voiceFightOf(feed, fight);
    if (!voiceFight) return;
    const said = voiced.current;
    const from = Math.max(startedAt + plan.callAt * 1000, said.endMs, services.clock.now + 250);
    const lines = faceOffLines(voice.voice.faceOff(voiceFight), fight.isFinal || fight.isThirdPlace);
    const { timed, endMs } = chainFaceOffLines(lines, said.placed, from);
    if (timed.length > 0) {
      for (const line of timed) said.placed.add(line.key);
      said.endMs = endMs;
      voice.schedule(timed);
    }
    const opening = voice.voice.fightStart(fight);
    if (opening) voice.prefetch([opening]);
    // Once per fight, and again when the walk-on lines arrive with the matchup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [services, fight.id, fight.walkOn, startedAt, plan]);

  return (
    <>
      {SIDES.map((side) => (
        <WalkingFighter key={side} champion={sheets[side]} driver={drivers[side]} walk={walks[side]} elapsed={elapsed} seed={side === "A" ? 11 : 23} />
      ))}
      {/* Each side's colour as the phones show it, on the floor under its fighter. */}
      {SIDES.map((side) => (
        <SideMarker key={side} side={side} champion={sheets[side]} arena={arena} root={chest[side]} height={heights[side]} chevron={false} />
      ))}
      {/* Own boundaries: cards and tokens arriving later (with new text) must not hide the walkers. */}
      <Suspense fallback={null}>
        <MatchupSpotlight fight={fight} sheets={sheets} plan={plan} mountedAt={mountedAt} elapsed={elapsed} drivers={drivers} sizes={sizes} />
      </Suspense>
      {SIDES.map((side) => (
        <Suspense key={side} fallback={null}>
          <Backers feed={feed} fight={fight} side={side} mark={walks[side].to} nodes={nodes} />
        </Suspense>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Direction
// ---------------------------------------------------------------------------

/**
 * The low face-off from the first frame (the stage's slam covers the cut),
 * framing both champions and the cards; once they stand it cuts to the other
 * side's angle every few seconds.
 */
function useFaceOffDirection({
  plan,
  elapsed,
  chest,
}: {
  plan: FaceOffPlan;
  elapsed: () => number;
  chest: Record<Side, () => Vector3>;
}) {
  const services = useStage();
  const framing = useMemo(
    () => (side: Side): ShotRequest => ({ side, targets: [chest.A, chest.B], focus: side === "A" ? 1 : 0 }),
    [chest],
  );
  const opening = useMemo(() => framing("A"), [framing]);
  const supersede = useBaseShot("face_off_low", opening);
  // The bars close in with the low face-off (not on a late open).
  useEffect(() => {
    if (elapsed() < 1.5) stageSfx(services).play("letterbox", { intensity: 0.6 });
  }, [services, elapsed]);
  const state = useRef({ side: "A" as Side, swapAt: plan.standAt + SIDE_SWAP_S });
  useFrame(() => {
    const t = elapsed();
    const s = state.current;
    if (t < s.swapAt || services.transitions.isPlaying()) return;
    s.side = s.side === "A" ? "B" : "A";
    s.swapAt = t + SIDE_SWAP_S;
    supersede();
    services.director.setBase("face_off_low", framing(s.side));
  }, -40);
}

// ---------------------------------------------------------------------------
// Walk-ons
// ---------------------------------------------------------------------------

function WalkingFighter({
  champion,
  driver,
  walk,
  elapsed,
  seed,
}: {
  champion: Champion;
  driver: CreatureDriver;
  walk: WalkPath;
  elapsed: () => number;
  seed: number;
}) {
  const services = useStage();
  const state = useRef({ arrived: false, smugUntil: 0 });
  useFrame((_, realDelta) => {
    const t = elapsed();
    const s = state.current;
    const u = walkAt(walk, t, tmpP, tmpV);
    driver.position[0] = tmpP.x;
    driver.position[1] = 0;
    driver.position[2] = tmpP.z;
    driver.velocity[0] = tmpV.x;
    driver.velocity[1] = 0;
    driver.velocity[2] = tmpV.z;
    const speed = Math.hypot(tmpV.x, tmpV.z);
    if (u <= 0) {
      // Waiting for its entrance: facing the room.
      driver.yaw = MathUtils.damp(driver.yaw, 0, 6, realDelta);
    } else if (u < 1) {
      if (speed > 0.05) driver.yaw = dampAngle(driver.yaw, Math.atan2(tmpV.x, tmpV.z), 10, realDelta);
    } else {
      driver.yaw = dampAngle(driver.yaw, walk.restYaw, 7, realDelta);
      if (!s.arrived) {
        s.arrived = true;
        s.smugUntil = t + 1.3;
        // Only a fresh arrival makes a sound (not the instant placement of a late open).
        if (t - walk.window[1] < 0.3) stageSfx(services).play("tap", { intensity: 0.5 });
      }
    }
    driver.anim = { locomotion: speed > 0.05 ? "walk" : "stand", speed, intent: s.arrived ? "idle" : "approach" };
    driver.expression = s.arrived && t < s.smugUntil ? "smug" : null;
  }, -45);
  return <Creature champion={champion} driver={driver} seed={seed} specularMinLight={STAGE_SPECULAR_MIN_LIGHT} />;
}

/** Damp an angle along the short way round. */
function dampAngle(from: number, to: number, lambda: number, dt: number): number {
  let delta = to - from;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return from + delta * (1 - Math.exp(-lambda * dt));
}

// ---------------------------------------------------------------------------
// The hazard card and the matchup notes
// ---------------------------------------------------------------------------

interface FighterSize {
  height: number;
  /** The body's [minX, maxX, minZ, maxZ] in its own frame (x to its side, z forward). */
  box: readonly [number, number, number, number];
}

const tmpCorner = new Vector3();
const tmpView = new Vector3();

/** A fighter's NDC x span and depth for this camera (its body box, turned to its facing). */
function screenSpan(camera: PerspectiveCamera, driver: CreatureDriver, size: FighterSize): ScreenSpan {
  let minX = Infinity;
  let maxX = -Infinity;
  const [x, y, z] = driver.position;
  // Local z (forward) is (sin yaw, cos yaw) in the world; local x is (cos yaw, -sin yaw).
  const sin = Math.sin(driver.yaw);
  const cos = Math.cos(driver.yaw);
  const [x0, x1, z0, z1] = size.box;
  for (const lx of [x0, x1]) {
    for (const lz of [z0, z1]) {
      for (const dy of [0, 1.05]) {
        tmpCorner.set(x + lx * cos + lz * sin, y + dy * size.height, z - lx * sin + lz * cos);
        tmpView.copy(tmpCorner).applyMatrix4(camera.matrixWorldInverse);
        if (tmpView.z > -0.05) continue;
        tmpCorner.project(camera);
        minX = Math.min(minX, tmpCorner.x);
        maxX = Math.max(maxX, tmpCorner.x);
      }
    }
  }
  tmpView.set(x, y + size.height * 0.5, z).applyMatrix4(camera.matrixWorldInverse);
  const depth = Math.max(0.1, -tmpView.z);
  return minX > maxX ? { minX: 0, maxX: 0, depth } : { minX, maxX, depth };
}

/** A spotlit note is this many view heights wide; the hazard card this wide. */
const SPOT_NOTE_W = 0.57;
const SPOT_HAZARD_W = 0.67;
/** The spotlight's centre: this high (NDC; between the top bar and The Voice's caption)... */
const SPOT_Y_NDC = 0.34;
/** ...and toward the open space between the fighters, at most this far off centre (NDC). */
const SPOT_X_NDC = 0.3;
/** Spotlit cards draw over the set from here (each takes 10), under the caption (950). */
const SPOT_ORDER = 700;
/** After camera direction, before the slam (0.6). */
const SPOT_PRIORITY = 0.56;

interface SpotlightCard {
  key: string;
  width: number;
  height: number;
  accent: string;
  title: string;
  body: string;
  bodySize: number;
  window: [number, number] | null;
  /** Its fighter (a note slides in from that side of the frame); null for the hazard (drops in). */
  side: Side | null;
  seed: number;
}

/** A single camera-facing card in the gap between the fighters, cleared before the next one. */
function MatchupSpotlight({
  fight,
  sheets,
  plan,
  mountedAt,
  elapsed,
  drivers,
  sizes,
}: {
  fight: FightRow;
  sheets: Record<Side, Champion>;
  plan: FaceOffPlan;
  mountedAt: number;
  elapsed: () => number;
  drivers: Record<Side, CreatureDriver>;
  sizes: Record<Side, FighterSize>;
}) {
  const services = useStage();
  const hazard = useMemo(() => relevantHazard(fight.arena, sheets.A, sheets.B), [fight.arena, sheets]);
  const notes = useMemo(() => notesOf(fight), [fight]);
  const pending = fight.matchup === "PENDING";
  const sfx = stageSfx(services);

  // When the notes were first seen: the mount, or the moment the matchup call finished.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const notesSeenAt = useMemo(() => Math.max(mountedAt, elapsed()), [pending]);
  const cards = useMemo<SpotlightCard[]>(() => {
    // The hazard right after the slam; the notes with it, or once they are in (the matchup call can finish mid-face-off).
    const windows = spotlightPlan(
      hazard ? `${hazard.title} ${hazard.card}` : null,
      pending ? null : notes.map((note) => `${sheets[note.side].name} ${note.line}`),
      plan.cardsAt,
      notesSeenAt,
    );
    const out: SpotlightCard[] = [];
    if (hazard) {
      out.push({
        key: "hazard",
        width: HAZARD_W,
        height: HAZARD_H,
        // The house's plum, like The Voice: teal and gold always mean a side.
        accent: UI_COLORS.plum,
        title: hazard.title,
        body: hazard.card,
        bodySize: cardBodySize(hazard.card, HAZARD_W, HAZARD_H, 0.056),
        window: windows.hazard,
        side: null,
        seed: 3,
      });
    }
    notes.forEach((note, index) => {
      const window = windows.notes[index];
      if (!window) return;
      out.push({
        key: note.key,
        width: NOTE_W,
        height: NOTE_H,
        accent: SIDE_COLORS[note.side],
        title: sheets[note.side].name,
        body: note.line,
        bodySize: cardBodySize(note.line, NOTE_W, NOTE_H, 0.058),
        window,
        side: note.side,
        seed: 7 + index,
      });
    });
    return out.filter((card) => card.window && card.window[1] + SPOTLIGHT_OUT_S > mountedAt);
  }, [hazard, pending, notes, notesSeenAt, mountedAt, sheets, plan.cardsAt]);

  const spotRoot = useRef<Group>(null);
  const spots = useRef<Record<string, Group | null>>({});
  const placed = useRef({ snap: true, kind: null as GapKind | null, spotX: 0 });
  const sounded = useRef(new Set<string>());
  useEffect(
    () =>
      services.events.on("cut", () => {
        placed.current.snap = true;
        placed.current.kind = null;
      }),
    [services],
  );
  useFrame((state, realDelta) => {
    const root = spotRoot.current;
    if (!root) return;
    const t = elapsed();
    // No cards during the walk or after the spotlight. Skip projecting both
    // body boxes and solving the camera gap on those frames.
    root.visible = cards.some(({ window }) => window && t >= window[0] && t < window[1] + SPOTLIGHT_OUT_S);
    if (!root.visible) return;
    const camera = state.camera as PerspectiveCamera;
    const aspect = camera.aspect || 16 / 9;
    const spans = { A: screenSpan(camera, drivers.A, sizes.A), B: screenSpan(camera, drivers.B, sizes.B) };
    const p = placed.current;
    // Prefer the space between faces. The card may overlap their bounding boxes
    // at the corners, where only a hand or a tail reaches.
    const gap = cardGap(spans.A, spans.B, SPOT_NOTE_W / aspect, (0.6 * SPOT_NOTE_W) / aspect, p.kind);
    p.kind = gap.kind;
    const cx = (gap.from + gap.to) / 2;
    const spotX = (MathUtils.clamp(cx, -SPOT_X_NDC, SPOT_X_NDC) * aspect) / 2;
    p.spotX = p.snap ? spotX : MathUtils.damp(p.spotX, spotX, 6, realDelta);
    p.snap = false;
    placeOnScreen(root, camera, screenDepth(camera, services.fx));
    const spotY = SPOT_Y_NDC / 2;
    for (const card of cards) {
      const node = spots.current[card.key];
      if (!node) continue;
      const window = card.window;
      if (!window || t < window[0] || t >= window[1] + SPOTLIGHT_OUT_S) {
        node.visible = false;
        continue;
      }
      node.visible = true;
      const [at, until] = window;
      const big = (card.side ? SPOT_NOTE_W : SPOT_HAZARD_W) / card.width;
      if (t < until) {
        // Slam in: from its fighter's side (the hazard from above), big, smashing down to size with a little overshoot.
        const k = clamp01((t - at) / SPOTLIGHT_IN_S);
        const slide = 1 - easeOutCubic(k);
        const span = card.side ? spans[card.side] : null;
        const from = span ? Math.sign((span.minX + span.maxX) / 2 - cx) : 0;
        node.position.set(p.spotX + from * 0.55 * slide, spotY + (card.side ? 0 : 0.3 * slide), 0);
        node.scale.setScalar(big * (1 + 0.45 * (1 - easeOutBack(k, 2.2))));
        node.rotation.set(0, 0, -0.05 * from * slide + 0.012 * Math.sin(t * 1.7 + card.seed));
        if (!sounded.current.has(card.key)) {
          sounded.current.add(card.key);
          sfx.play("tap", { intensity: 0.7, gain: 0.7 });
          sfx.play("trickWhiff", { intensity: 0.3, gain: 0.4 });
        }
        continue;
      }
      const k = easeInOutCubic(clamp01((t - until) / SPOTLIGHT_OUT_S));
      node.position.set(p.spotX, spotY + 0.08 * k, 0);
      node.scale.setScalar(big * (1 - k));
    }
  }, SPOT_PRIORITY);

  return (
    <group ref={spotRoot} name="matchup-spotlight">
      {cards.map((card, index) =>
        card.window ? (
          <group
            key={card.key}
            visible={false}
            ref={(group) => {
              spots.current[card.key] = group;
            }}
          >
            <Card
              width={card.width}
              height={card.height}
              accent={card.accent}
              title={card.title}
              body={card.body}
              bodySize={card.bodySize}
              enter="none"
              idle={0}
              realtime
              seed={card.seed}
              sound={false}
              overlay={SPOT_ORDER + index * 10}
            />
          </group>
        ) : null,
      )}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Bets
// ---------------------------------------------------------------------------

const TOKEN_GAP = 0.29;
const TOKENS_PER_ROW = 4;
/** Backers stand on the floor just downstage of their fighter (in frame in the low side shots). */
const TOKEN_Y = 0.14;
const TOKEN_DOWNSTAGE = 0.42;

/** The world position of a crowd member for a player (a stable pick), lifted to its head. */
function crowdSpot(nodes: ArenaNodes | null, playerId: string): Vector3Tuple {
  const crowd = nodes?.crowd ?? [];
  if (crowd.length === 0) return [0, 2.5, -6];
  let hash = 0;
  for (let i = 0; i < playerId.length; i += 1) hash = (hash * 31 + playerId.charCodeAt(i)) >>> 0;
  const member = crowd[hash % crowd.length]!;
  const point = member.getWorldPosition(new Vector3());
  return [point.x, point.y + 1.1, point.z];
}

/** One side's backers: an avatar token per bet, landed at the fighter's feet like a fan club, and the count. */
function Backers({
  feed,
  fight,
  side,
  mark,
  nodes,
}: {
  feed: FightFeed;
  fight: FightRow;
  side: Side;
  mark: Vector3Tuple;
  nodes: ArenaNodes | null;
}) {
  const ids = fight.bets[side];
  const [seen] = useState(() => new Set(ids));
  const count = ids.length;
  const spot = (index: number): Vector3Tuple => {
    const row = Math.floor(index / TOKENS_PER_ROW);
    const inRow = Math.min(TOKENS_PER_ROW, count - row * TOKENS_PER_ROW);
    const column = index % TOKENS_PER_ROW;
    return [mark[0] + (column - (inRow - 1) / 2) * TOKEN_GAP, TOKEN_Y, mark[2] + TOKEN_DOWNSTAGE + row * TOKEN_GAP];
  };
  return (
    <>
      {ids.map((id, index) => {
        const name = playerName(feed, id) ?? "?";
        // Bets already placed when the stage opened just pop in; new ones fly from the crowd.
        const fresh = !seen.has(id);
        return (
          <AvatarToken
            key={id}
            name={name}
            radius={0.12}
            position={spot(index)}
            flyFrom={fresh ? crowdSpot(nodes, id) : null}
            arcHeight={1.4}
            enter="pop"
            delay={fresh ? 0 : 0.12 * index}
            landSound={fresh ? "betPlaced" : null}
            seed={index + (side === "A" ? 1 : 11)}
          />
        );
      })}
      {count > 0 && (
        <FaceCamera position={[mark[0], TOKEN_Y + 0.26, mark[2] + TOKEN_DOWNSTAGE]}>
          <Chip key={count} label={`${count} BET${count === 1 ? "" : "S"}`} position={[0, 0, 0]} color={UI_COLORS.gold} textColor={UI_COLORS.ink} size={0.075} sound />
        </FaceCamera>
      )}
    </>
  );
}
