"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { useRoom } from "@/room/context";

type MotionApi = typeof DeviceMotionEvent & {
  requestPermission?: () => Promise<PermissionState>;
};

// Keep a lobby opt-in through the transition into play, only in this tab and match.
let enabledIn: string | null = null;

function strength(event: DeviceMotionEvent) {
  const acceleration = event.acceleration;
  const gravity = event.accelerationIncludingGravity;
  const rotation = event.rotationRate;
  const spin = Math.hypot(rotation?.alpha ?? 0, rotation?.beta ?? 0, rotation?.gamma ?? 0);
  const vector = acceleration?.x != null ? acceleration : gravity;
  if (vector?.x == null && rotation?.alpha == null) return null;
  const speed = Math.hypot(vector?.x ?? 0, vector?.y ?? 0, vector?.z ?? 0);
  const thrust = vector === gravity ? Math.abs(speed - 9.81) : speed;
  return Math.max(spin / 205, thrust / 10);
}

/** Detect a flick locally. Neutral re-arms the racket after the follow-through. */
export function MotionSwitch({ onSwing }: { onSwing: () => void }) {
  const { id } = useRoom().view.room;
  const [status, setStatus] = useState<"off" | "request" | "on" | "blocked">(() =>
    enabledIn === id ? "on" : "off",
  );
  const flick = useEffectEvent(onSwing);

  useEffect(() => {
    if (status !== "on") return;
    let armed = false;
    let available = false;
    let next = 0;
    const timeout = window.setTimeout(() => {
      if (!available) {
        enabledIn = null;
        setStatus("blocked");
      }
    }, 2_500);
    const sample = (event: DeviceMotionEvent) => {
      const amount = strength(event);
      if (amount === null) return;
      available = true;
      if (amount < 0.35) armed = true;
      if (!armed || amount < 1 || event.timeStamp < next || document.hidden) return;
      next = event.timeStamp + 600;
      armed = false;
      flick();
    };
    window.addEventListener("devicemotion", sample);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("devicemotion", sample);
    };
  }, [status]);

  async function toggle() {
    if (status === "on") {
      enabledIn = null;
      setStatus("off");
      return;
    }
    setStatus("request");
    try {
      const motion: MotionApi | undefined = window.DeviceMotionEvent;
      if (
        !window.isSecureContext ||
        !motion ||
        (motion.requestPermission && (await motion.requestPermission()) !== "granted")
      ) {
        setStatus("blocked");
        return;
      }
      enabledIn = id;
      setStatus("on");
    } catch {
      setStatus("blocked");
    }
  }

  return (
    <div className="text-center">
      <button
        type="button"
        onClick={() => void toggle()}
        aria-pressed={status === "on"}
        className="min-h-11 cursor-pointer rounded-full border border-current px-5 font-semibold"
        disabled={status === "request"}
      >
        {status === "on"
          ? "Motion on · Turn off"
          : status === "request"
            ? "Allow motion…"
            : "Enable motion"}
      </button>
      <p className="mt-2 text-sm opacity-85" role="status">
        {status === "blocked"
          ? "Motion unavailable. Tap to play."
          : status === "on"
            ? "Grip firmly. Use a small wrist flick."
            : "Tap to play, or try a wrist flick."}
      </p>
    </div>
  );
}
