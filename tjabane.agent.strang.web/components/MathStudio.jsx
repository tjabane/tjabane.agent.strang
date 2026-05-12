"use client";

import { Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
const DEFAULT_INSTRUCTION = "Graph y = sin(x) and explain amplitude and period.";

const DEFAULT_SCENE = {
  instruction: "",
  title: "2D Math Studio",
  summary: "",
  lesson: "",
  objects: []
};

function drawGrid(ctx, width, height, transform) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#f8fbff";
  ctx.fillRect(0, 0, width, height);

  ctx.lineWidth = 1;
  ctx.strokeStyle = "#d9e5f2";
  ctx.beginPath();

  for (let x = -20; x <= 20; x += 1) {
    const start = transform(x, -20);
    const end = transform(x, 20);
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
  }

  for (let y = -20; y <= 20; y += 1) {
    const start = transform(-20, y);
    const end = transform(20, y);
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
  }
  ctx.stroke();

  const xAxisStart = transform(-20, 0);
  const xAxisEnd = transform(20, 0);
  const yAxisStart = transform(0, -20);
  const yAxisEnd = transform(0, 20);

  ctx.lineWidth = 2;
  ctx.strokeStyle = "#1f2937";
  ctx.beginPath();
  ctx.moveTo(xAxisStart.x, xAxisStart.y);
  ctx.lineTo(xAxisEnd.x, xAxisEnd.y);
  ctx.moveTo(yAxisStart.x, yAxisStart.y);
  ctx.lineTo(yAxisEnd.x, yAxisEnd.y);
  ctx.stroke();

  ctx.fillStyle = "#5b667a";
  ctx.font = "12px Inter, system-ui, sans-serif";
  ctx.fillText("x", width - 22, xAxisEnd.y - 8);
  ctx.fillText("y", yAxisEnd.x + 8, 18);
}

function drawPolyline(ctx, points, transform, color, progress) {
  if (!points?.length) return;

  const count = Math.max(2, Math.floor(points.length * progress));
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.beginPath();

  for (let index = 0; index < count; index += 1) {
    const [x, y] = points[index];
    const point = transform(x, y);
    if (index === 0) {
      ctx.moveTo(point.x, point.y);
    } else {
      ctx.lineTo(point.x, point.y);
    }
  }
  ctx.stroke();
}

function drawPoints(ctx, points, transform, color, pulse) {
  if (!points?.length) return;

  ctx.fillStyle = color;
  for (const [x, y] of points) {
    const point = transform(x, y);
    ctx.beginPath();
    ctx.arc(point.x, point.y, 5 + pulse * 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawScene(ctx, canvas, sceneState, startedAt) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  if (canvas.width !== width * pixelRatio || canvas.height !== height * pixelRatio) {
    canvas.width = width * pixelRatio;
    canvas.height = height * pixelRatio;
  }

  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

  const scale = Math.min(width, height) / 24;
  const transform = (x, y) => ({
    x: width / 2 + x * scale,
    y: height / 2 - y * scale
  });

  drawGrid(ctx, width, height, transform);

  const elapsed = (performance.now() - startedAt) / 1000;
  for (const item of sceneState.objects ?? []) {
    const pulse = item.animation === "pulse" ? (Math.sin(elapsed * 4) + 1) / 2 : 0;
    const traceProgress = item.animation === "trace" || item.animation === "draw"
      ? Math.min(1, elapsed / 1.6)
      : 1;

    if (item.type === "points") {
      drawPoints(ctx, item.points, transform, item.color, pulse);
    } else {
      drawPolyline(ctx, item.points, transform, item.color, traceProgress);
    }

    if (item.label) {
      ctx.fillStyle = item.color;
      ctx.font = "700 14px Inter, system-ui, sans-serif";
      ctx.fillText(item.label, 18, 28 + sceneState.objects.indexOf(item) * 22);
    }
  }
}

export default function MathStudio() {
  const canvasRef = useRef(null);
  const animationStartRef = useRef(0);
  const sceneRef = useRef(DEFAULT_SCENE);
  const [instruction, setInstruction] = useState(DEFAULT_INSTRUCTION);
  const [sceneState, setSceneState] = useState(DEFAULT_SCENE);
  const [apiState, setApiState] = useState("Ready");

  useEffect(() => {
    sceneRef.current = sceneState;
    animationStartRef.current = performance.now();
  }, [sceneState]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return undefined;

    let frameId = 0;
    const animate = () => {
      drawScene(ctx, canvas, sceneRef.current, animationStartRef.current);
      frameId = requestAnimationFrame(animate);
    };
    animate();

    return () => cancelAnimationFrame(frameId);
  }, []);

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/scene`)
      .then((response) => response.json())
      .then((payload) => setSceneState(payload))
      .catch(() => setApiState("API offline"));
  }, []);

  async function submitInstruction(nextInstruction = instruction) {
    setApiState("Plotting");
    try {
      const response = await fetch(`${API_BASE_URL}/api/plot`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ instruction: nextInstruction })
      });
      const payload = await response.json();
      if (!response.ok) {
        setApiState(payload.detail || payload.error || "Could not plot");
        return;
      }
      setSceneState(payload);
      setApiState("Plotted");
    } catch {
      setApiState("API offline");
    }
  }

  function reset() {
    setInstruction(DEFAULT_INSTRUCTION);
    submitInstruction(DEFAULT_INSTRUCTION);
  }

  return (
    <section className="studio" aria-label="2D math studio">
      <div className="canvas-stage">
        <canvas ref={canvasRef} className="scene-canvas" aria-label="2D math graph" />
      </div>

      <div className="scene-notes" aria-live="polite">
        <div>
          <h2>{sceneState.title || "2D Math Studio"}</h2>
          <p>{sceneState.summary || "Type an equation or math idea and generate a visual explanation."}</p>
        </div>
        {sceneState.lesson ? <p className="lesson-note">{sceneState.lesson}</p> : null}
      </div>

      <form
        className="command-bar"
        onSubmit={(event) => {
          event.preventDefault();
          submitInstruction();
        }}
      >
        <label htmlFor="instruction">Math prompt</label>
        <textarea
          id="instruction"
          value={instruction}
          onChange={(event) => setInstruction(event.target.value)}
          rows={2}
          spellCheck="false"
        />
        <div className="command-actions">
          <span className="api-state">{apiState}</span>
          <button type="button" onClick={reset} aria-label="Reset prompt">
            <RotateCcw size={18} />
          </button>
          <button type="submit" aria-label="Plot prompt">
            <Play size={18} />
            Plot
          </button>
        </div>
      </form>
    </section>
  );
}
