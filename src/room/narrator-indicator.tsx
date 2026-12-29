"use client";

import type { ReactNode } from "react";
import { activateAudio, type AudioStatus } from "@/lib/sounds";

export type NarratorStatus = "off" | "blocked" | "ready" | "generating" | "speaking" | "error";

/** What a game's narrator is doing, from its audio, its playback and its requests. */
export function narratorStatus({
  enabled,
  muted,
  audioStatus,
  speaking,
  generating,
  error,
}: {
  enabled: boolean;
  muted: boolean;
  audioStatus: AudioStatus;
  speaking: boolean;
  generating: boolean;
  error: string | null;
}): NarratorStatus {
  if (!enabled || muted) return "off";
  if (audioStatus === "error" || audioStatus === "unsupported") return "error";
  if (audioStatus !== "ready") return "blocked";
  if (speaking) return "speaking";
  if (generating) return "generating";
  return error ? "error" : "ready";
}

/**
 * A small round icon in the host stage's bottom-left corner, drawn by the
 * game (`children`). Its words live in the tooltip and for screen readers
 * only. When the browser blocks audio it becomes the one thing to tap.
 */
export function NarratorIndicator({
  status,
  labels,
  detail,
  className = "",
  children,
}: {
  status: NarratorStatus;
  labels: Record<Exclude<NarratorStatus, "off">, string>;
  /** Replaces the label in the tooltip: what went wrong. */
  detail: string | null;
  className?: string;
  children: ReactNode;
}) {
  if (status === "off") return null;
  if (status === "blocked") {
    return (
      <button
        type="button"
        onClick={() => void activateAudio()}
        className="fixed bottom-4 left-4 z-40 cursor-pointer rounded-full border border-edge bg-surface px-3 py-1.5 text-sm font-bold text-gold-ink"
      >
        {labels.blocked}
      </button>
    );
  }
  return (
    <output
      className={`fixed bottom-4 left-4 z-40 grid size-[2.5rem] place-items-center rounded-full border border-edge bg-surface ${className}`}
      title={detail ?? labels[status]}
      aria-label={labels[status]}
    >
      {children}
    </output>
  );
}
