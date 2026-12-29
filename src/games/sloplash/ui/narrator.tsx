"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { useAction } from "convex/react";
import { motion } from "motion/react";
import { api } from "../../../../convex/_generated/api";
import { useAudioState } from "@/components/audio-controls";
import { NarratorPlaybackQueue } from "@/games/sloplash/narrator-audio";
import {
  buildHurryUpNarration,
  phaseNarration,
  type NarrationCue,
} from "@/games/sloplash/narrator-events";
import { BoundedSerialQueue } from "@/games/sloplash/narrator-request-queue";
import { setNarratorDucking } from "@/lib/sounds";
import { useModeView, useRoom } from "@/room/context";
import { NarratorIndicator, narratorStatus, type NarratorStatus } from "@/room/narrator-indicator";

const MAX_PENDING_NARRATIONS = 4;
const HURRY_UP_SECONDS = 15;

type NarrationTask = { capability: string; cue: NarrationCue; generation: number };

/**
 * Speaks cues through the host's speakers: the server writes and voices each
 * line, and clips play one after another. Turning the narrator off or muting
 * cuts whatever is queued; reaching the end only stops new lines.
 */
function useNarrator(capability: string | null, enabled: boolean, canSpeak: boolean) {
  const generate = useAction(api.narrator.generate);
  const generateRef = useRef(generate);
  useEffect(() => {
    generateRef.current = generate;
  }, [generate]);
  const [speaking, setSpeaking] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { muted, status: audioStatus } = useAudioState();
  const playback = useRef<NarratorPlaybackQueue | null>(null);
  const requests = useRef<BoundedSerialQueue<NarrationTask> | null>(null);
  const generation = useRef(0);
  const mounted = useRef(true);

  const stop = useCallback(() => {
    generation.current++;
    requests.current?.clear();
    playback.current?.clear();
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stop();
      playback.current?.destroy();
      playback.current = null;
      setNarratorDucking(false);
    };
  }, [stop]);

  useEffect(() => {
    if (!enabled || muted) stop();
  }, [enabled, muted, stop]);

  const queue = useCallback(() => {
    requests.current ??= new BoundedSerialQueue<NarrationTask>(
      MAX_PENDING_NARRATIONS,
      async (task) => {
        if (!mounted.current || task.generation !== generation.current) return;
        setGenerating(true);
        setError(null);
        try {
          const { audioBase64 } = await generateRef.current({
            capability: task.capability,
            eventType: task.cue.eventType,
            fallbackText: task.cue.fallbackText,
            ...(task.cue.generationContext
              ? { generationContext: task.cue.generationContext }
              : {}),
          });
          if (!mounted.current || task.generation !== generation.current) return;
          playback.current ??= new NarratorPlaybackQueue((active) => {
            setNarratorDucking(active);
            if (mounted.current) setSpeaking(active);
          });
          await playback.current.enqueueEncoded(audioBase64);
        } finally {
          if (mounted.current) setGenerating(false);
        }
      },
      (cause) => {
        const message =
          cause instanceof Error && cause.message.trim()
            ? cause.message
            : "Narrator speech generation failed";
        if (mounted.current) setError(message);
        console.warn("[narrator] speech generation failed:", cause);
      },
    );
    return requests.current;
  }, []);

  const ready = enabled && audioStatus === "ready";
  const narrate = useCallback(
    (cue: NarrationCue) => {
      // Muted, a line would be written, voiced and downloaded for nobody. `ready`
      // ignores the mute, so the phases passed meanwhile are not announced later.
      if (!ready || muted || !canSpeak || !capability || !cue.fallbackText.trim()) return;
      const dropped = queue().enqueue({ capability, cue, generation: generation.current });
      if (dropped)
        console.warn(`[narrator] dropped stale queued ${dropped.cue.eventType} narration`);
    },
    [ready, muted, canSpeak, capability, queue],
  );

  const status = narratorStatus({ enabled, muted, audioStatus, speaking, generating, error });

  return { narrate, ready: ready && canSpeak, status, error };
}

const LABELS: Record<Exclude<NarratorStatus, "off">, string> = {
  blocked: "Tap to enable narrator",
  error: "Narrator error",
  generating: "Narrator writing",
  ready: "Narrator ready",
  speaking: "Narrator speaking",
};

const BAR_HEIGHTS = [0.55, 0.9, 0.65, 0.8];
const BAR_DELAYS = [0, 0.12, 0.06, 0.18];

/** Bars that move while the narrator speaks, red on an error. */
function NarratorBars({ status, detail }: { status: NarratorStatus; detail: string | null }) {
  return (
    <NarratorIndicator
      status={status}
      labels={LABELS}
      detail={detail}
      className={status === "error" ? "text-fail" : "text-teal"}
    >
      <span className="flex h-[1rem] w-[1.1rem] items-end justify-between" aria-hidden="true">
        {BAR_HEIGHTS.map((height, index) => (
          <motion.span
            key={index}
            className="w-[0.18rem] rounded-full bg-current"
            initial={false}
            animate={
              status === "speaking"
                ? {
                    height: [
                      "20%",
                      `${height * 100}%`,
                      "30%",
                      `${BAR_HEIGHTS[(index + 2) % BAR_HEIGHTS.length]! * 100}%`,
                      "20%",
                    ],
                  }
                : { height: `${30 + index * 10}%` }
            }
            transition={
              status === "speaking"
                ? { duration: 0.8, repeat: Infinity, delay: BAR_DELAYS[index], ease: "easeInOut" }
                : { duration: 0.3 }
            }
          />
        ))}
      </span>
    </NarratorIndicator>
  );
}

/**
 * The stage's side effects: the TTS narrator on the host's screen when the
 * room has it switched on. The matchup sounds belong to the moments now.
 */
export function SloplashStageEffects() {
  const { view, capability, clockOffsetMs } = useRoom();
  const mode = useModeView("SLOPLASH");
  const { room, me, players } = view;
  const enabled = Boolean(
    me?.isHost && room.ttsMode === "ON" && capability && room.status !== "LOBBY",
  );
  const { narrate, ready, status, error } = useNarrator(
    capability,
    enabled,
    room.status === "PLAYING",
  );

  const key = `${room.status}:${room.phase}:${room.round}:${room.step}`;

  const heard = useRef<{ key: string; phase: string } | null>(null);
  const announce = useEffectEvent(() => {
    const previous = heard.current?.phase ?? null;
    heard.current = { key, phase: room.phase };
    for (const cue of phaseNarration(room, mode, players, previous)) narrate(cue);
  });
  useEffect(() => {
    if (!ready) heard.current = null;
    else if (heard.current?.key !== key) announce();
  }, [ready, key]);

  useEffect(() => {
    if (!ready || room.phase !== "WRITING" || room.phaseDeadline === null) return;
    const delay = room.phaseDeadline - HURRY_UP_SECONDS * 1000 - (Date.now() + clockOffsetMs);
    if (delay < 0) return;
    const timer = window.setTimeout(() => narrate(buildHurryUpNarration(HURRY_UP_SECONDS)), delay);
    return () => window.clearTimeout(timer);
  }, [ready, room.phase, room.phaseDeadline, clockOffsetMs, narrate]);

  return <NarratorBars status={status} detail={error} />;
}
