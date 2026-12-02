import { freshRun, lightFraction, PLAYER_RADIUS, ROOM, step } from "./simulation";

const MAX_MOVEMENT_MS = 250;
const HUD_HEIGHT = 36;
const DIRECTIONS = {
  left: ["arrowleft", "a"],
  right: ["arrowright", "d"],
  up: ["arrowup", "w"],
  down: ["arrowdown", "s"],
} as const;
const movementKeys = new Set<string>(Object.values(DIRECTIONS).flat());

function draw(ctx: CanvasRenderingContext2D, run: ReturnType<typeof freshRun>) {
  const light = lightFraction(run);
  ctx.fillStyle = "#111018";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = "#f9e8c1";
  ctx.textAlign = "center";

  if (light === 0) {
    ctx.font = "bold 36px system-ui";
    ctx.fillText("Darkness", ROOM.width / 2, 145);
    ctx.font = "18px system-ui";
    ctx.fillText(`Depth ${run.depth} · ${run.elapsedMs / 1000} s`, ROOM.width / 2, 183);
    ctx.fillText("R — Restart", ROOM.width / 2, 228);
    return;
  }

  ctx.font = "16px system-ui";
  ctx.fillText("Move: Arrow keys / WASD", ROOM.width / 2, ROOM.height + 24);
  ctx.save();
  ctx.beginPath();
  ctx.arc(run.x, run.y, 200 * light, 0, 2 * Math.PI);
  ctx.clip();
  ctx.fillStyle = "#554534";
  ctx.fillRect(0, 0, ROOM.width, ROOM.height);
  ctx.strokeStyle = "#957852";
  ctx.strokeRect(0.5, 0.5, ROOM.width - 1, ROOM.height - 1);
  ctx.fillStyle = "#ffd276";
  ctx.beginPath();
  ctx.arc(run.x, run.y, PLAYER_RADIUS, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
}

export function mountGame(canvas: HTMLCanvasElement): () => void {
  canvas.width = ROOM.width;
  canvas.height = ROOM.height + HUD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Lanternfall requires Canvas 2D");

  let run = freshRun();
  let previousTime = window.performance.now();
  let restart = false;
  const held = new Set<string>();
  const directionHeld = ([arrow, letter]: readonly [string, string]) =>
    Number(held.has(arrow) || held.has(letter));

  function keydown(event: KeyboardEvent) {
    const key = event.key.toLowerCase();
    if (movementKeys.has(key)) {
      if (key.startsWith("arrow")) event.preventDefault();
      if (!event.repeat) held.add(key);
    } else if (key === "r" && !event.repeat) {
      restart = true;
    }
  }

  function keyup(event: KeyboardEvent) {
    held.delete(event.key.toLowerCase());
  }

  function clearInput() {
    held.clear();
    restart = false;
  }

  const frame = (timestamp: number) => {
    frameId = window.requestAnimationFrame(frame);
    if (window.document.hidden) return;

    const now = Math.max(timestamp, previousTime);
    const elapsedMs = now - previousTime;
    previousTime = now;
    // Burn the entire gap, but never replay movement for the whole gap.
    run = step(run, {
      x: directionHeld(DIRECTIONS.right) - directionHeld(DIRECTIONS.left),
      y: directionHeld(DIRECTIONS.down) - directionHeld(DIRECTIONS.up),
      restart,
    }, elapsedMs, Math.min(elapsedMs, MAX_MOVEMENT_MS));
    restart = false;
    draw(ctx, run);
  };

  window.addEventListener("keydown", keydown);
  window.addEventListener("keyup", keyup);
  window.addEventListener("blur", clearInput);
  window.document.addEventListener("visibilitychange", clearInput);
  draw(ctx, run);
  let frameId = window.requestAnimationFrame(frame);

  return () => {
    window.cancelAnimationFrame(frameId);
    window.removeEventListener("keydown", keydown);
    window.removeEventListener("keyup", keyup);
    window.removeEventListener("blur", clearInput);
    window.document.removeEventListener("visibilitychange", clearInput);
  };
}
