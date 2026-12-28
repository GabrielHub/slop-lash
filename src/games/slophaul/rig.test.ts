import { expect, test } from "vite-plus/test";
import { guide } from "./guide";
import { advanceRig, CLEARANCE, course, deliveryPoints, HOIST, setPower, startRig } from "./rig";

test("three equal pulls balance, then the two angled winches move straight right", () => {
  const rig = startRig(3, 1);
  for (let seat = 0; seat < 3; seat++) setPower(rig, seat, 1);
  advanceRig(rig, 1, 1000);
  expect(rig).toMatchObject({ ...course(1).start, vx: 0, vy: 0 });
  setPower(rig, 0, 0);
  advanceRig(rig, 1, 2000);
  expect(rig.x).toBeGreaterThan(course(1).start.x);
  expect(rig).toMatchObject({ y: course(1).start.y, vy: 0, power: [0, 0, 0] });
});

test("a bumper rebounds the cargo and a disconnected winch releases without another input", () => {
  const rig = startRig(3, 2);
  const bumper = course(2).bumpers[0];
  rig.y = bumper.y;
  setPower(rig, 0, 1);
  advanceRig(rig, 2, 1100);
  expect(rig.bumps).toBeGreaterThan(0);
  expect(rig.x).toBeGreaterThan(bumper.x + bumper.r);
  const phone = structuredClone(rig);
  for (let ms = 830; ms <= 8000; ms += 10) advanceRig(phone, 2, ms);
  advanceRig(rig, 2, 8000);
  expect(rig).toMatchObject({ power: [0, 0, 0], vx: 0, vy: 0, at: 8000 });
  expect(rig).toEqual(phone);
  expect(deliveryPoints(rig, 2)).toBe(0);
});

test("a center landing can recover the clean bonus but never doubles it", () => {
  const rig = startRig(2, 2);
  Object.assign(rig, course(2).target);
  advanceRig(rig, 2, 2000);
  const clean = deliveryPoints(rig, 2);
  rig.bumps = 2;
  expect(deliveryPoints(rig, 2)).toBe(clean);
  rig.x += course(2).radius * 0.8;
  expect(deliveryPoints(rig, 2)).toBe(clean - 50);
  rig.bumps = 0;
  expect(deliveryPoints(rig, 2)).toBe(clean);
});

test("two winches clear a bumper together, dropping onto it kicks the load off", () => {
  const rig = startRig(2, 2);
  const bumper = course(2).bumpers[0];
  rig.y = bumper.y;
  setPower(rig, 0, 1);
  setPower(rig, 1, -1);
  advanceRig(rig, 2, 1100);
  expect(Math.abs(rig.x - bumper.x)).toBeLessThan(bumper.r);
  expect(rig.height).toBeGreaterThan(CLEARANCE);
  const dropped = structuredClone(rig);
  advanceRig(rig, 2, 1850);
  expect(rig.x).toBeLessThan(bumper.x - bumper.r);
  expect(rig.bumps).toBe(0);
  setPower(dropped, 0, 0);
  setPower(dropped, 1, 0);
  advanceRig(dropped, 2, 2400);
  expect(dropped.bumps).toBe(1);
  expect(dropped.height).toBe(0);
  expect(Math.abs(dropped.x - bumper.x)).toBeGreaterThan(bumper.r);
});

test("a balanced hoist above the goal must be lowered before the crew can land", () => {
  const rig = startRig(4, 3);
  Object.assign(rig, course(3).target, { height: HOIST });
  setPower(rig, 0, 1);
  setPower(rig, 2, 1);
  advanceRig(rig, 3, 1300);
  expect(rig.settled).toBe(0);
  setPower(rig, 0, 0);
  setPower(rig, 2, 0);
  advanceRig(rig, 3, 1850);
  expect(rig).toMatchObject({ height: 0, delivered: false });
  expect(advanceRig(rig, 3, 2600).delivered).toBe(true);
});

test("following the TV calls to move, brake and land works with each crew size", () => {
  for (const count of [2, 3, 4]) {
    for (const round of [1, 2, 3]) {
      const rig = startRig(count, round);
      const online = rig.power.map(() => true);
      for (let t = 0; t < 30_000 && !rig.delivered; t += 400) {
        const calls = guide(rig, round, online);
        for (let i = 0; i < count; i++)
          setPower(rig, i, calls.find((c) => c.seat === i)?.power ?? 0);
        advanceRig(rig, round, t + 400);
      }
      expect(rig.delivered).toBe(true);
      expect(rig.bumps).toBe(0);
    }
  }
});
