"use client";

import { Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
const DEFAULT_INSTRUCTION = "plot torus color #f05d23 at 0 0 0 scale 1.4";

const geometryFactories = {
  cube: () => new THREE.BoxGeometry(1, 1, 1),
  sphere: () => new THREE.SphereGeometry(0.65, 48, 32),
  cylinder: () => new THREE.CylinderGeometry(0.55, 0.55, 1.2, 48),
  cone: () => new THREE.ConeGeometry(0.65, 1.3, 48),
  torus: () => new THREE.TorusGeometry(0.55, 0.18, 24, 72),
  plane: () => new THREE.PlaneGeometry(1.5, 1.5)
};

function createGrid(size, divisions) {
  const grid = new THREE.GridHelper(size, divisions, 0x3f4d65, 0xb7c8d8);
  grid.material.transparent = true;
  grid.material.opacity = 0.72;
  return grid;
}

function createAxis(points, color) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color }));
}

function disposeGroup(group) {
  for (const child of group.children) {
    child.geometry?.dispose();
    child.material?.dispose();
  }
  group.clear();
}

function paintScene(group, scenePayload) {
  disposeGroup(group);

  for (const item of scenePayload.objects ?? []) {
    const geometry = (geometryFactories[item.type] || geometryFactories.cube)();
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(item.color),
      roughness: 0.38,
      metalness: 0.12
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.fromArray(item.position);
    mesh.rotation.fromArray(item.rotation);
    mesh.scale.fromArray(item.scale);
    group.add(mesh);
  }
}

export default function MathStudio() {
  const canvasRef = useRef(null);
  const plottedRef = useRef(null);
  const [instruction, setInstruction] = useState(DEFAULT_INSTRUCTION);
  const [sceneState, setSceneState] = useState({ instruction: "", objects: [] });
  const [apiState, setApiState] = useState("Ready");

  useEffect(() => {
    if (!canvasRef.current) return undefined;

    const canvas = canvasRef.current;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0xf8fbff, 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xf8fbff, 12, 26);

    const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 100);
    camera.position.set(4.8, 3.2, 6.8);
    camera.lookAt(0, 0, -0.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, -0.6, -0.6);
    controls.minDistance = 2.5;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.update();

    scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd8e4, 2.8));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(4, 5, 3);
    scene.add(keyLight);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.MeshStandardMaterial({ color: 0xeaf2fb, roughness: 0.82 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.25;
    scene.add(floor);

    const grid = createGrid(10, 20);
    grid.position.y = -1.245;
    scene.add(grid);

    const origin = new THREE.Vector3(0, -1.18, 0);
    const axes = new THREE.Group();
    axes.add(createAxis([origin, new THREE.Vector3(4.5, -1.18, 0)], 0xe03131));
    axes.add(createAxis([origin, new THREE.Vector3(0, 3.2, 0)], 0x2f9e44));
    axes.add(createAxis([origin, new THREE.Vector3(0, -1.18, 4.5)], 0x1c7ed6));
    scene.add(axes);

    const plotted = new THREE.Group();
    plottedRef.current = plotted;
    scene.add(plotted);

    const resize = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
    };

    let frameId = 0;
    const animate = () => {
      resize();
      controls.update();
      plotted.rotation.y += 0.006;
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      controls.dispose();
      disposeGroup(plotted);
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    if (plottedRef.current) {
      paintScene(plottedRef.current, sceneState);
    }
  }, [sceneState]);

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
    <section className="studio" aria-label="3D math studio">
      <div className="canvas-stage">
        <canvas ref={canvasRef} className="scene-canvas" aria-label="3D math scene" />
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
