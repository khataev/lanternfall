import { expect, test } from "bun:test";
import { mountGame } from "./browser";
import { LANTERN_LIFETIME_MS } from "./simulation";

test("plays from mount through darkness and keyboard restart without pausing the lantern", () => {
  const document = Object.assign(new EventTarget(), { hidden: false });
  const frames = new Map<number, FrameRequestCallback>();
  let now = 100;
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
  let light: { x: number; y: number; radius: number } | undefined;
  const noop = () => {};
  const ctx = {
    fillRect(_x: number, _y: number, _width: number, height: number) {
      if (height === canvas.height) {
        labels.length = 0;
        light = undefined;
      }
    },
    fillText: (text: string) => labels.push(text),
    save: noop, restore: noop, beginPath: noop, clip: noop, strokeRect: noop, fill: noop,
    arc(x: number, y: number, radius: number) { light ??= { x, y, radius }; },
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  Object.assign(ctx, { canvas });
  const tick = (ms: number) => {
    now += ms;
    expect(frames.size).toBe(1);
    const [id, callback] = frames.entries().next().value!;
    frames.delete(id);
    callback(now);
  };
  const key = (type: string, key: string, repeat = false) =>
    browser.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { key, repeat }));
  const visibility = (hidden: boolean) => {
    document.hidden = hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  };

  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: browser });
  let unmount: (() => void) | undefined;
  try {
    unmount = mountGame(canvas as unknown as HTMLCanvasElement);
    const spawn = light!;
    expect(spawn).toBeDefined();
    expect(labels.join(" ")).toMatch(/arrow keys.*wasd/i);

    expect(key("keydown", "ArrowRight")).toBe(false); // prevent scrolling
    tick(100);
    expect(light!.x).toBeGreaterThan(spawn.x);
    key("keyup", "ArrowRight");
    key("keydown", "W");
    tick(100);
    expect(light!.y).toBeLessThan(spawn.y);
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
    tick(90_000 - (now - 100));
    expect(light).toBeUndefined();
    const summary = labels.join(" ");
    expect(summary.match(/\d+(?:\.\d+)?/g)?.map(Number)).toEqual([1, LANTERN_LIFETIME_MS / 1000]);

    key("keydown", "R");
    tick(16);
    expect(light).toEqual(spawn);
    tick(1_000);
    expect(light!.radius).toBeLessThan(spawn.radius);
    tick(90_000);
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
