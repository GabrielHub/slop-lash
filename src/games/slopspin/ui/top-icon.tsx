"use client";

import { memo } from "react";
import { drawTop } from "./draw";
import css from "./spin.module.css";

export const TopIcon = memo(function TopIcon({ seat }: { seat: number }) {
  return (
    <canvas
      width={384}
      height={384}
      className={css.number}
      aria-label={"Top " + (seat + 1)}
      ref={(node) => {
        const ctx = node?.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(1.18, 0, 0, 1.18, 192, 198);
        ctx.clearRect(-180, -180, 360, 360);
        drawTop(ctx, seat, 0.26, false, -0.16);
      }}
    />
  );
});
