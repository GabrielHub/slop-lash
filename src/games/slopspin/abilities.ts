export type Loadout = {
  basic: "rush" | "hook";
  skill: "counter" | "burst";
  ult: "comet" | "vortex";
};
export type Slot = keyof Loadout;
export type Ability = Loadout[Slot];

export const DEFAULT_LOADOUT: Loadout = { basic: "rush", skill: "counter", ult: "comet" };

export const slots = ["basic", "skill", "ult"] as const;
export const options = {
  basic: ["rush", "hook"],
  skill: ["counter", "burst"],
  ult: ["comet", "vortex"],
} as const satisfies { [K in Slot]: readonly Loadout[K][] };

export const abilities = {
  rush: { name: "Rush", hint: "Ram the nearest rival" },
  hook: { name: "Hook", hint: "Curve in from the side" },
  counter: { name: "Counter", hint: "Reflect an incoming hit" },
  burst: { name: "Burst", hint: "Blast nearby rivals away" },
  comet: { name: "Comet", hint: "Rocket into one rival" },
  vortex: { name: "Vortex", hint: "Pull rivals in, then blast" },
} satisfies Record<Ability, { name: string; hint: string }>;
