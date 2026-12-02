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
  expect(right.x - run.x).toBeCloseTo(1.6);
  expect(right.y).toBe(run.y);
  const diagonal = step(run, { ...idle, x: -1, y: 1 }, TICK);
  expect(diagonal.x - run.x).toBeCloseTo(-1.6 / Math.SQRT2);
  expect(diagonal.y - run.y).toBeCloseTo(1.6 / Math.SQRT2);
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

test("light shrinks on fixed steps and death freezes the run at 75 seconds", () => {
  let run = freshRun();
  for (let i = 0; i < 3750; i++) run = step(run, idle, TICK);
  expect(lightFraction(run)).toBe(0.5);
  for (let i = 3750; i < 7499; i++) run = step(run, idle, TICK);
  expect(lightFraction(run)).toBeCloseTo(10 / 75_000, 8);
  const dead = step(run, { ...idle, y: -1 }, TICK);
  expect(dead.elapsedMs).toBe(75_000);
  expect(lightFraction(dead)).toBe(0);
  expect(step(dead, { ...idle, x: 1 }, TICK)).toBe(dead);
  expect(step(run, { ...idle, y: -1 }, 2 * TICK)).toEqual(dead);
});

test("restart is ignored alive (including the expiry tick) and resets a dead run without stepping the new one", () => {
  const run = step(freshRun(), { ...idle, x: -1 }, LANTERN_LIFETIME_MS - TICK);
  const dead = step(run, restart, TICK);
  expect(dead).toEqual(step(run, { ...restart, restart: false }, TICK));
  expect(lightFraction(dead)).toBe(0);
  const reset = step(dead, restart, TICK);
  expect(reset).toEqual(freshRun());
  const next = step(reset, idle, TICK);
  expect(next.elapsedMs).toBe(TICK);
  expect(lightFraction(next)).toBeLessThan(1);
});
