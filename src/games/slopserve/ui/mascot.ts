import * as T from "three";
import { contactWindow } from "../rally";
import type { MatchFrame } from "./match-frame";

const names = ["Fox", "Bunny", "Bear", "Frog"];
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const laneX = (lane: number) => (lane ? 4.23 : -4.23);
const baseline = (side: number) => (side ? -7 : 7);

export function playerRig(group: T.Group, index: number, shadow: T.Texture) {
  const key = names[index];
  const joint = (name: string) => group.getObjectByName(key + name)!;
  const model = joint("");
  const head = joint("_Head");
  const eyes = joint("_Eyes");
  const ears = joint("_Ears");
  const paw = joint("_Paw");
  const left = joint("_Left");
  const right = joint("_Right");
  const tail = joint("_Tail");
  const racket = joint("_Racket");
  const side = index < 2 ? 0 : 1;
  const slot = index % 2;
  const soft = new T.Mesh(
    new T.PlaneGeometry(2.5, 1.6),
    new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false }),
  );
  soft.rotation.x = -Math.PI / 2;
  const halo = new T.Mesh(
    new T.RingGeometry(0.96, 1.04, 56),
    new T.MeshBasicMaterial({ color: 0xe6ff58 }),
  );
  halo.rotation.x = -Math.PI / 2;
  group.add(soft, halo);
  // Local centre of the strings is head(0, .79) relative to the shoulder
  // pivot in players.py, with glTF's Y-up conversion. Sample the planted
  // pose once per lane, so neither the target nor the flight path chases
  // the backswing while the animal is still running.
  const strings = new T.Vector3();
  const yaw = side ? 0.22 : 1.22;
  let lane: number | undefined;
  let startX = 0;
  let runStarted = 0;

  return (
    { match, phase, step, reduced, winner }: MatchFrame,
    elapsed: number,
    time: number,
    spots: T.Vector3[],
  ) => {
    const team = match.teams[side];
    model.visible = soft.visible = !!team.players[slot];
    halo.visible = false;
    if (!model.visible) {
      lane = undefined;
      return;
    }
    const goal = team.players.length === 1 ? team.lane : slot;
    const dir = goal ? -1 : 1;
    if (lane !== goal) {
      startX = lane === undefined ? laneX(goal) : model.position.x;
      // A subsequent exchange starts a new shot clock even if we stayed
      // on this side. Only a change of lane starts another run.
      runStarted = time - elapsed;
      lane = goal;
      model.position.set(laneX(goal), 0, baseline(side));
      model.scale.set(dir, 1, 1);
      model.rotation.set(0, dir * yaw, 0);
      racket.rotation.set(0, -yaw, 0);
      racket.localToWorld(strings.set(0.9606, 0.3493, 0.16));
      // Ball centre sits one compressed radius in front of the string bed.
      strings.z += side ? 0.19 : -0.19;
    }
    if (team.lane === goal) spots[side] = strings;
    const travel = reduced ? 1 : clamp((time - runStarted) / 480);
    const stride = startX === laneX(goal) ? 0 : Math.sin(Math.PI * travel);
    const active = winner === null && match.turn === side && team.lane === goal;
    const hit = phase === "RALLY" && side !== match.turn && team.lane === goal;
    const won = winner === side;
    const lost = winner !== null && !won;
    const cycle = time * 0.0035 + index * 1.7;
    const breathing = reduced ? 0 : Math.sin(cycle);
    const approach =
      phase === "RALLY" && !reduced
        ? clamp(elapsed / (match.flightMs - contactWindow(step, match).early))
        : 0;
    const reach = active ? Math.sin(Math.PI * approach) : 0;
    const shuffle = Math.sin(approach * 4 * Math.PI) * reach;
    const run = Math.sin(travel * 5 * Math.PI) * stride + shuffle * 0.82;
    const motion = reduced ? 1 : clamp((elapsed - 35) / 630);
    const swing = hit ? Math.sin(Math.PI * (1 - (1 - motion) ** 3)) : 0;
    const drive = hit ? Math.sin(Math.PI * motion) : 0;
    const planted = active ? 1 - reach : hit ? 1 - motion : 0;
    // In doubles the off-ball player split-steps inside to cover the line.
    const cover = team.players.length === 2 && !active && !hit ? Math.sin(Math.PI * approach) : 0;
    const smash = hit && match.shot === "smash";
    const hop = won && !reduced ? Math.abs(Math.sin(elapsed * 0.006)) : 0;
    const jump =
      hop * 0.55 +
      (smash ? (side ? 0.69 : 0.96) : 0.34) * drive +
      0.19 * Math.abs(run) +
      0.14 * cover;
    const x =
      T.MathUtils.lerp(startX, laneX(goal), 1 - (1 - travel) ** 2) +
      dir * (drive * 0.64 - reach * 0.68 + cover * 0.93);
    const z = baseline(side) + (side ? 1 : -1) * (0.96 * reach + 0.83 * drive + 1.07 * cover);
    const idle = breathing * (1 - planted);
    const posture = lost ? 0.85 : 1 + 0.018 * idle - 0.15 * reach + 0.07 * hop - 0.1 * cover;
    // Turn to follow play, wind back, then turn through the ball.
    const turn =
      winner !== null ? 0.16 : yaw + (side ? -0.44 : 0.65) * reach + (side ? 0.68 : 1.13) * swing;
    model.position.set(x, jump, z);
    model.scale.set(dir, posture, 1);
    model.rotation.set(
      0.12 * reach + 0.13 * Number(lost),
      dir * turn,
      dir * (-0.16 * stride + 0.18 * swing + 0.11 * reach),
    );
    const blink = (time + index * 892) % 3450;
    eyes.scale.y = lost
      ? 0.26
      : !reduced && blink < 145
        ? Math.max(0.08, Math.abs(1 - blink / 72))
        : 1;
    head.rotation.set(
      lost ? 0.42 : 0.03 * breathing - 0.12 * hop - (side ? 0.03 : 0.21),
      -turn * 0.48 + (side ? 0.05 : phase === "RALLY" ? 0.36 + reach * 0.56 + swing * 0.41 : 0),
      0.07 * breathing + 0.18 * swing,
    );
    ears.rotation.x = 0.17 * run + 0.16 * swing - 0.2 * hop;
    tail.rotation.y = 0.33 * breathing + 0.48 * run;
    racket.rotation.set(
      -0.24 * swing,
      -turn + (side ? 1 : -1) * (0.87 * reach - 1.95 * swing) + 0.18 * run,
      won ? 0.43 + 0.18 * hop : lost ? -0.91 : 0.05 * idle + 0.74 * swing - 0.35 * reach,
      "YXZ",
    );
    paw.rotation.z = won
      ? -1.84 + 0.28 * hop
      : lost
        ? 0.77
        : -0.84 * swing + 0.15 * breathing - 1.17 * cover;
    left.rotation.x = run * 0.88 + drive * 0.56 + cover * 0.64;
    right.rotation.x = -run * 0.88 - drive * 0.56 - cover * 0.64;
    left.rotation.z = -0.22 * hop + 0.21 * run;
    right.rotation.z = 0.22 * hop - 0.21 * run;
    halo.visible = active;
    halo.position.set(x, 0.024, z);
    soft.position.set(x, 0.013, z);
    soft.material.opacity = 0.82 - 0.62 * jump;
  };
}
