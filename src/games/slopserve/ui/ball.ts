import * as T from "three";
import { contactWindow, opposite } from "../rally";
import { halo } from "./court";
import { BOUNCE, type MatchFrame, shotProgress } from "./match-frame";

const clamp = (t: number) => Math.max(0, Math.min(1, t));
const yellow = new T.Color("#e3ff42");
const orange = new T.Color("#ff3811");
const gold = new T.Color("#ffb013");
const mint = new T.Color("#53ffe1");
const white = new T.Color("#fffac1");

function ballMesh() {
  const ball = new T.Mesh(new T.SphereGeometry(0.243, 20, 14), new T.MeshBasicMaterial());
  // Closed seam on the sphere, visible as it spins end over end.
  const seam = new T.CatmullRomCurve3(
    Array.from({ length: 36 }, (_, i) => {
      const t = (i / 36) * Math.PI * 2;
      return new T.Vector3(Math.cos(t), 0.84 * Math.cos(t * 2), Math.sin(t))
        .normalize()
        .multiplyScalar(0.243);
    }),
    true,
  );
  const piping = new T.Mesh(
    new T.TubeGeometry(seam, 56, 0.022, 5, true),
    new T.MeshBasicMaterial({ color: 0xffffff }),
  );
  ball.add(piping);
  return ball;
}

export function matchBall(scene: T.Scene, shadow: T.Texture, spots: T.Vector3[]) {
  const ball = ballMesh();
  const glow = new T.Sprite(
    new T.SpriteMaterial({
      map: halo(["#fff", "#ffffffaa", "#ffffff19", "#ffffff00"]),
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  const trail = new T.InstancedMesh(new T.SphereGeometry(1, 8, 5), new T.MeshBasicMaterial(), 28);
  const target = new T.Mesh(
    new T.RingGeometry(0.367, 0.434, 64),
    new T.MeshBasicMaterial({
      color: 0xfeffaa,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    }),
  );
  const foot = new T.Mesh(
    new T.PlaneGeometry(1.1, 0.9),
    new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false }),
  );
  const border = new T.Mesh(
    new T.RingGeometry(0.347, 0.453, 64),
    new T.MeshBasicMaterial({
      color: 0x0d2040,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
      depthTest: false,
    }),
  );
  border.renderOrder = 8;
  target.add(border);
  foot.rotation.x = -Math.PI / 2;
  const streaks = new T.InstancedMesh(
    new T.ConeGeometry(0.064, 1, 4),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    18,
  );
  const splash = new T.Mesh(
    new T.RingGeometry(0.88, 1, 44),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
  );
  splash.rotation.x = -Math.PI / 2;
  const landing = new T.Mesh(
    new T.RingGeometry(0.82, 1, 48),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
  );
  landing.rotation.x = -Math.PI / 2;
  const group = new T.Group();
  group.add(ball, glow, trail, target, foot, streaks, splash, landing);
  scene.add(group);
  const matrix = new T.Matrix4();
  const color = new T.Color();
  const sample = new T.Vector3();

  return ({ match, phase, step, reduced, winner }: MatchFrame, elapsed: number) => {
    group.visible = winner === null;
    if (!group.visible) return;
    const { shot, turn, read, flightMs } = match;
    const from = opposite(turn);
    const flying = phase === "RALLY";
    const smash = shot === "smash";
    const start = spots[from];
    const end = spots[turn];
    const progress = flying ? clamp(elapsed / flightMs) : 1;
    const opensAt = flying ? 1 - contactWindow(step, match).early / flightMs : 1;
    const position = (t: number, out: T.Vector3) => {
      const p = flying ? shotProgress(t, opensAt) : 1;
      out.lerpVectors(start, end, p);
      // Two ballistic segments meet on the ground at the landing mark.
      // A successful lane read takes pace off even a smash.
      if (p < BOUNCE) {
        const u = p / BOUNCE;
        const rise = read ? 2.86 : smash ? 1.32 : 2.06;
        out.y = T.MathUtils.lerp(start.y, 0.24, u) + rise * 4 * u * (1 - u);
      } else {
        const u = (p - BOUNCE) / (1 - BOUNCE);
        out.y = T.MathUtils.lerp(0.24, end.y, u * (2 - u));
      }
      return p;
    };
    const distance = position(progress, ball.position);
    const size = 1 - 0.018 * ball.position.z;
    ball.scale.setScalar(size);
    if (!reduced) ball.scale.y *= 1 - 0.27 * Math.max(0, 1 - Math.abs(distance - BOUNCE) * 16);
    ball.material.color.copy(smash ? white : yellow);
    ball.rotation.set(reduced ? 0 : progress * 21, progress * 2, progress * 4);
    foot.position.set(ball.position.x, 0.03, ball.position.z);
    foot.material.opacity = 1 - ball.position.y * 0.17;
    glow.position.copy(ball.position);
    glow.scale.setScalar(smash ? 1.62 : 0.98);
    glow.material.color.copy(smash ? orange : yellow);
    const open = progress >= opensAt;
    landing.visible = flying && distance < BOUNCE;
    if (landing.visible) {
      landing.position.lerpVectors(start, end, BOUNCE);
      landing.position.y = 0.038;
      landing.scale.setScalar(1.18 - 0.68 * distance);
      landing.material.color.copy(read ? mint : smash ? gold : yellow);
      landing.material.opacity = 0.54 + 0.52 * distance;
    }
    target.material.color.copy(open ? yellow : white);
    target.position.copy(end);
    target.lookAt(0, 10.6, 22);
    target.scale.setScalar((1 + 1.7 * (1 - progress)) * (1 - 0.018 * end.z));
    target.renderOrder = 9;
    trail.visible = flying && !reduced && progress < 1;
    if (trail.visible) {
      trail.count = smash ? 28 : 17;
      for (let i = 0; i < trail.count; i++) {
        position(Math.max(0, progress - (i + 1) * (smash ? 0.0095 : 0.0065)), sample);
        const t = 1 - i / trail.count;
        const r = Math.sqrt(t) * (smash ? 0.242 : 0.17);
        matrix.makeScale(r, r, r).setPosition(sample);
        trail.setMatrixAt(i, matrix);
        if (read) {
          color.copy(mint).lerp(white, t * t);
        } else if (smash) {
          color
            .copy(orange)
            .lerp(gold, t ** 2)
            .lerp(white, t ** 7);
        } else {
          color.copy(yellow).lerp(white, t * t);
        }
        trail.setColorAt(i, color);
      }
      trail.instanceMatrix.needsUpdate = true;
      trail.instanceColor!.needsUpdate = true;
      trail.frustumCulled = false;
    }
    streaks.visible = flying && !reduced && elapsed < 360;
    if (streaks.visible) {
      streaks.frustumCulled = false;
      const t = clamp(elapsed / 360);
      streaks.position.copy(start);
      streaks.lookAt(0, 10.6, 22);
      streaks.material.opacity = 1 - t;
      const strength = smash ? 1.5 : 1;
      for (let i = 0; i < streaks.count; i++) {
        const angle = (i * 2 * Math.PI) / streaks.count;
        const radius = 0.22 + Math.sqrt(t) * (1.1 + 0.38 * Math.cos(i * 7)) * strength;
        matrix.makeRotationZ(-angle);
        matrix.scale(sample.set(strength, strength * (1 - t), 1));
        matrix.setPosition(Math.sin(angle) * radius, Math.cos(angle) * radius, 0.32);
        streaks.setMatrixAt(i, matrix);
        streaks.setColorAt(i, i % 2 ? white : smash ? orange : yellow);
      }
      streaks.instanceMatrix.needsUpdate = true;
      streaks.instanceColor!.needsUpdate = true;
    }
    splash.visible = flying && !reduced && distance >= BOUNCE && distance < 0.98;
    if (splash.visible) {
      const t = (distance - BOUNCE) / 0.23;
      splash.position.lerpVectors(start, end, BOUNCE);
      splash.position.y = 0.035;
      splash.material.color.copy(read ? mint : smash ? orange : white);
      splash.scale.setScalar(0.3 + t * 1.07);
      splash.material.opacity = 1 - t;
    }
  };
}
