import { expect, test } from "vite-plus/test";
import { advanceRig, course, deliveryPoints, setPower, startRig } from "./rig";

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
  const rig = startRig(2, 2);
  const bumper = course(2).bumpers[0];
  rig.y = bumper.y;
  setPower(rig, 0, 1);
  setPower(rig, 1, -1);
  advanceRig(rig, 2, 820);
  expect(rig.bumps).toBeGreaterThan(0);
  expect(rig.x).toBeGreaterThan(bumper.x + bumper.r);
  const phone = structuredClone(rig);
  for (let ms = 830; ms <= 8000; ms += 10) advanceRig(phone, 2, ms);
  advanceRig(rig, 2, 8000);
  expect(rig).toMatchObject({ power: [0, 0], vx: 0, vy: 0, at: 8000 });
  expect(rig).toEqual(phone);
  expect(deliveryPoints(rig)).toBe(0);
});
