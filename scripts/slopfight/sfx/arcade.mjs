// Mechanical and sports effects for the three phone games.
// Rebuild with node scripts/slopfight/sfx/render.mjs --arcade.
import {
  TAU,
  ar,
  bandpass,
  crossfadeLoop,
  decay,
  drive,
  glide,
  lowpass,
  mixInto,
  modal,
  noise,
  osc,
  reverb,
  shape,
  sum,
} from "./dsp.mjs";
import { thump, whoosh } from "./instruments.mjs";

const air = (x, mix = 0.09) => reverb(x, { mix, size: 0.42, damp: 0.48, scale: 0.57, tail: 0.32 });
const snap = (seed, cutoff, tail) =>
  shape(lowpass(noise(tail * 7, seed), cutoff), ar(0.0006, tail));

// The air inside the ball collapses and springs back. Only a racket strike
// excites the strings. The subsequent floor bounce has a short hollow bark.
function ball(seed, smash = false) {
  const strings = modal(0.28, smash ? 591 : 537, [
    [1, 0.54, 0.032],
    [1.48, 0.44, 0.028],
    [2.16, 0.28, 0.021],
    [3.15, 0.21, 0.014],
  ]);
  const pop = osc("sine", 0.2, glide(477, smash ? 114 : 184, 0.009), { amp: ar(0.0008, 0.027) });
  const hit = drive(sum(strings, pop, [snap(seed, 8700, 0.011), 1.7]), 1.8);
  if (!smash) return air(hit);
  return air(
    sum(
      hit,
      [thump(seed, { hz: 77 }), 0.9],
      [whoosh(seed + 1, 0.39, { from: 4200, to: 440, peakAt: 0.09 }), 3.2],
    ),
    0.19,
  );
}

function steel(seed, bright) {
  const ring = modal(0.42, bright ? 1145 : 726, [
    [1, 0.68, 0.045],
    [1.54, 0.44, 0.063],
    [2.67, 0.4, 0.052],
    [4.1, 0.32, 0.036],
    [5.31, 0.28, 0.009],
  ]);
  return air(
    sum(drive(sum(ring, snap(seed, 9000, 0.012)), 2.6), [
      thump(seed, { hz: bright ? 214 : 146, weight: 0.48 }),
      0.88,
    ]),
  );
}

function machinery(seed, rotor) {
  const t = 2.3;
  const rate = rotor ? 227 : 89;
  const speed = (x) => rate * (1 + 0.021 * Math.sin(x * 10) + 0.007 * Math.sin(x * 46));
  const whine = osc("sine", t, speed);
  const whir = bandpass(noise(t, seed), rotor ? 1700 : 640, 1.3);
  const teeth = bandpass(noise(t, seed + 1), rotor ? 4400 : 2120, 1.7);
  const engine = sum([whine, 0.12], whir, [
    shape(teeth, (x) => (0.5 + 0.5 * Math.sin(TAU * x * (rotor ? 81 : 19))) ** 5),
    rotor ? 0.55 : 1.6,
  ]);
  return crossfadeLoop(engine, 2, 0.28);
}

function deck(seed) {
  const wood = modal(0.54, 129, [
    [1, 1, 0.066],
    [1.64, 0.72, 0.036],
    [3.45, 0.34, 0.048],
    [7.01, 0.27, 0.019],
  ]);
  const landing = sum(wood, snap(seed, 3350, 0.017));
  // Chain slack catches a few frames after the base hits the planks.
  mixInto(landing, steel(seed + 1, false), 0.048, 0.22);
  mixInto(landing, steel(seed + 2, true), 0.097, 0.1);
  return air(landing);
}

const cue = (group, name, target, render, loop) => ({ group, name, target, render, loop });
export const SOUNDS = [
  cue("serve", "strike", -19, ball),
  cue("serve", "smash", -15, (seed) => ball(seed, true)),
  cue("serve", "bounce", -23, (seed) =>
    air(
      sum(
        snap(seed, 3100, 0.007),
        osc("sine", 0.19, glide(630, 249, 0.008), { amp: ar(0.0007, 0.021) }),
      ),
    ),
  ),
  cue("spin", "rotor", -29, (seed) => machinery(seed, true), 2),
  cue("spin", "clash", -20, (seed) => steel(seed, false)),
  cue("spin", "parry", -17, (seed) => steel(seed, true)),
  cue("spin", "surge", -22, (seed) => whoosh(seed, 0.26, { from: 490, to: 4200, peakAt: 0.24 })),
  cue("spin", "charge", -19, (seed) =>
    sum(whoosh(seed, 0.86, { from: 155, to: 2970, peakAt: 0.91 }), [
      osc("sine", 0.86, (t) => 87 + 590 * t * t, { amp: (t) => t * t * (1 - t) }),
      0.68,
    ]),
  ),
  cue("spin", "blast", -15, (seed) =>
    air(
      sum(
        thump(seed, { hz: 68, weight: 2.1 }),
        [snap(seed + 1, 3200, 0.09), 1.1],
        [whoosh(seed, 0.58, { from: 3600, to: 290, peakAt: 0.04 }), 3],
      ),
      0.21,
    ),
  ),
  cue("spin", "ghost", -21, (seed) =>
    air(
      sum(
        osc("sine", 0.36, glide(932, 144, 0.071), { amp: decay(0.082) }),
        whoosh(seed, 0.33, { from: 4000, to: 980, peakAt: 0.04 }),
      ),
      0.25,
    ),
  ),
  cue("haul", "winch", -26, (seed) => machinery(seed, false), 2),
  cue("haul", "slack", -21, (seed) =>
    sum(steel(seed, false), [whoosh(seed, 0.22, { from: 170, to: 1450 }), 1.65]),
  ),
  cue("haul", "bumper", -18, (seed) =>
    sum(
      thump(seed, { hz: 97 }),
      osc("sine", 0.3, glide(197, 472, 0.088), { amp: ar(0.006, 0.064) }),
    ),
  ),
  cue("haul", "landing", -17, deck),
];
