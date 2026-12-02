import { expect, test } from "bun:test";
import { freshRun, LANTERN_LIFETIME_MS, lightFraction, PLAYER_RADIUS, ROOM, step } from "./simulation";

const idle = { x: 0, y: 0, restart: false };
const restart = { x: 1, y: 0, restart: true };
const TICK = 10;

test("starts at the center of depth one with a full lantern", () => {
  const run = freshRun();
  expect(run).toEqual({ x: ROOM.width / 2, y: ROOM.height / 2, depth: 1, elapsedMs: 0 });
  expect(lightFraction(run)).toBe(1);
});

test("moves at the same speed on a cardinal or diagonal heading", () => {
  const run = freshRun();
  const right = step(run, { ...idle, x: 1 }, TICK);
  expect(right.x).toBeGreaterThan(run.x);
  expect(right.y).toBe(run.y);
  const diagonal = step(run, { ...idle, x: -1, y: 1 }, TICK);
  expect(diagonal.x).toBeLessThan(run.x);
  expect(diagonal.y).toBeGreaterThan(run.y);
  expect(Math.hypot(diagonal.x - run.x, diagonal.y - run.y)).toBeCloseTo(right.x - run.x);
});

test("keeps the entire player inside all four walls", () => {
  let run = freshRun();
  for (let i = 0; i < 600; i++) run = step(run, { ...idle, x: -1, y: -1 }, TICK);
  expect(run.x).toBe(PLAYER_RADIUS);
  expect(run.y).toBe(PLAYER_RADIUS);
  for (let i = 0; i < 600; i++) run = step(run, { ...idle, x: 1, y: 1 }, TICK);
  expect(run.x).toBe(ROOM.width - PLAYER_RADIUS);
  expect(run.y).toBe(ROOM.height - PLAYER_RADIUS);
});

test("light shrinks on fixed steps and death freezes the run within 60–90 seconds", () => {
  let run = freshRun();
  let beforeExpiry = run;
  const heading = { ...idle, y: -1 };
  const first = step(run, idle, TICK);
  expect(lightFraction(first)).toBeLessThan(lightFraction(run));
  run = first;
  for (let ms = TICK; ms < 90_000 && lightFraction(run) > 0; ms += TICK) {
    beforeExpiry = run;
    run = step(run, idle, TICK);
  }
  expect(run.elapsedMs).toBeGreaterThanOrEqual(60_000);
  expect(run.elapsedMs).toBeLessThanOrEqual(90_000);
  expect(lightFraction(run)).toBe(0);
  expect(step(run, heading, TICK)).toEqual(run);
  const finalStepMs = run.elapsedMs - beforeExpiry.elapsedMs;
  expect(step(beforeExpiry, heading, finalStepMs + TICK)).toEqual(step(beforeExpiry, heading, finalStepMs));
});

test("restart is ignored alive (including the expiry tick) and resets a dead run without stepping the new one", () => {
  const run = step(freshRun(), { ...idle, x: -1 }, LANTERN_LIFETIME_MS - TICK);
  const dead = step(run, restart, TICK);
  expect(dead).toEqual(step(run, { ...restart, restart: false }, TICK));
  expect(step(dead, restart, TICK)).toEqual(freshRun());
});
