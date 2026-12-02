import { useEffect, useRef } from "react";
import { mountGame } from "./game/browser";
import { ROOM } from "./game/simulation";

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => mountGame(canvas.current!), []);

  return (
    <main style={{ maxWidth: ROOM.width, margin: "2rem auto" }}>
      <canvas
        ref={canvas}
        aria-label="Lanternfall. Move with arrow keys or WASD. After darkness, press R to restart."
        style={{ display: "block", width: "100%", height: "auto" }}
      />
    </main>
  );
}
