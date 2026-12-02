export const ROOM = { width: 640, height: 360 } as const;
export const PLAYER_RADIUS = 6;
export const LANTERN_LIFETIME_MS = 75_000;
const SPEED = 160;

type Run = Readonly<{ x: number; y: number; depth: number; elapsedMs: number }>;
type Input = Readonly<{ x: number; y: number; restart: boolean }>;

export function freshRun(): Run {
  return { x: ROOM.width / 2, y: ROOM.height / 2, depth: 1, elapsedMs: 0 };
}

export function lightFraction(run: Run): number {
  return (LANTERN_LIFETIME_MS - run.elapsedMs) / LANTERN_LIFETIME_MS;
}

function clampToRoom(coordinate: number, extent: number): number {
  return Math.min(extent - PLAYER_RADIUS, Math.max(PLAYER_RADIUS, coordinate));
}

export function step(run: Run, input: Input, dtMs: number, movementMs = dtMs): Run {
  if (lightFraction(run) === 0) return input.restart ? freshRun() : run;

  const liveMs = Math.min(dtMs, LANTERN_LIFETIME_MS - run.elapsedMs);
  const distance = (SPEED * Math.min(movementMs, liveMs)) / 1000 / Math.max(1, Math.hypot(input.x, input.y));
  return {
    x: clampToRoom(run.x + input.x * distance, ROOM.width),
    y: clampToRoom(run.y + input.y * distance, ROOM.height),
    depth: run.depth,
    elapsedMs: run.elapsedMs + liveMs,
  };
}
