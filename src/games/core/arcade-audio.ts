import { assetUrl } from "@/lib/asset-url";
import { createSoundBank } from "@/lib/sounds";

// The encoder pads cycling sounds with 4,096 samples on either side.
// Play exactly one revolution of the two-second texture between the joins.
const lead = 4096 / 44100;
const motor = { start: lead, end: lead + 2 };

function effect(name: string, cooldownMs = 0) {
  return { src: assetUrl(`/sfx/arcade/${name}.mp3`), cooldownMs };
}

export const spinAudio = createSoundBank("slopspin", {
  rotor: { ...effect("rotor"), loop: motor },
  clash: effect("clash", 72),
  parry: effect("parry", 110),
  surge: effect("surge", 130),
  charge: effect("charge", 180),
  blast: effect("blast", 180),
  ghost: effect("ghost", 100),
});

export const haulAudio = createSoundBank("slophaul", {
  winch: { ...effect("winch"), loop: motor },
  bumper: effect("bumper", 250),
  landing: effect("landing", 360),
  slack: effect("slack", 400),
});

export const serveAudio = createSoundBank("slopserve", {
  strike: effect("strike"),
  smash: effect("smash"),
  bounce: effect("bounce"),
});
