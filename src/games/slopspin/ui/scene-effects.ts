import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshBasicMaterial,
} from "three";
import { boosted, COMET_MS, type Battle, type Impact, type Vector } from "../battle";
import {
  BURST_RADIUS,
  GHOST_DELAY_MS,
  GHOST_RADIUS,
  ULT_DELAY_MS,
  VORTEX_RADIUS,
} from "../constants";
import { COLORS } from "./draw";

const TAU = Math.PI * 2;
const white = new Color("#ffffff");
const fire = new Color("#ff9829");
const danger = new Color("#ff305a");
const ice = new Color("#4dfbff");
const paints = COLORS.map((v) => new Color(v));
// Space for four concurrent ultimates and their collision showers.
const MAX_VERTICES = 12288;
type Sample = Vector & { at: number };

/** A single dynamic mesh for every ribbon, warning, shield and spark. World
 * heights are relative to the bowl, so even a trail against the rail sticks. */
export class Effects {
  private readonly xyz = new BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3).setUsage(
    DynamicDrawUsage,
  );
  private readonly rgba = new BufferAttribute(new Float32Array(MAX_VERTICES * 4), 4).setUsage(
    DynamicDrawUsage,
  );
  private readonly indices = new BufferAttribute(new Uint16Array(MAX_VERTICES * 3), 1).setUsage(
    DynamicDrawUsage,
  );
  private readonly trails: Sample[][] = [];
  private count = 0;
  private size = 0;
  readonly mesh = new Mesh(
    new BufferGeometry(),
    new MeshBasicMaterial({
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      forceSinglePass: true,
    }),
  );

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.geometry.setAttribute("position", this.xyz);
    this.mesh.geometry.setAttribute("color", this.rgba);
    this.mesh.geometry.setIndex(this.indices);
  }

  private triangle(a: number, b: number, c: number) {
    this.indices.array[this.size++] = a;
    this.indices.array[this.size++] = b;
    this.indices.array[this.size++] = c;
  }

  private connect() {
    const a = this.count - 4;
    this.triangle(a, a + 1, a + 2);
    this.triangle(a + 2, a + 1, a + 3);
  }

  private vertex(x: number, z: number, height: number, c: Color, opacity: number) {
    this.xyz.setXYZ(this.count, x, (x * x + z * z) * 0.00008 + height, z);
    this.rgba.setXYZW(this.count++, c.r, c.g, c.b, opacity);
  }

  // A radial ribbon, optionally spiralling inwards, rising or tapering.
  private arc(
    p: Vector,
    c: Color,
    alpha: number,
    r: number,
    w: number,
    start = 0,
    sweep = TAU,
    h = 6,
    spread = 0,
    climb = 0,
    taper = false,
  ) {
    const n = Math.ceil(8 * sweep);
    if (n <= 0 || this.count + (n + 1) * 2 > MAX_VERTICES) return;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const angle = start + sweep * t;
      const dx = Math.cos(angle),
        dz = Math.sin(angle);
      for (let side = -1; side <= 1; side += 2) {
        const radius = r + spread * t + side * 0.5 * w * (taper ? t : 1);
        this.vertex(
          p.x + dx * radius,
          p.y + dz * radius,
          h + climb * t,
          c,
          alpha * (taper ? t : 1),
        );
      }
      if (i) this.connect();
    }
  }

  private streak(
    p: Vector,
    c: Color,
    alpha: number,
    a: number,
    from: number,
    to: number,
    width: number,
    startHeight: number,
    endHeight: number,
  ) {
    if (this.count + 3 > MAX_VERTICES) return;
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const x = p.x + dx * from,
      z = p.y + dz * from;
    this.vertex(x - dz * width, z + dx * width, startHeight, c, alpha);
    this.vertex(x + dz * width, z - dx * width, startHeight, c, alpha);
    this.vertex(p.x + dx * to, p.y + dz * to, endHeight, c, alpha * 0.15);
    this.triangle(this.count - 3, this.count - 2, this.count - 1);
  }

  private trail(top: Vector, i: number, now: number, hot: boolean, comet: boolean) {
    const tail = (this.trails[i] ??= []);
    const prev = tail.at(-1);
    if (
      prev &&
      (prev.at > now || now - prev.at > 150 || Math.hypot(top.x - prev.x, top.y - prev.y) > 295)
    )
      tail.length = 0;
    if (prev?.at !== now) tail.push({ x: top.x, y: top.y, at: now });
    while (tail.length && tail[0].at < now - (hot ? 300 : 170)) tail.shift();
    if (tail.length < 2) return;
    for (let layer = 0; layer < 2; layer++) {
      const color = layer ? (hot ? white : paints[i]) : comet ? fire : paints[i];
      for (let j = 0; j < tail.length; j++) {
        const p = tail[j],
          a = tail[j - 1] ?? p,
          b = tail[j + 1] ?? p;
        const dx = b.x - a.x,
          dz = b.y - a.y;
        const life = j / (tail.length - 1);
        const w =
          (life * (layer ? 25 : comet ? 132 : hot ? 108 : 65)) / Math.max(1, Math.hypot(dx, dz));
        const alpha = life * (layer ? 0.97 : 0.49);
        this.vertex(p.x - dz * w, p.y + dx * w, 19 + life * 34, color, alpha);
        this.vertex(p.x + dz * w, p.y - dx * w, 19 + life * 34, color, alpha);
        if (j) this.connect();
      }
    }
  }

  private windup(top: Vector, color: Color, vortex: boolean, age: number, reduced: boolean) {
    const pct = age / ULT_DELAY_MS;
    const tint = vortex ? ice : fire;
    this.arc(top, tint, 0.4, 215, 20);
    this.arc(top, white, 1, 215, 12, -TAU / 4, pct * TAU);
    if (reduced) return;
    // Vortex draws three currents into the hub. Comet ignites an updraft
    // and throws hot shards *out* of the rotor instead.
    const speed = age * 0.009 + 3 * pct * pct;
    for (let i = 0; i < 3; i++) {
      const a = speed + (i * TAU) / 3;
      if (vortex) {
        this.arc(top, color, 0.83, VORTEX_RADIUS, 92, a, 3.3, 12, 153 - VORTEX_RADIUS, 138, true);
        this.arc(
          top,
          white,
          0.86,
          VORTEX_RADIUS,
          15,
          a - 0.14,
          3.3,
          12,
          153 - VORTEX_RADIUS,
          158,
          true,
        );
      } else {
        this.arc(top, fire, 0.75, 153, 31, a, 1.7, 65, 0, 23, true);
        this.arc(top, white, 0.9, 154, 7, a, 1.7, 65, 0, 23, true);
      }
    }
    for (let j = 0; j < 38; j++) {
      const p = (age / 400 + j * 0.37) % 1;
      const angle = j * 2.4 + p;
      const r = vortex ? 660 - p * 510 : 142 + p * ((j % 4) * 29);
      const h = 10 + p * 290;
      this.streak(
        top,
        j % 3 ? tint : white,
        (1 - p) * 1.2,
        angle,
        r,
        r + (vortex ? 59 : -13),
        3 + pct * 6,
        h,
        h - 18 - pct * 63,
      );
    }
  }

  private ghost(p: Vector, age: number, reduced: boolean) {
    const progress = age / GHOST_DELAY_MS;
    const r = GHOST_RADIUS;
    this.arc(p, danger, 0.18, r / 2, r - 1);
    this.arc(p, danger, 1, r, 20);
    this.arc(p, white, 1, r, 13, -TAU / 4, TAU * progress);
    for (let i = 0; i < 12; i++) {
      const a = (TAU * i) / 12;
      this.streak(p, white, 0.92, a, r - 26, r - (reduced ? 106 : 64 + progress * 94), 22, 16, 16);
    }
    this.streak(p, white, 1, TAU / 4, -120, 65, 37, 14, 14);
    this.arc({ x: p.x, y: p.y + 78 }, white, 1, 12, 22);
  }

  private impact(hit: Impact, age: number, reduced: boolean) {
    const { kind } = hit;
    if (kind === "comet" || kind === "vortex") return;
    const c = paints[hit.seat];
    if (kind === "ghost" && age < GHOST_DELAY_MS) {
      this.ghost(hit, age, reduced);
      return;
    }
    const t = age - (kind === "ghost" ? GHOST_DELAY_MS : 0);
    if (kind === "ghost" || kind === "burst") {
      this.wave(
        hit,
        kind === "ghost" ? danger : c,
        t,
        kind === "ghost" ? GHOST_RADIUS : BURST_RADIUS,
        reduced,
      );
      return;
    }
    const life = t / (kind === "out" ? 600 : 330);
    if (life >= 1) return;
    const fade = 1 - life;
    const r = reduced ? 140 : 60 + Math.sqrt(life) * 184;
    if (kind === "hook" && !reduced) {
      this.arc(hit, c, fade, r, 79, 6 * life, 4.8, 12, 74, 64, true);
    } else {
      this.arc(hit, kind === "counter" ? ice : c, fade, r, kind === "rail" ? 10 : 22);
    }
    if (reduced || kind === "rush" || kind === "hook" || kind === "shove" || kind === "rail")
      return;
    const tint = kind === "counter" ? ice : kind === "out" ? c : fire;
    const range = kind === "hit" ? 380 : 540;
    for (let i = 0; i < 21; i++) {
      const d = range * (0.5 + 0.55 * ((i * 0.38) % 1));
      const h = 105 + Math.sin(life * Math.PI) * (i % 4) * 108;
      this.streak(
        hit,
        i % 3 ? tint : white,
        fade,
        i * 2.4,
        life * d,
        Math.sqrt(life) * d + 48,
        15,
        h,
        h - 59,
      );
    }
  }

  private wave(p: Vector, c: Color, age: number, radius: number, reduced: boolean) {
    if (age < 0 || age > 440) return;
    const life = age / 440;
    const r = radius * (reduced ? 1 : Math.sqrt(1 - (1 - life) ** 4));
    this.arc(p, c, 0.48 * (1 - life), r, 109);
    this.arc(p, white, 1 - life, r, 28);
    this.arc(p, c, 0.88 * (1 - life), 0.77 * r, 14, 0, TAU, 65);
  }

  draw(
    state: Battle,
    time: number,
    staging: (boolean | null)[] | null,
    mine: number,
    aim: Vector | null,
    reduced: boolean,
  ) {
    this.count = 0;
    this.size = 0;
    state.tops.forEach((top, i) => {
      if (!top.spin && i === mine && !staging && aim) {
        // The exact blast footprint stays under your thumb until release.
        this.arc(aim, paints[i], 0.25, GHOST_RADIUS / 2, GHOST_RADIUS - 2);
        this.arc(aim, white, 0.96, GHOST_RADIUS, 14);
        this.arc(aim, paints[i], 1, 47, 19);
      }
      if (staging ? staging[i] === null : !top.spin) return;
      const c = paints[i];
      const age = top.ultAt ? time - top.ultAt : Infinity;
      const hot = boosted(top, state.at);
      const vortex = top.loadout.ult === "vortex";
      const comet = !vortex && age >= ULT_DELAY_MS && age < ULT_DELAY_MS + COMET_MS;
      if (!staging && !reduced) this.trail(top, i, state.at, hot, comet);
      if (i === mine) {
        this.arc(top, white, 1, 175, 11);
        this.streak(top, white, 1, -TAU / 4, 250, 180, 43, 11, 11);
        if (aim) {
          const a = Math.atan2(aim.y, aim.x);
          const length = 267 + Math.hypot(aim.x, aim.y) * 405;
          this.streak(top, white, 1, a, 140, length, 29, 48, 48);
          this.streak(top, c, 1, a, length - 99, length, 69, 48, 48);
        }
      } else if (mine >= 0 && !staging) {
        this.arc(top, c, 0.9, 157, 12, -TAU / 4, (TAU * top.spin) / 100);
      }
      if (mine < 0) {
        this.arc(top, c, 0.62, 114, 22);
        if (!reduced) this.arc(top, c, 0.75, 134, 11, time * 0.012, 3, 94, 0, 14, true);
      }
      if (staging?.[i]) this.arc(top, c, 0.86, 151, 18);
      if (top.guardUntil > state.at) {
        const angle = reduced ? 0 : time * 0.003;
        this.arc(top, ice, 0.87, 183, 12);
        for (let j = 0; j < 6; j++) {
          const a = angle + (TAU * j) / 6;
          this.arc(top, ice, 0.5, 187, 44, a, 0.89, 123);
          this.arc(top, white, 0.97, 185, 8, a, 0.89, 136);
        }
      }
      if (age >= 0 && age < ULT_DELAY_MS) this.windup(top, c, vortex, age, reduced);
      else if (vortex) this.wave(top, c, age - ULT_DELAY_MS, VORTEX_RADIUS, reduced);
      if (hot) {
        const rot = reduced ? 0 : time * 0.014;
        this.arc(top, white, 0.96, 143, 11, rot, 2.7, 90);
        this.arc(top, c, 1, 143, 17, rot + Math.PI, 2.7, 90);
        if (comet && !reduced) {
          const back = Math.atan2(-top.vy, -top.vx);
          this.streak(top, fire, 0.9, back, 96, 455, 100, 78, 88);
          this.streak(top, white, 1, back, 96, 394, 53, 96, 84);
        }
      }
    });
    for (let i = state.impacts.length - 1; i >= 0; i--) {
      const hit = state.impacts[i];
      const age = time - hit.at;
      if (age > GHOST_DELAY_MS + 440) break;
      if (age >= 0) this.impact(hit, age, reduced);
    }
    this.mesh.geometry.setDrawRange(0, this.size);
    this.mesh.visible = this.size > 0;
    if (!this.size) return;
    for (const buffer of [this.xyz, this.rgba, this.indices]) {
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, buffer === this.indices ? this.size : this.count * buffer.itemSize);
      buffer.needsUpdate = true;
    }
  }
}
