"use client";

import { useLayoutEffect, useState } from "react";
import { useModeView, useRoom } from "@/room/context";
import { buzz } from "@/room/moment/buzz";
import { OPENING_MS } from "../constants";
import { contactWindow } from "../rally";

// TV wordmark, phone light and haptic must agree even after a late mount.
export function useContact(enabled: boolean, vibrate = false) {
  const {
    view: { room },
    clockOffsetMs,
    live,
  } = useRoom();
  const { match } = useModeView("SLOPSERVE");
  const { phase, phaseGeneration, phaseStartedAt, step } = room;
  const [lit, setLit] = useState(-1);
  const opening = phase === "SERVE" && match.teams.every((team) => team.points === 0);
  const at =
    phase === "RALLY"
      ? match.flightMs - contactWindow(step, match).early
      : opening
        ? OPENING_MS
        : 0;
  useLayoutEffect(() => {
    if (!enabled || !at) return;
    const delay = phaseStartedAt - clockOffsetMs + at - Date.now();
    const pulse = window.setTimeout(
      () => {
        setLit(phaseGeneration);
        if (vibrate && live && delay > 0) buzz(52);
      },
      Math.max(0, delay),
    );
    return () => window.clearTimeout(pulse);
  }, [at, enabled, phaseGeneration, phaseStartedAt, clockOffsetMs, vibrate, live]);
  return { ready: enabled && (!at || lit === phaseGeneration), at };
}
