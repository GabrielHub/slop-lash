import * as T from "three";
import { contactWindow } from "../rally";
import type { MatchFrame } from "./match-frame";

const names = ["Fox", "Bunny", "Bear", "Frog"];
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const laneX = (lane: number) => (lane ? 4.23 : -4.23);
const baseline = (side: number) => (side ? -7 : 7);

// Returns a world-space ball position at the string bed. A left-handed
// stance mirrors the whole rig, including grip, shoulder and racket.
export function contact(side: number, lane: number) {
  const dir = lane ? -1 : 1;
  return new T.Vector3(
    laneX(lane) + dir * (side ? 1.39 : 1.26),
    1.54,
    baseline(side) + (side ? 0.31 : -0.035),
  );
}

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
  let lane: number | undefined;
  let startX = 0;
  let runStarted = 0;

  return ({ match, phase, step, reduced, winner }: MatchFrame, elapsed: number, time: number) => {
    const team = match.teams[side];
    model.visible = soft.visible = !!team.players[slot];
    halo.visible = false;
    if (!model.visible) {
      lane = undefined;
      return;
    }
    const goal = team.players.length === 1 ? team.lane : slot;
    if (lane !== goal) {
      startX = lane === undefined ? laneX(goal) : model.position.x;
      // A subsequent exchange starts a new shot clock even if we stayed
      // on this side. Only a change of lane starts another run.
      runStarted = time - elapsed;
      lane = goal;
    }
    const travel = reduced ? 1 : clamp((time - runStarted) / 480);
    const stride = startX === laneX(goal) ? 0 : Math.sin(Math.PI * travel);
    const active = winner === null && match.turn === side && team.lane === goal;
    const hit = phase === "RALLY" && side !== match.turn && team.lane === goal;
    const won = winner === side;
    const lost = winner !== null && !won;
    const dir = goal ? -1 : 1;
    const cycle = time * 0.0035 + index * 1.7;
    const breathing = reduced ? 0 : Math.sin(cycle);
    const approach =
      active && phase === "RALLY" && !reduced
        ? clamp(elapsed / (match.flightMs - contactWindow(step, match).early))
        : 0;
    const reach = Math.sin(Math.PI * approach);
    const shuffle = Math.sin(approach * 4 * Math.PI) * reach;
    const run = Math.sin(travel * 5 * Math.PI) * stride + shuffle * 0.36;
    const motion = reduced ? 1 : clamp(elapsed / 545);
    const swing = hit ? Math.sin(Math.PI * Math.sqrt(motion)) : 0;
    const track =
      !side && !reduced && phase === "RALLY"
        ? active
          ? clamp(approach * 3)
          : hit
            ? 1 - motion
            : 0
        : 0;
    const smash = hit && match.shot === "smash";
    const hop = won && !reduced ? Math.abs(Math.sin(elapsed * 0.006)) : 0;
    const jump = hop * 0.47 + (smash ? 0.47 : 0.19) * swing + 0.175 * Math.abs(run);
    const x =
      T.MathUtils.lerp(startX, laneX(goal), 1 - (1 - travel) ** 2) +
      dir * (swing * 0.44 - reach * 0.32);
    const z = baseline(side) + (side ? 1 : -1) * (0.43 * reach + 0.38 * swing);
    const posture = lost ? 0.85 : 1 + 0.012 * breathing - 0.075 * reach + 0.04 * hop;
    // Face the lens to celebrate. On court the near pair play side-on,
    // the far pair face the net, each turning through the stroke.
    const yaw = winner === null ? (side ? 0.2 : 1.04 + 0.44 * reach) : 0.16;
    model.position.set(x, jump, z);
    model.scale.set(dir, posture, 1);
    model.rotation.set(
      0.09 * reach + 0.13 * Number(lost),
      dir * (yaw + (side ? 0.43 : 0.89) * swing),
      dir * (-0.16 * stride + 0.08 * swing),
    );
    const blink = (time + index * 892) % 3450;
    eyes.scale.y = lost
      ? 0.26
      : !reduced && blink < 145
        ? Math.max(0.08, Math.abs(1 - blink / 72))
        : 1;
    head.rotation.set(
      lost ? 0.42 : 0.03 * breathing - 0.12 * hop - (side ? 0.03 : 0.21),
      -yaw * 0.48 + 0.12 * reach + track * 1.04,
      0.07 * breathing + 0.18 * swing,
    );
    ears.rotation.x = 0.17 * run + 0.16 * swing - 0.2 * hop;
    tail.rotation.y = 0.33 * breathing + 0.48 * run;
    racket.rotation.set(
      -0.24 * swing,
      -yaw + 0.48 * run + (side ? -1.85 : 0.53) * swing,
      won ? 0.43 + 0.18 * hop : lost ? -0.91 : 0.05 * breathing + 0.57 * swing - 0.27 * reach,
      "YXZ",
    );
    paw.rotation.z = won ? -1.84 + 0.28 * hop : lost ? 0.77 : -0.75 * swing + 0.15 * breathing;
    left.rotation.x = run * 0.88;
    right.rotation.x = -run * 0.88;
    left.rotation.z = -0.22 * hop + 0.21 * run;
    right.rotation.z = 0.22 * hop - 0.21 * run;
    halo.visible = active;
    halo.position.set(x, 0.024, z);
    soft.position.set(x, 0.013, z);
    soft.material.opacity = 0.82 - 0.62 * jump;
  };
}
