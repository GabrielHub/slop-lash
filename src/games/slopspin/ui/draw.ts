import { boosted, RIM, type Battle, type Vector } from "../battle";
import { GHOST_DELAY_MS, GHOST_RADIUS, OPEN_RIM_MS } from "../constants";

type Context = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
const TAU = Math.PI * 2;
export const EXTENT = 1200;
export const COLORS = ["#51eaff", "#ff7666", "#c8ff4d", "#cc9aff"];
const DARK = ["#125da4", "#a21c47", "#307b37", "#6527b3"];

function disk(ctx: Context, radius: number, paint: Paint, x = 0, y = 0) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = paint;
  ctx.fill();
}

function ring(ctx: Context, radius: number, width: number, paint: Paint, a = 0, b = TAU) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, a, b);
  ctx.lineWidth = width;
  ctx.strokeStyle = paint;
  ctx.stroke();
}

function plate(ctx: Context, paint: Paint, ...coords: number[]) {
  ctx.beginPath();
  ctx.moveTo(coords[0], coords[1]);
  for (let i = 2; i < coords.length; i += 2) ctx.lineTo(coords[i], coords[i + 1]);
  ctx.closePath();
  ctx.fillStyle = paint;
  ctx.fill();
}

function stops(gradient: CanvasGradient, colors: string[]) {
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}

function metal(ctx: Context, radius: number, ...colors: string[]) {
  return stops(ctx.createLinearGradient(-radius * 0.28, -radius, radius * 0.28, radius), colors);
}

function glow(ctx: Context, radius: number, ...colors: string[]) {
  return stops(ctx.createRadialGradient(0, 0, 0, 0, 0, radius), colors);
}

function sprite(size: number, extent: number, paint: (ctx: Context) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / (2 * extent), size / (2 * extent));
  paint(ctx);
  return canvas;
}

// Bake the entire arena once per resolution. The TV projects the world at
// a lower viewing angle. Phone taps stay in the same world coordinates.
export function bowl(size: number) {
  return sprite(size, EXTENT, (ctx) => {
    const steel = stops(ctx.createConicGradient(0, 0, 0), [
      "#384260",
      "#daecff",
      "#53648c",
      "#18223b",
      "#6081aa",
      "#172446",
      "#8bb8de",
      "#e1f8ff",
      "#536daf",
      "#223462",
      "#7598d3",
      "#384260",
    ]);
    disk(ctx, 1162, metal(ctx, 1150, "#5473a8", "#0a122e", "#1a2c53", "#04051b"), 0, 26);
    ring(ctx, 1156, 10, "#8599d6");
    disk(ctx, 1152, steel);
    disk(ctx, 1126, "#060e24");
    ring(ctx, 1080, 72, metal(ctx, 1100, "#385281", "#122648", "#0d172d", "#112954"));
    disk(ctx, 1024, glow(ctx, 1024, "#2d4d82", "#2c4373", "#142549", "#223460", "#090d28"));
    ring(ctx, 1026, 10, steel);
    ring(ctx, 982, 33, "#04132c");
    ring(ctx, 974, 5, "#6ab2de9f");
    // Rings and radial honing marks follow the bowl's curvature.
    for (let i = 1; i < 86; i++) ring(ctx, i * 11, 1.6, "#91d5ff0d");
    for (const radius of [314, 514, 715, 884]) {
      ring(ctx, radius, 9, "#0d12383b");
      ring(ctx, radius + 5, 4, "#95ddff33");
    }
    // The original centre crest is etched under the clearcoat. Two
    // indexing rings and alternating grip panels lead the eye to the rim.
    for (let i = 0; i < 48; i++) {
      ctx.rotate(TAU / 48);
      ring(ctx, 332, i % 4 ? 10 : 18, i % 4 ? "#98cafb3a" : "#b5dcff84", 0, 0.092);
      ring(ctx, 737, i % 12 ? 4 : 10, i % 12 ? "#98cafb38" : "#b5dcff81", 0, 0.114);
      if (i % 4) {
        plate(ctx, "#5b82d529", 743, -27, 859, -72, 865, 1, 747, 31);
        plate(ctx, "#440d6e28", 747, 37, 865, 6, 865, 18, 744, 47);
      }
    }
    // Fine skidding cuts scatter reflections without obscuring players.
    for (let i = 1; i < 196; i++) {
      const angle = i * 2.39996;
      const radius = 175 + ((i * 137) % 654);
      ring(
        ctx,
        radius,
        0.8 + (i % 3) * 0.32,
        i % 2 ? "#84b4fa1f" : "#07091e3b",
        angle,
        angle + 0.02 + 0.11 * (i % 5),
      );
    }
    for (let i = 0; i < 12; i++) {
      ctx.rotate(TAU / 12);
      plate(ctx, "#050d1f", 1027, -26, 1129, -65, 1151, 13, 1040, 47);
      plate(ctx, steel, 1040, -22, 1125, -56, 1146, 8, 1044, 39);
      disk(ctx, 23, "#06091f", 1089);
      disk(ctx, 14, "#95adcd", 1089);
      disk(ctx, 8, "#313e5d", 1089);
      ring(ctx, 1086, 48, "#091129", 0.063, 0.435);
      for (let n = 0; n < 8; n++) {
        const a = 0.076 + n * 0.044;
        ring(ctx, 1086, 14, i % 3 === 2 ? "#ae81ff" : "#75edff", a, a + 0.038);
        ring(ctx, 1097, 4, "#f4faff", a, a + 0.038);
        ring(ctx, 949, 23, "#b0dfff48", a, a + 0.008);
      }
      plate(ctx, "#ffffff09", 325, 0, 960, -61, 960, 107);
      for (const x of [812, 855, 898]) {
        plate(
          ctx,
          x === 898 ? "#98c7f5a8" : "#79acfa6a",
          x,
          0,
          x + 38,
          -36,
          x + 58,
          -36,
          x + 20,
          0,
          x + 58,
          36,
          x + 38,
          36,
        );
      }
    }
    for (let i = 0; i < 3; i++) {
      ctx.rotate(TAU / 3);
      plate(ctx, "#b2d4ff39", 0, -40, 145, -236, 268, -82, 136, -162, 70, -40);
      plate(ctx, "#b2d4ff68", 145, -236, 268, -82, 136, -162);
      ring(ctx, 292, 17, "#9bcfff53", -1, 0.66);
      ring(ctx, 295, 3, "#86d9ff65", -0.89, 0.48);
    }
    ring(ctx, 46, 8, "#accfff55");
    disk(ctx, 26, "#a3c5ff4a");
    const reflection = ctx.createLinearGradient(-530, -510, 555, 565);
    disk(
      ctx,
      969,
      stops(reflection, ["#476cca00", "#8dc3fa12", "#4ccaff00", "#9376f317", "#9386ff00"]),
    );
  });
}

function buildTop(seat: number) {
  const color = COLORS[seat];
  const shade = DARK[seat];
  const blades = [3, 4, 6, 5][seat];
  // The foot, bearing and hub catch stationary highlights. Only the
  // machined blade ring spins, keeping each seat number readable.
  const foot = sprite(384, 211, (ctx) => {
    disk(ctx, 160, glow(ctx, 160, "#000518", "#02061fbe", "#04051900"));
    disk(ctx, 155, glow(ctx, 155, color + "96", color + "44", color + "00"), 0, 18);
    disk(ctx, 75, metal(ctx, 70, "#fff", shade, "#0c1331"), 0, 47);
    disk(ctx, 99, "#020717", 0, 34);
    disk(ctx, 96, metal(ctx, 116, "#efffff", shade, color), 0, 27);
    disk(ctx, 114, "#040d25", 0, 11);
    disk(ctx, 108, metal(ctx, 110, "#a8d5ef", "#0c192e", "#1e3560", "#53689a"), 0, 9);
    disk(ctx, 104, shade);
    ring(ctx, 101, 6, color);
  });
  const rotor = sprite(384, 158, (ctx) => {
    disk(ctx, 100, "#040c21");
    const chrome = metal(
      ctx,
      136,
      "#ffffff",
      "#9fb8e0",
      "#5d759e",
      "#e3effe",
      "#526d99",
      "#172848",
      "#dcefff",
    );
    const enamel = metal(ctx, 142, "#fff", color, color, shade, shade);
    ring(ctx, 85, 23, chrome);
    for (let n = 0; n < blades; n++) {
      ctx.rotate(TAU / blades);
      ctx.save();
      ctx.scale(1, 4 / blades);
      plate(ctx, "#040917", 41, -44, 77, -92, 139, -20, 117, 76, 77, 36, 57, 62, 31, 4);
      plate(ctx, chrome, 48, -43, 77, -82, 133, -18, 113, 64, 79, 25, 62, 50);
      plate(ctx, "#e7feff", 51, -43, 77, -82, 133, -18, 116, -20, 76, -68);
      plate(ctx, "#213665", 129, -11, 114, 63, 82, 28, 102, 35);
      plate(ctx, enamel, 41, -38, 76, -70, 112, -19, 88, 7, 68, 46, 49, 30);
      plate(ctx, color, 56, -32, 77, -65, 111, -20, 79, -38, 67, 21);
      plate(ctx, "#ffffffb8", 72, -62, 77, -66, 111, -20, 80, -53);
      plate(ctx, "#05132e", 94, -11, 118, -14, 104, 13);
      disk(ctx, 7, "#0a1430", 108, -29);
      disk(ctx, 4, "#deefff", 108, -30);
      ctx.restore();
      ring(ctx, 143, n === 0 ? 8 : 3, n ? color + "a3" : "#fff", -0.35, TAU / blades - 0.65);
    }
  });
  const hub = sprite(192, 79, (ctx) => {
    disk(ctx, 73, "#070b22");
    ring(ctx, 65, 10, metal(ctx, 67, "#fff", "#6181aa", "#1e3763", "#e7fdff"));
    disk(ctx, 54, shade);
    disk(ctx, 51, metal(ctx, 50, "#ffffff", color, color, shade));
    ring(ctx, 48, 4, "#ffffffaa", Math.PI, TAU);
    ctx.fillStyle = "#071228";
    ctx.font = "italic 1000 74px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(seat + 1), -2, -1);
  });
  return { foot, rotor, hub };
}

const topArt: ReturnType<typeof buildTop>[] = [];
export function drawTop(ctx: Context, seat: number, angle: number, hot: boolean, tilt = 0) {
  const { foot, rotor, hub } = (topArt[seat] ??= buildTop(seat));
  ctx.drawImage(foot, -211, -211, 422, 422);
  ctx.save();
  ctx.rotate(tilt);
  ctx.scale(1, 0.9);
  ctx.translate(0, -16);
  ctx.save();
  ctx.rotate(angle);
  ctx.drawImage(rotor, -158, -158, 316, 316);
  if (hot) {
    ring(ctx, 154, 12, COLORS[seat], 0.3, 2.7);
    ring(ctx, 154, 12, "#fff", 3.4, 5.85);
  }
  ctx.restore();
  ctx.drawImage(hub, -79, -86, 158, 158);
  ctx.restore();
}

function arrow(ctx: Context, direction: Vector, color: string) {
  ctx.save();
  ctx.rotate(Math.atan2(direction.y, direction.x));
  const length = 280 + Math.hypot(direction.x, direction.y) * 415;
  plate(
    ctx,
    color,
    160,
    -14,
    length - 65,
    -14,
    length - 93,
    -61,
    length,
    0,
    length - 93,
    61,
    length - 65,
    14,
    160,
    14,
  );
  ctx.restore();
}

type Sample = Vector & { at: number };
export type Trails = Sample[][];

function drawTrail(ctx: Context, history: Sample[], color: string, hot: boolean) {
  if (history.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.arc(0, 0, RIM, 0, TAU);
  ctx.clip();
  ctx.beginPath();
  const from = history[0];
  const to = history[history.length - 1];
  for (const pos of history) ctx.lineTo(pos.x, pos.y);
  function trace(width: number, end: string) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stops(ctx.createLinearGradient(from.x, from.y, to.x, to.y), [
      color + "00",
      end,
    ]);
    ctx.stroke();
  }
  trace(hot ? 185 : 108, color + (hot ? "9c" : "54"));
  trace(hot ? 65 : 28, hot ? "#fff" : color);
  ctx.restore();
}

function sparks(color: string) {
  return sprite(384, 435, (ctx) => {
    disk(ctx, 435, glow(ctx, 435, "#fff", color + "8c", color + "17", color + "00"));
    for (let i = 0; i < 16; i++) {
      ctx.rotate(TAU / 16);
      const len = 255 + ((i * 61) % 173);
      plate(ctx, i % 2 ? color : "#fff", 32, -17, len, 0, 32, 17);
      disk(ctx, 10, "#fff", len * 0.83, 30);
    }
    ring(ctx, 285, 7, color + "b8");
  });
}
const flares = new Map<string, HTMLCanvasElement>();

export function drawBattle(
  ctx: Context,
  floor: HTMLCanvasElement,
  state: Battle,
  time: number,
  ready: (boolean | null)[] | null,
  mine: number,
  aim: Vector | null,
  reduced: boolean,
  trails: Trails,
) {
  const width = ctx.canvas.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, width);
  ctx.drawImage(floor, 0, 0);
  const scale = width / (2 * EXTENT);
  ctx.setTransform(scale, 0, 0, scale, width / 2, width / 2);
  const open = state.at >= OPEN_RIM_MS;
  const rim = open ? "#ff4157" : "#50dcff";
  ring(ctx, 1005, open ? 68 : 32, rim + "40");
  ring(ctx, 1005, open ? 23 : 10, rim);
  for (let i = 0; i < 6; i++) {
    const angle = (i * TAU) / 6 + (reduced ? 0 : time / 1700);
    ring(ctx, 1005, 8, "#ffffffdc", angle, angle + 0.22);
  }
  if (!reduced && !ready)
    state.tops.forEach((top, i) => {
      if (!top.spin) return;
      const samples = (trails[i] ??= []);
      const last = samples.at(-1);
      if (last && (state.at - last.at > 180 || Math.hypot(last.x - top.x, last.y - top.y) > 320))
        samples.length = 0;
      if (last?.at !== state.at) samples.push({ x: top.x, y: top.y, at: state.at });
      while (samples.length && samples[0].at < state.at - 200) samples.shift();
      drawTrail(ctx, samples, COLORS[i], boosted(top, state.at));
    });
  state.tops.forEach((top, i) => {
    if (ready ? ready[i] === null : !top.spin) return;
    ctx.save();
    ctx.translate(top.x, top.y);
    const color = COLORS[i];
    const hot = !ready && boosted(top, state.at);
    if (i === mine) {
      ring(ctx, 184, 9, "#ffffff");
      plate(ctx, "#ffffff", 0, -194, -47, -255, 47, -255);
    } else if (mine >= 0 && !ready) {
      ring(ctx, 164, 14, "#060e27");
      ring(ctx, 164, 11, color, -TAU / 4, TAU * (top.spin / 100 - 0.25));
    }
    const guarded = top.guardUntil > state.at;
    if (guarded) {
      disk(ctx, 205, glow(ctx, 205, "#fff0", "#abffff2e", "#cdfeff95"));
      ring(ctx, 203, 9, "#ffffff");
      ring(ctx, 217, 6, "#8bffff");
    }
    if (ready?.[i]) ring(ctx, 151, 9, color);
    const angle = reduced
      ? 0
      : i * 0.9 + time * (ready ? (ready[i] ? 0.007 : 0.001) : 0.011 + i * 0.0007);
    const lean = reduced
      ? 0
      : Math.cos(angle * 0.43) * (ready ? 0.055 : 0.045 + (100 - top.spin) * 0.0012);
    drawTop(ctx, i, angle, hot, lean);
    if (i === mine && aim) arrow(ctx, aim, color);
    ctx.restore();
  });

  if (aim && !ready && mine >= 0 && !state.tops[mine].spin) {
    ctx.save();
    ctx.translate(aim.x, aim.y);
    disk(ctx, GHOST_RADIUS, COLORS[mine] + "33");
    ring(ctx, GHOST_RADIUS, 10, "#ffffff");
    ring(ctx, 44, 12, COLORS[mine]);
    ctx.restore();
  }

  for (let index = state.impacts.length - 1; index >= 0; index--) {
    const hit = state.impacts[index];
    if (time - hit.at > GHOST_DELAY_MS + 350) break;
    if (hit.kind === "ghost") {
      const age = (time - hit.at) / GHOST_DELAY_MS;
      const color = COLORS[hit.seat];
      ctx.save();
      ctx.translate(hit.x, hit.y);
      disk(ctx, GHOST_RADIUS, color + "33");
      ring(ctx, GHOST_RADIUS, 10, color);
      ring(ctx, GHOST_RADIUS * Math.max(0.01, Math.abs(1 - age)), 15, "#ffffff");
      ctx.restore();
      continue;
    }
    const out = hit.kind === "out";
    const life = (time - hit.at) / (out ? 640 : 280);
    if (life < 0 || life >= 1) continue;
    const color =
      hit.kind === "hit" ? "#ffb940" : hit.kind === "counter" ? "#80fcff" : COLORS[hit.seat];
    ctx.save();
    ctx.translate(hit.x, hit.y);
    ctx.globalAlpha = 1 - life;
    if (reduced || hit.kind === "rush" || hit.kind === "hook" || hit.kind === "rail") {
      ring(ctx, 80 + (reduced ? 25 : life * 180), 18, color);
    } else {
      const flare = flares.get(color) ?? sparks(color);
      flares.set(color, flare);
      const radius = (out ? 620 : 375) * (0.24 + Math.sqrt(life));
      ctx.rotate(hit.at * 0.02 + life * 0.65);
      ctx.drawImage(flare, -radius, -radius, 2 * radius, 2 * radius);
      if (out) {
        ctx.translate(life * 310, -Math.sin(Math.PI * life) * 270);
        ctx.scale(1 - life, 1 - life);
        drawTop(ctx, hit.seat, life * 16, false, life * 3);
      }
    }
    ctx.restore();
  }
}

/** Low-power path for browsers without a WebGL2 context. */
export function flatArena(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const trails: Trails = [];
  let floor: HTMLCanvasElement | undefined;
  const resize = new ResizeObserver(() => {
    const width = Math.min(1500, Math.round(canvas.clientWidth * window.devicePixelRatio));
    if (!width || (floor && canvas.width === width)) return;
    canvas.width = canvas.height = width;
    floor = bowl(width);
  });
  resize.observe(canvas);
  return {
    draw(
      state: Battle,
      elapsed: number,
      ready: (boolean | null)[] | null,
      seat: number,
      aim: Vector | null,
      reduced: boolean,
    ) {
      if (floor) drawBattle(ctx, floor, state, elapsed, ready, seat, aim, reduced, trails);
    },
    dispose: () => resize.disconnect(),
  };
}
