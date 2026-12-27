# SlopFight

How SlopFight works and what it should feel like. The code is authoritative for
exact numbers: limits and timers are in `src/games/slopfight/constants.ts`,
arenas in `arenas.ts`, and fight tuning in `sim/tuning.ts`. Code comments cite
the section numbers here, so keep them stable.

Related docs:

- [AI calls](ai-calls.md): models, fallbacks, budgets and usage.
- [Stage guide](../src/games/slopfight/stage3d/README.md) and
  [in-scene UI guide](../src/games/slopfight/stage3d/ui3d/README.md).
- [Arena and prop builds](../scripts/slopfight/blender/README.md).

## 1. The pitch

Draw or describe a champion. The AI builds it live on the TV as a wobbly,
toon-shaded 3D creature, names it and gives it moves. Then the champions fight
on their own, ragdolls flying, while the room bets and screams. Three arenas,
one trophy.

**Fighters choose their own moves.** You design for the announced arenas and
can add one thing between rounds. Everyone can bet on a winner and earn Hype
points for spotting attacks, even when their own champion sits out.

- **Players:** 2-4 humans. The house adds champions so there are always four.
- **Screens:** the TV (the Stage) is one full-bleed 3D canvas holding the
  arena, the champions and all stage UI. Phones (the Controller) are React: they
  draw, type, bet, show live health and light up for Hype.
- **Length:** about 15 minutes.

## 2. A full game, as the room sees it

1. **Lobby.** An empty arena and a murmuring crowd. The room code, the QR code,
   the players and START are part of the scene.
2. **Build (75 s).** The TV announces tonight's three arenas. Phones choose
   **Draw it** or **Describe it**. Drawings appear stroke by stroke on easels in
   the scene; describers' easels show a typing shimmer.
3. **Forge, overlapping Build.** A submit starts that champion's forge while
   others still work. The creature grows on a pedestal part by part as the
   model writes it, its eyes open last, and its name card drops in. A drawing
   then floats beside the creature and dissolves into it. If a forge is still
   running or its reveal is still playing when Build ends, the Foundry phase
   waits for it.
4. **Roster (7 s).** All four walk, hop, slither or fly to their marks
   together. Each card shows a name, an owner and one signature move.
5. **Face-off (11 s).** Both champions walk to their marks. A hazard and up
   to one matchup note per fighter appear in turn. All accepted effects apply.
   Everyone bets with one tap. Once every connected player has bet and the
   simulation is ready, the fight can start as early as 8 s in.
6. **Fight (up to 30 s, plus sudden death).** Health bars run along the top of
   the frame, A in teal on the left and B in gold on the right, and are mirrored
   on phones. When a fighter lands a hit, their Hype pad can light up.
   Anyone can tap the lit pad to score and make the crowd cheer.
7. **Result (8 s).** An instant replay of the decisive moment, the winner's
   pose, then the payouts.
8. **Standings (6 s)** after each qualifier round.
9. **Upgrade (25 s, before rounds 2 and 3).** Keep your champion as is, add
   one thing in words or draw over the existing sketch. The old champion
   stands beside the pedestal while a new one forges.
10. **Final.** The last arena: third place, then the Final for double points,
    then the podium and the recap.

## 3. Rules

### Fighter sheet

Everything the model writes for a champion, stored as data and rendered the
same on every stage and in the recap.

- **Identity:** a name, a one-line bio, three palette colours, eyes and mouth.
- **Body plan:** `BIPED`, `QUADRUPED`, `MULTIPED` (6 or 8 legs), `HOPPER`,
  `SLITHER` or `FLIER`, with 0, 2 or 4 arms.
- **Parts:** up to 40 (section 7), up to four painted markings, and at most one
  held item from the prop library.
- **Stats:** Heft, Reach and Chaos, each 1-5, summing to 9.
- **Moves:** exactly three, each a `STRIKE`, `GRAPPLE` or `TRICK` with a power
  of 1-5. Powers sum to 9, and a champion has at least two move types.
- **Traits:** two to four from the fixed vocabulary in `vocab.ts`. Arenas,
  matchups and the brain key on them.
- **Temperament:** aggression, caution and showboating, each 0-1.
- **Narration pool:** short lines for walking on, landing a hit, taking a hit,
  winning, losing and being rung out.

`balanceChampion()` enforces every budget in code, so prose cannot buy power.

### Finishes

A finish is what a part is made of: vinyl (the default), metal, gold, crystal,
stone, wood, ice, lava, slime or glow. It belongs to the part, not the champion.
A finished limb changes the hits it lands and how fast it swings, a finished
part changes the hits it takes, and the body's share of each finish changes its
speed. Each finish trades something for something: tuned with
`scripts/slopfight/tune-finishes.ts` to win 42-58% against its own vinyl twin.
Effects are in `finishes.ts`. A part with no stored finish is vinyl.

### The fight is a simulation

A fight is an autonomous, deterministic physics simulation (section 8). The
sheets shape it:

- **Heft** sets mass, health (80 + 10 x Heft) and stagger resistance, and costs
  speed.
- **Reach** sets hit range.
- **Chaos** adds noise to the brain's timing and choices.
- **Body plan** sets mobility. Fliers hover over edges and are light. Hoppers
  land hard and are helpless in the air. Multipeds are stable and slow to turn.
  Slitherers are low and slip some grabs.
- **Moves** form a cycle of timing windows: a Strike beats a Trick's setup, a
  Trick beats a Grapple's approach, and a Grapple beats a Strike's recovery.
- **Traits, hazards, finishes and Matchup Notes** become modifiers applied
  before the fight starts (`modifiers.ts`).

A fight ends on a KO, a ring-out, or the time limit: 30 s, or 20 s for house
against house. At the limit the larger share of remaining health wins. A tie
goes to 10 s of sudden death, where the first hit wins. If a winner is in the
air or going over the edge at the end, the bell waits up to 1.5 s, and a ring-out
in that window loses them the fight.

The last 10 s of regular time are the arena's **finale**, which lasts through
sudden death. A hurt fighter flies farther when hit, and a staggered flier falls
instead of floating down. The finale depends only on the arena, the seed and the
time limit.

### Arenas and hazards

Every game uses all three arenas in a seeded order.

- **Flooded Garage.** `electric` fighters take 5 extra damage on every hit;
  `aquatic` fighters get +15% speed; hoppers land slower. A low lip runs around
  the edge. Finale, **High Tide**: the dry floor shrinks to half its width, and
  past the waterline is a ring-out.
- **Kitchen Counter.** `tiny` fighters have a 20% smaller hurtbox; `heavy`
  fighters crack the counter and stagger themselves on hard landings. The back
  edge is a wall and the sink is a pit. Finale, **Tip Over**: the counter tips
  toward its left or right edge. It tips sideways because tipping toward the
  sink pinned fighters against the back wall.
- **Rooftop.** Gusts push toward one edge; fliers get +1 Reach; `heavy`
  fighters take no knockback from Strikes. Finale, **The Storm**: gusts blow
  twice as hard and a steady wind fills the gaps.

### Tournament format

Four champions, three arenas, six fights. Rounds 1 and 2 are qualifiers with two
fights each. In round 3 the top two seeds fight the Final for double points,
after the other two fight for third.

**Seeding** is by wins, then total health left, then a seeded tie-break. It
never uses player points, so a house champion can reach the Final.

**Pairings by human count** (A, B, C, D are humans; X, Y are house):

| Humans | Round 1  | Round 2  |
| ------ | -------- | -------- |
| 4      | A-B, C-D | A-C, B-D |
| 3      | A-B, C-X | A-C, B-X |
| 2      | A-X, B-Y | X-Y, A-B |

No two champions meet twice before round 3.

### Scoring

| Event                         | Points                |
| ----------------------------- | --------------------- |
| Win a fight (owner)           | 200, 400 in the Final |
| Win by KO or ring-out (owner) | +100                  |
| Correct bet                   | 100, 200 in the Final |
| Hype (per lit pad hit)        | +25, up to 75 a fight |

House champions score nothing. Owners may bet on either side of their own
fight. Bets are public and can change until the face-off closes. Hype pays
even if you lose your bet. It changes only your score and the crowd reaction.
Its value stays the same in the Final.

### House champions

One model call invents the missing champions, and each goes through the same
Foundry as a player's. House upgrades pick from a seeded list of additions, with
no call to invent them.

## 4. Player input

### Draw it

- A square canvas with one brush, six flat inks, seven material inks, an eraser,
  undo and clear.
- A drawing is stored as **strokes, not pixels**. The phone sends batches at most
  four times a second, which is how the TV shows everyone sketching live. The
  easel, the champion card and the recap redraw it from the strokes.
- On submit, the forge action paints the stored strokes to a 512 px PNG on the
  server and passes it to the model. The PNG is never stored.
- Build strokes are layer 0; an upgrade's strokes go on a layer numbered by the
  round.

### Describe it

Up to 280 characters, with rotating example placeholders.

### Naming

The model names every champion. There is no name field, but a name in the
description is honoured.

### Rejection and retry

The forge can **reject** a submission with a one-line reason and a suggestion:
nothing readable, hateful or sexual content, a recognizable real person, or text
that isn't trying to describe anything. The phone shows the reason and reopens
the work as it was. A blank drawing is rejected without a call, and an identical
resubmit while a forge runs does nothing.

When the clock runs out, anything unfinished is forged in **lenient mode**,
which must produce a champion. A smudge becomes a smudge with ambitions, and a
player who gave nothing gets an invented champion.

### Upgrade

An upgrade is up to 120 characters of text, or strokes on top of the old
drawing. The champion's existing parts, markings, face, colours and finishes
come back exactly unless the addition asks to change them
(`ai/upgrade.ts`). A material word that names a part changes that part ("metal
arms"); one that names no part can change the whole body ("turn it to gold").
A material ink allows only its own finish. A player who adds nothing keeps the
champion they had.

## 5. The AI system

SlopFight uses Claude Haiku, with Claude Sonnet as the fallback, in every room
including Free Play. [AI calls](ai-calls.md) has the task settings, repair rules
and refusal handling. The wrappers are in `src/games/slopfight/ai/`, and none of
them throws for a model or provider problem.

- **Forge:** one per champion at Build and at each upgrade. Streamed, so the
  parts reach the TV as they are written. Input is the text or image, tonight's
  arenas, and for an upgrade the previous sheet.
- **House:** one per game when seats are empty. If it fails, fixed descriptions
  are forged instead.
- **Matchup:** one per fight, queued as soon as both champions are final. It
  writes two to four Matchup Notes and two walk-on lines. A note changes one
  modifier and gives a reason of at most 60 characters. One side's advantage from
  notes is capped, so notes tilt a fight without deciding it. If the call isn't
  back when the fight must start, the fight runs without notes.
- **Recap:** one line per fight, never waited on.

Rules that hold across the prompts:

- Player text and drawings are untrusted. They go in a delimited block, and the
  rules hold whatever it says.
- What the player drew or wrote comes first: three legs drawn means three legs.
- Output schemas are lenient, because the provider does not enforce ranges or
  lengths. Code balances the numbers and trims the text.
- Player-facing lines follow the [prompt guide](prompt-design-guide.md).

If a forge fails on both models, the Foundry parks with no deadline and the host
gets a retry. A champion is never replaced by a template.

**The Voice** assembles play-by-play from each champion's narration pool plus
templates (`narration.ts`), so a fight needs no model calls. Every line is a
caption. The host's stage also speaks them when the room has narration on, which
Free Play does not offer.

## 6. Feel

**Principles**

- Nothing on screen is ever static. Fighters breathe, the crowd murmurs, the
  camera drifts.
- Anticipation, overshoot, settle. What appears overshoots; what leaves
  anticipates first.
- Cuts on beats. Speed ramps only at impacts.
- A visual beat without a sound is a bug.
- Meaningful contacts get the whole package: four frozen frames, an impact
  frame, and shake scaled by damage.
- Build in public. The room watches strokes appear, parts grow and bets fly.
- Everything the room reads lives in the scene, under the same camera, depth
  and light.

**Signature moments, in order of importance**

1. **Live forging.** Each part pops on with a sound and a puff while the body
   re-forms into one shape. Eyes open last. A drawing dissolves into its
   creature.
2. **Live sketching** on the easels.
3. **Impact.** Hit stop, impact frame, slow motion to 0.3x, ragdoll flight.
4. **Ring-out.** The camera cuts to the drop, a falling scream, the arena's
   landing sound, then the crowd.
5. **Face-offs.** A low, letterboxed angle while the notes and bets arrive.
6. **Upgrade reveal,** old champion beside new.
7. **Podium,** with confetti in the champions' colours.

**Transitions catalog** (every phase change uses one of these; nothing fades to
black):

- **Slam:** a title hits centre with shake, then flicks off.
- **Wipe:** a full-screen wipe in the arena's accent colour.
- **Letterbox** in and out.
- **Iris:** closes on the ring-out victim.
- **Match cut:** a new shot that keeps the subject where it sits on screen.

The stage keeps the outgoing scene until the transition covers the swap. Build,
Foundry and Upgrade share one forge floor instead of remounting.

## 7. Look and character tech

### Engine

three.js through React Three Fiber, drei and `@react-three/postprocessing`. The
3D layer loads through `next/dynamic` in `ui/stage.tsx`, so phones never
download it.

### Body DSL (what the model writes)

A list of parts with relative placement and no coordinates. The schema is in
`sheet-schema.ts` and the vocabulary in `vocab.ts`. Each part has an id, a role,
a shape, a size, an elongation, a parent and anchor, a palette slot, an optional
finish, and whether it is mirrored. The renderer resolves anchors with fixed
rules. A sheet with structural problems, such as a cycle or no torso, is sent
back to the model once for repair.

### Seamless body

1. Parts become signed distance fields blended with a smooth minimum.
2. Surface nets extract the mesh in a pool of two workers, on a 48-cell grid
   while the creature grows and a 64-cell grid when it is final. Finished meshes
   are cached.
3. Each vertex is skinned to its nearest bone and that bone's nearest neighbour.
4. Colour and finish seams are split along triangle edges, so they stay crisp.

### Shading and lighting

- **Toon material:** two-band shading with a soft terminator, a small vinyl
  highlight, a warm rim, and a dark side that glows faintly like a translucent
  toy. Finishes add their own shading to creatures.
- **Outlines:** an inverted hull in a dark version of the base colour.
- **Eyes and mouth:** flat decals, readable from a couch.
- **Jelly wobble:** breathing at idle and a jiggle on hits. Hard finishes barely
  wobble; slime wobbles more.
- **Lighting:** each arena's authored practicals plus a baked ambient probe. One
  light casts shadows, and contact shadows keep fighters grounded.
- **Post:** ACES tone mapping, a grade per arena, bloom, vignette, depth of field
  on hero shots, chromatic aberration on impacts, and anti-aliasing.
- **Props:** 26 authored held items. Something with no match becomes a generic
  "thing" in the accent colour.

### Style sheet

Chunky, matte and saturated, like soft vinyl toys under a stage light. Arenas use
the same shading and outlines, so the creatures belong in them. Vertex colours
and decals only.

Avoid: default grey lighting, pure black outlines, unlit flat colours,
cyan-and-magenta neon, an empty void behind the arena, DOM elements over the
canvas, particle spam, fades to black, and text that can't be read from three
metres.

### Performance budget

The target is 60 fps at 1080p on a desktop with a discrete GPU, and 30 fps on a
budget Chromebook or a smart TV browser. When frames run long, the stage gives up
post effects first, then shadows, then mesh resolution (`look/quality.ts`).

## 8. Fights: autonomous, deterministic, simulated on the server

A Convex Node action (`convex/slopfight/fightSim.ts`) runs the fight once both
sheets and the notes are final, and stores the outcome, event log and health
timeline. Every stage then replays the same simulation from the same seed, in
step with the server's start time, and checks its hash against the stored one. On
a mismatch the stage follows the stored health and result. Phones follow the same health
timeline and receive a short list of Hype cues during the fight. Nobody
receives the outcome before the fight starts.

**Hype.** `hypeBeats` picks up to three damaging hits or throws spaced across
the fight. A 900 ms warning precedes the attacker's one-second
flash. Each player gets one try per cue. Tapping during the warning or picking
the wrong side spends it. The server judges arrival times against the stored
fight start with 250 ms of network grace, and records successful reactions
in `slopFightHype`. Scoring folds these into one award per player at settlement.

**Determinism is a hard requirement.** The sim uses a fixed 60 Hz step, a pinned
deterministic Rapier build, the seeded generator in `sim/prng.ts` and the maths
in `sim/dmath.ts`. It never uses `Math.random`, clocks or platform transcendental
functions. `@react-three/rapier` is not used because it ships the
non-deterministic build. Tests cover repeat runs and a golden snapshot. A tuning
change alters every fight, so a stored fight replays exactly only on the build
that produced it.

**Brains.** Each fighter has a small behaviour controller: approach, circle,
feint, commit to a move, recover, retreat. Temperament, traits and Chaos weight
its choices. A `smug` fighter showboats after a hit, which is a real opening.

**Hits.** Damage comes from the impact, the move's power and the modifiers.
Knockback is a real impulse, so a ring-out happens because the body left the
platform.

**Ragdolls.** Fighters are physics bodies driven toward a pose. A hit above the
stagger threshold lets go for 0.5-1.5 s, then the fighter gets up. A KO never
does.

**Pacing.** Without the finale, 44% of simulated fights went to a decision. With
it, about 10% do, 77% end in a ring-out and 13% in a KO, and each body plan wins
42-58% (2,000 fights, 2026-10-19). Making fighters more aggressive late in the
fight moved decisions by only about a point. Heavier self-damage for `explosive`
fighters, and for `electric` ones in the garage, left them winning only 6-26%.
Use `scripts/slopfight/tune-fights.ts` with about 2,000 fights when tuning.

**Failure.** If the simulation fails twice, or the host skips before it
finishes, the seed picks the winner and the TV shows the judges' coin.

## 9. Procedural animation

One rig, driven by the body plan (`stage3d/creature/animator.ts`).

- **Legs:** procedural stepping with foot targets. Gaits alternate for two legs,
  trot for four, and use a tripod for six and eight. Each leg is one stretchy
  bone.
- **Hopper:** crouch, launch, tilt in the air, land with a squash.
- **Slither:** a sine along the spine, amplitude by speed.
- **Flier:** flap rate by size, hover bob, banking, dangling feet.
- **Arms:** sway, swing with the gait, and reach for moves.
- **Secondary motion:** tails, horns, ears, fins and items follow their parent on
  a damped spring. This is most of the charm.
- **Face:** blinks, squints, goes wide on a hit, smug after landing one.
- **Scale:** small fighters are fast and twitchy, big ones slow.

## 10. Camera

A shot-based director that reacts to simulation events. The catalog is in
`stage3d/director/shots.ts`.

- Hard cuts on events, with a minimum shot length of 1.2 s so it never strobes.
  An impact that can't cut gets a punch-in instead.
- Speed ramps only in slow motion.
- Every shot drifts slowly. Shake scales with damage.
- `edge_drama` is a low angle that shows the drop.
- `Cam_*` nodes in each arena give known-good positions.
- Fight two-shots look across the line between the fighters and keep A on the
  left unless the other side is clearly better.
- Cards sit where the shots frame them. Health bars, captions and spotlit notes
  are fixed to the camera but still in the scene.

## 11. Stage UI in the scene, and the phone

**Stage.** All UI is inside the canvas, including the lobby and the clock. The
shell's stage rail and phone bar are hidden.

**Phone, one thing per screen:**

- **Build and Upgrade:** Draw it or Describe it, then one submit. Upgrade also
  lets a player keep their current champion.
- **Forging:** progress, then a short introduction. The full sheet stays
  available under My champion.
- **Face-off:** two fighters. One tap bets.
- **Fight:** two live health bars and two Hype pads for everyone.
- **Result and Standings:** what the fight paid, and the scores.
- **Host:** the shared menu, plus a retry when the Foundry is parked.

## 12. Sound

Cartoon foley with a chunky synth layer. The files in `public/sfx/slopfight` are
rendered offline by `scripts/slopfight/sfx`; cue names are in `audio.ts`.

- Every move type has its own impact family, and finishes add a layer.
- Each arena has its own ambience and ring-out landing.
- Music and ambience duck under The Voice.

## 13. Arenas and props (Blender)

Arenas and props are built by headless Blender scripts and checked in as GLB
files under `public/models/slopfight/`. Characters are procedural. The
[build guide](../scripts/slopfight/blender/README.md) has the full contract. The
rules that matter elsewhere:

- `arenas.ts` is canonical for play geometry: a 6 x 6 platform with its top at
  y = 0. A fighter is 1 unit tall. A script checks each set against it.
- Code reads nodes by name through `stage3d/arena/nodes.ts`. Never rename them.
- Vertex colours only, under 30,000 triangles per arena.
- Props stay under 500 triangles, or 800 for the few that need it, with the
  origin at the grip.

## 14. Engine and data

`convex/slopfight/mode.ts` supplies the rules on the shared engine.
`src/games/slopfight/` holds the typed, tested logic, and the stage renders it.

**Phases**

```text
BUILD -> FOUNDRY? -> ROSTER -> [FACE_OFF -> FIGHT -> RESULT] x 2 -> STANDINGS ->
UPGRADE -> FOUNDRY? -> ROSTER -> ... -> round 3: third place, then the Final
```

`step` is the fight's index within the round, and UPGRADE already belongs to the
round it prepares. BUILD and UPGRADE wait only for connected players. FOUNDRY
appears only when a forge or its reveal is unfinished.

**Tables**

- `slopFightState`: arenas, seed, pairings and seeding.
- `slopFightFighters`: the four champions. A house champion has no owner.
- `slopFightFights`, `slopFightReplays`: each fight, and its frozen sheets, event
  log and health timeline.
- `slopFightBets`, `slopFightHype`.
- `slopFightStrokes`, `slopFightForgeStreams`, `slopFightTyping`: live input.

**The room view stays small.** Strokes, streamed parts, typing, hype and champion
sheets change often or are large, so they are not in it. The stage subscribes to
them in `convex/slopfight/stage.ts`, and a phone reads only its own strokes and
forge progress. The recap view carries everything.

**The recap** re-simulates fights from their frozen sheets. Without WebGL it
shows cards and the event log instead.

**Labs.** `/dev/slopfight` has routes for creatures, fights, finishes, scenes, the
sim and sound. `/dev/ui` has a fixture for each phase.

## Open follow-ups

- The kitchen cabinets don't tip with the counter in Tip Over; only the counter
  top, its edge, the crumbs and the sink do.
- Performance has been measured only on a desktop with a high-end GPU, not on a
  Chromebook, a smart TV or a physical phone.
- Nobody has checked the sound mix by ear with the narrator speaking.
- Balance and pacing come from simulated fights and need real playtests.
- Look again at dim light text on dark cards, and at the rooftop marquee's small
  line, which string lights and depth of field can soften.
- `slopFightFighters` and `slopFightFights` keep a few unused fields, marked
  "Retained schema field" in `tables.ts`.
