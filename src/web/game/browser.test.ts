import { expect, spyOn, test } from "bun:test";
import * as React from "react";
import { App } from "../App";
import { LANTERN_LIFETIME_MS } from "./simulation";

test("plays from mount through darkness and keyboard restart without pausing the lantern", () => {
  const document = Object.assign(new EventTarget(), { hidden: false });
  const frames = new Map<number, FrameRequestCallback>();
  let now = 0;
  let nextFrame = 0;
  const browser = Object.assign(new EventTarget(), {
    document,
    performance: { now: () => now },
    requestAnimationFrame(callback: FrameRequestCallback) {
      frames.set(++nextFrame, callback);
      return nextFrame;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
  });
  const labels: string[] = [];
  type Circle = { x: number; y: number; radius: number };
  let light: Circle | undefined;
  let arc: Circle | undefined;
  let clip: Circle | undefined;
  const noop = () => {};
  const ctx = {
    fillRect(_x: number, _y: number, _width: number, height: number) {
      if (height === canvas.height) {
        labels.length = 0;
        light = undefined;
      } else {
        // Observe the light that bounds the room fill, not just an arc in the path.
        light = clip;
      }
    },
    fillText: (text: string) => labels.push(text),
    save: noop, strokeRect: noop, fill: noop,
    beginPath() { arc = undefined; },
    arc(x: number, y: number, radius: number) { arc = { x, y, radius }; },
    clip() { clip = arc; },
    restore() { clip = undefined; },
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  Object.assign(ctx, { canvas });
  const tick = (ms: number) => {
    now += ms;
    if (frames.size !== 1) throw new Error(`Expected one scheduled frame, got ${frames.size}`);
    const [id, callback] = frames.entries().next().value!;
    frames.delete(id);
    callback(now);
  };
  const advanceTo = (end: number) => {
    while (now < end) tick(Math.min(16, end - now));
  };
  const key = (type: string, key: string, repeat = false) =>
    browser.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { key, repeat }));
  const visibility = (hidden: boolean) => {
    document.hidden = hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  };

  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: browser });
  let unmount: ReturnType<React.EffectCallback> = undefined;
  try {
    // Stand in for React's commit: attach the rendered canvas ref before running
    // the real App effect. The browser adapter and simulation are not mocked.
    const ref = spyOn(React, "useRef").mockReturnValue({ current: null });
    const effect = spyOn(React, "useEffect").mockImplementation(() => {});
    try {
      const rendered = App().props.children;
      expect(rendered.type).toBe("canvas");
      rendered.ref.current = canvas;
      unmount = effect.mock.calls[0]?.[0]();
    } finally {
      effect.mockRestore();
      ref.mockRestore();
    }

    const spawn = light!;
    expect(spawn).toBeDefined();
    expect(labels.join(" ")).toMatch(/arrow keys.*wasd/i);
    tick(16);
    expect(light).toBeDefined(); // idle first draw and frame, well within 2 s

    const bindings = [
      ["ArrowRight", "D", "x", 1], ["ArrowLeft", "A", "x", -1],
      ["ArrowDown", "S", "y", 1], ["ArrowUp", "W", "y", -1],
    ] as const;
    for (const [arrow, letter, axis, sign] of bindings) {
      for (const binding of [arrow, letter]) {
        const before = light!;
        if (binding === arrow) expect(key("keydown", binding)).toBe(false); // no scrolling
        else key("keydown", binding);
        tick(16);
        const moved = light!;
        expect((moved[axis] - before[axis]) * sign).toBeGreaterThan(0);
        const other = axis === "x" ? "y" : "x";
        expect(moved[other]).toBe(before[other]);
        key("keyup", binding);
        tick(16);
        expect(light!.x).toBe(moved.x);
        expect(light!.y).toBe(moved.y);
      }
    }

    advanceTo(59_999);
    expect(light!.radius).toBeLessThan(spawn.radius);
    advanceTo(90_000);
    expect(light).toBeUndefined();
    const summary = labels.join(" ");
    expect(summary).toMatch(/\bdepth(?: reached)?\s*[:=]?\s*1(?![\d.])/i);
    const seconds = summary.match(/\b(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?)\b/i);
    expect(Number(seconds?.[1])).toBe(LANTERN_LIFETIME_MS / 1000);

    key("keydown", "R");
    tick(16); // restart is drawn within one second
    expect(light).toEqual(spawn);
    const restartedAt = now;
    key("keydown", "ArrowRight");
    tick(16);
    const beforeHide = light!;
    visibility(true);
    tick(29_800);
    visibility(false);
    tick(16);
    expect(light!.x).toBe(beforeHide.x);
    expect(light!.y).toBe(beforeHide.y);
    expect(light!.radius).toBeLessThan(beforeHide.radius);

    key("keydown", "ArrowLeft");
    tick(16);
    const beforeGap = light!;
    tick(29_000);
    expect(light!.x).toBeLessThan(beforeGap.x);
    expect(light!.x).toBeGreaterThan(canvas.width / 4); // no 29-second movement replay
    expect(light!.radius).toBeLessThan(beforeGap.radius);
    browser.dispatchEvent(new Event("blur"));
    key("keydown", "ArrowLeft", true);
    const beforeBlurFrame = light!;
    tick(500);
    expect(light!.x).toBe(beforeBlurFrame.x);
    advanceTo(restartedAt + 90_000);
    expect(light).toBeUndefined();
    key("keydown", "R", true);
    tick(16);
    expect(light).toBeUndefined();
  } finally {
    unmount?.();
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
  expect(frames.size).toBe(0);
});
