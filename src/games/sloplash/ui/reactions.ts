"use client";

import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { canSubscribe, useRoom } from "@/room/context";
import type { SlPrompt } from "./data";

/** What a live vote's reaction queries ask for; null on fixtures and settled matchups. */
function useFeedArgs(prompt: SlPrompt) {
  const room = useRoom();
  const { view } = room;
  if (!canSubscribe(room) || view.room.phase !== "VOTING") return null;
  return {
    roomCode: view.room.code,
    phaseGeneration: view.room.phaseGeneration,
    promptId: prompt.id,
  };
}

/** Everyone's reactions; only the stage's floating effects need this subscription. */
export function useSloplashReactions(prompt: SlPrompt) {
  const args = useFeedArgs(prompt);
  const reactions = useQuery(api.sloplash.reactions.live, args ?? "skip");
  return args ? reactions : prompt.liveReactions;
}

/** The emojis this phone's player already sent; other players' taps never reach it. */
export function useMySloplashReactions(prompt: SlPrompt): string[] {
  const { capability } = useRoom();
  const args = useFeedArgs(prompt);
  const sent = useQuery(
    api.sloplash.reactions.mine,
    args && capability ? { ...args, capability } : "skip",
  );
  if (args) return sent ?? [];
  return prompt.liveReactions.filter(({ mine }) => mine).map(({ emoji }) => emoji);
}
