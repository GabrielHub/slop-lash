import { boosted, RADIUS, RIM, type Battle, type Vector } from "../battle";
import { OPEN_RIM_MS } from "../constants";

type Context = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
const TAU = Math.PI * 2;
export const EXTENT = 1175;
export const COLORS = ["#51eaff", "#ff716f", "#cefc50", "#bd92ff"];

function disc(ctx: Context, radius: number, paint: Paint) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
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

function metal(ctx: Context, radius: number, ...colors: string[]) {
  const gradient = ctx.createLinearGradient(0, -radius, 0, radius);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}

// Render the static bowl only on resize. All drawing units are world units.
export function bowl(width: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = width;
  const ctx = canvas.getContext("2d")!;
  const scale = width / (2 * EXTENT);
  ctx.scale(scale, scale);
  ctx.translate(EXTENT, EXTENT);
  disc(ctx, 1150, metal(ctx, 1150, "#859cbc", "#162849", "#081322", "#425378"));
  ring(ctx, 1143, 5, "#a2eaff8a");
  disc(ctx, 1123, "#0b152b");
  ring(ctx, 1073, 82, metal(ctx, 1100, "#53678a", "#203760", "#0d172e", "#394f70"));
  const floor = ctx.createRadialGradient(0, 0, 0, 0, 0, RIM);
  floor.addColorStop(0, "#233765");
  floor.addColorStop(0.68, "#192d53");
  floor.addColorStop(0.9, "#112243");
  floor.addColorStop(1, "#071322");
  disc(ctx, RIM, floor);
  for (let i = 1; i <= 5; i++) ring(ctx, i * 173, 3, "#78befc28");
  for (let i = 0; i < 48; i++) {
    ctx.rotate(TAU / 48);
    if (i % 4 === 0) {
      plate(ctx, "#041229", 1020, -16, 1124, -37, 1124, 28, 1020, 49);
      plate(ctx, "#405475", 1035, -9, 1105, -22, 1105, 16, 1035, 30);
      ring(ctx, 955, 10, "#8ec4ff45", 0.07, 0.45);
      plate(ctx, "#6897d027", 344, 0, 975, -6, 975, 6);
    } else {
      ring(ctx, 1075, 15, "#82dfff88", -0.05, 0.05);
      ring(ctx, 1062, 4, "#060b1b", -0.05, 0.05);
    }
    ring(ctx, 975, 17, "#accfff65", -0.004, 0.004);
  }
  for (let i = 0; i < 3; i++) {
    ctx.rotate(TAU / 3);
    plate(ctx, "#8fbaff2b", 0, -40, 145, -236, 268, -82, 136, -162, 70, -40);
    ring(ctx, 302, 16, "#83c1ff40", -1, 0.66);
  }
  return canvas;
}

/** A different blade count and hub for each seat. Its number stays readable at speed. */
export function drawTop(ctx: Context, seat: number, angle: number, hot: boolean) {
  const color = COLORS[seat];
  const blades = [3, 4, 6, 5][seat];
  const chrome = metal(ctx, 112, "#f5ffff", "#8894bf", "#364870", "#c7daff");
  ctx.save();
  ctx.translate(0, 13);
  disc(ctx, 111, "#0005189c");
  ctx.translate(0, -13);
  if (hot) ring(ctx, 148, 13, color);
  disc(ctx, 102, "#050a24");
  ring(ctx, 96, 10, chrome);
  ctx.save();
  ctx.rotate(angle);
  for (let n = 0; n < blades; n++) {
    ctx.rotate(TAU / blades);
    plate(ctx, "#060c28", 20, -55, 76, -87, 133, -28, 110, 35, 80, 20, 64, 64, 10, 32);
    plate(ctx, chrome, 44, -57, 77, -78, 124, -25, 105, 27, 79, 10, 54, 48);
    plate(ctx, color, 31, -26, 77, -71, 105, -32, 74, -23, 53, 39);
    plate(ctx, "#ffffffbb", 66, -68, 78, -76, 106, -38);
    ring(ctx, 133, 5, color + "b0", -0.34, TAU / blades - 0.72);
  }
  ctx.restore();
  disc(ctx, 67, "#0a1031");
  ring(ctx, 61, 6, chrome);
  disc(ctx, 50, color);
  ring(ctx, 48, 4, "#ffffff93", Math.PI, TAU);
  ctx.fillStyle = "#060c22";
  ctx.font = "italic 1000 76px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(seat + 1), -2, -1);
  ctx.restore();
}

function arrow(ctx: Context, direction: Vector, color: string) {
  ctx.save();
  ctx.rotate(Math.atan2(direction.y, direction.x));
  const length = 260 + Math.hypot(direction.x, direction.y) * 360;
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

export function drawBattle(
  ctx: Context,
  floor: HTMLCanvasElement,
  state: Battle,
  time: number,
  ready: (boolean | null)[] | null,
  mine: number,
  aim: Vector | null,
  reduced: boolean,
) {
  const width = ctx.canvas.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, width);
  ctx.drawImage(floor, 0, 0);
  const scale = width / (2 * EXTENT);
  ctx.setTransform(scale, 0, 0, scale, width / 2, width / 2);
  const open = state.at >= OPEN_RIM_MS;
  const rim = open ? "#ff4157" : "#50dcff";
  ring(ctx, 1005, open ? 42 : 18, rim + "45");
  ring(ctx, 1005, open ? 18 : 8, rim);
  for (let i = 0; i < 6; i++) {
    const angle = (i * TAU) / 6 + (reduced ? 0 : time / 1700);
    ring(ctx, 1005, 10, "#ffffffb2", angle, angle + 0.22);
  }
  state.tops.forEach((top, i) => {
    if (ready ? ready[i] === null : !top.spin) return;
    ctx.save();
    ctx.translate(top.x, top.y);
    const color = COLORS[i];
    const hot = !ready && boosted(top, state.at);
    if (!ready && !reduced) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(-top.x, -top.y, RIM, 0, TAU);
      ctx.clip();
      ctx.rotate(Math.atan2(top.vy, top.vx));
      const length = 105 + Math.hypot(top.vx, top.vy) * (hot ? 11 : 7);
      const trail = ctx.createLinearGradient(-length, 0, 0, 0);
      trail.addColorStop(0, color + "00");
      trail.addColorStop(1, color + (hot ? "fa" : "94"));
      plate(ctx, trail, -length, 0, 0, -RADIUS, 0, RADIUS);
      ctx.restore();
    }
    if (i === mine) {
      ring(ctx, 184, 9, "#ffffff");
      plate(ctx, "#ffffff", 0, -194, -47, -255, 47, -255);
    } else if (mine >= 0 && !ready) {
      // Phones without a shared screen still need to spot a vulnerable rival.
      ring(ctx, 164, 14, "#060e27");
      ring(ctx, 164, 11, color, -TAU / 4, TAU * (top.spin / 100 - 0.25));
    }
    if (ready?.[i]) ring(ctx, 151, 9, color);
    drawTop(ctx, i, reduced ? 0 : time * (ready ? (ready[i] ? 0.007 : 0.0007) : 0.009), hot);
    if (i === mine && aim) arrow(ctx, aim, color);
    ctx.restore();
  });

  for (const hit of state.impacts) {
    const life = (time - hit.at) / (hit.kind === "out" ? 620 : 270);
    if (life < 0 || life >= 1) continue;
    const color = hit.kind === "hit" ? "#ffe991" : COLORS[hit.seat];
    ctx.save();
    ctx.globalAlpha = 1 - life;
    ctx.translate(hit.x, hit.y);
    ring(ctx, 65 + (reduced ? 30 : life * 325), 18, color);
    if (!reduced && hit.kind !== "dash") {
      for (let i = 0; i < 11; i++) {
        ctx.rotate(TAU / 11);
        const t = life * (175 + (i % 4) * 80);
        plate(ctx, i % 2 ? color : "#ffffff", t, -9, t + 115, 0, t, 9);
      }
    }
    ctx.restore();
  }
}
