import * as THREE from "three";
import { OrbitControls } from "https://unpkg.com/three@0.165.0/examples/jsm/controls/OrbitControls.js";

const canvas = document.querySelector("#scene");
const form = document.querySelector("#plot-form");
const instructionInput = document.querySelector("#instruction");
const status = document.querySelector("#status");

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0xf3f6f8);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf3f6f8, 10, 22);

const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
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

const ambient = new THREE.HemisphereLight(0xffffff, 0xd3dde7, 2.6);
scene.add(ambient);

const keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
keyLight.position.set(4, 5, 3);
scene.add(keyLight);

const room = new THREE.Group();
scene.add(room);

const floorMaterial = new THREE.MeshStandardMaterial({
  color: 0xe9eff4,
  roughness: 0.82,
  metalness: 0
});

const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), floorMaterial);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1.25;
room.add(floor);

function makeGrid(size, divisions) {
  const grid = new THREE.GridHelper(size, divisions, 0x596778, 0xa3afbc);
  grid.material.transparent = true;
  grid.material.opacity = 0.92;
  return grid;
}

const floorGrid = makeGrid(10, 20);
floorGrid.position.y = -1.245;
room.add(floorGrid);

function makeAxis(points, color) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({ color, linewidth: 3 });
  return new THREE.Line(geometry, material);
}

const axisOrigin = new THREE.Vector3(0, -1.18, 0);
const axes = new THREE.Group();
axes.add(makeAxis([axisOrigin, new THREE.Vector3(4.5, -1.18, 0)], 0xd7263d));
axes.add(makeAxis([axisOrigin, new THREE.Vector3(0, 3.2, 0)], 0x1f9d55));
axes.add(makeAxis([axisOrigin, new THREE.Vector3(0, -1.18, 4.5)], 0x2764c8));
scene.add(axes);

const animatedShape = new THREE.Group();
animatedShape.position.y = -0.2;
scene.add(animatedShape);

const solidMaterial = new THREE.MeshStandardMaterial({
  color: 0xd9e3ef,
  roughness: 0.66,
  metalness: 0.06,
  side: THREE.DoubleSide
});
let solidShape = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.1, 2.1, 12, 12, 12), solidMaterial);
animatedShape.add(solidShape);

const fragmentCount = 420;
const fragmentPositions = new Float32Array(fragmentCount * 2 * 3);
const fragmentGeometry = new THREE.BufferGeometry();
fragmentGeometry.setAttribute("position", new THREE.BufferAttribute(fragmentPositions, 3));

const fragmentMaterial = new THREE.LineBasicMaterial({
  color: 0x17202a
});
const fragmentMesh = new THREE.LineSegments(fragmentGeometry, fragmentMaterial);
animatedShape.add(fragmentMesh);

function replaceSolidShape(geometry) {
  solidShape.geometry.dispose();
  solidShape.geometry = geometry;
}

function solidGeometryFor(kind) {
  if (kind === "cube") return new THREE.BoxGeometry(2.1, 2.1, 2.1, 12, 12, 12);
  if (kind === "sphere") return new THREE.SphereGeometry(1.45, 48, 32);
  if (kind === "torus") return new THREE.TorusGeometry(1.12, 0.38, 24, 72);
  if (kind === "wave") return waveSurfaceGeometry();
  if (kind === "cylinder") return new THREE.CylinderGeometry(1.05, 1.05, 2.4, 48, 12);
  if (kind === "cone") return new THREE.ConeGeometry(1.25, 2.5, 48, 14);
  if (kind === "saddle") return saddleSurfaceGeometry();
  if (kind === "knot") return new THREE.TorusKnotGeometry(0.92, 0.22, 160, 16, 2, 7);
  return new THREE.BoxGeometry(2.1, 2.1, 2.1, 12, 12, 12);
}

function waveSurfaceGeometry() {
  const size = 3.2;
  const steps = 36;
  const geometry = new THREE.PlaneGeometry(size, size, steps, steps);
  geometry.rotateX(-Math.PI / 2);

  const positions = geometry.attributes.position;
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const z = positions.getZ(index);
    positions.setY(index, Math.sin(x * 2.1) * Math.cos(z * 2.1) * 0.42);
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function saddleSurfaceGeometry() {
  const size = 3.2;
  const steps = 36;
  const geometry = new THREE.PlaneGeometry(size, size, steps, steps);
  geometry.rotateX(-Math.PI / 2);

  const positions = geometry.attributes.position;
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const z = positions.getZ(index);
    positions.setY(index, (x * x - z * z) * 0.22);
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function addSegment(segments, start, end) {
  segments.push([start.clone(), end.clone()]);
}

function fitSegments(segments) {
  if (segments.length === fragmentCount) return segments;

  const fitted = [];
  for (let index = 0; index < fragmentCount; index += 1) {
    fitted.push(segments[index % segments.length]);
  }
  return fitted;
}

function cubeLineMesh() {
  const segments = [];
  const half = 1.05;
  const steps = 15;

  for (let face = 0; face < 3; face += 1) {
    for (const side of [-half, half]) {
      for (let index = 0; index <= steps; index += 1) {
        const t = -half + (index / steps) * half * 2;

        if (face === 0) {
          addSegment(segments, new THREE.Vector3(side, t, -half), new THREE.Vector3(side, t, half));
          addSegment(segments, new THREE.Vector3(side, -half, t), new THREE.Vector3(side, half, t));
        } else if (face === 1) {
          addSegment(segments, new THREE.Vector3(t, side, -half), new THREE.Vector3(t, side, half));
          addSegment(segments, new THREE.Vector3(-half, side, t), new THREE.Vector3(half, side, t));
        } else {
          addSegment(segments, new THREE.Vector3(t, -half, side), new THREE.Vector3(t, half, side));
          addSegment(segments, new THREE.Vector3(-half, t, side), new THREE.Vector3(half, t, side));
        }
      }
    }
  }

  return fitSegments(segments);
}

function sphereFunction() {
  const segments = [];
  const radius = 1.45;
  const latitudes = 13;
  const longitudes = 24;

  for (let lat = 1; lat < latitudes; lat += 1) {
    const phi = (lat / latitudes) * Math.PI;
    for (let lon = 0; lon < longitudes; lon += 1) {
      const a = (lon / longitudes) * Math.PI * 2;
      const b = ((lon + 1) / longitudes) * Math.PI * 2;
      addSegment(
        segments,
        new THREE.Vector3(radius * Math.sin(phi) * Math.cos(a), radius * Math.cos(phi), radius * Math.sin(phi) * Math.sin(a)),
        new THREE.Vector3(radius * Math.sin(phi) * Math.cos(b), radius * Math.cos(phi), radius * Math.sin(phi) * Math.sin(b))
      );
    }
  }

  for (let lon = 0; lon < longitudes; lon += 1) {
    const theta = (lon / longitudes) * Math.PI * 2;
    for (let lat = 0; lat < latitudes; lat += 1) {
      const a = (lat / latitudes) * Math.PI;
      const b = ((lat + 1) / latitudes) * Math.PI;
      addSegment(
        segments,
        new THREE.Vector3(radius * Math.sin(a) * Math.cos(theta), radius * Math.cos(a), radius * Math.sin(a) * Math.sin(theta)),
        new THREE.Vector3(radius * Math.sin(b) * Math.cos(theta), radius * Math.cos(b), radius * Math.sin(b) * Math.sin(theta))
      );
    }
  }

  return fitSegments(segments);
}

function torusFunction() {
  const segments = [];
  const major = 1.12;
  const minor = 0.38;
  const uSteps = 26;
  const vSteps = 14;

  const point = (u, v) => new THREE.Vector3(
    (major + minor * Math.cos(v)) * Math.cos(u),
    minor * Math.sin(v),
    (major + minor * Math.cos(v)) * Math.sin(u)
  );

  for (let uIndex = 0; uIndex < uSteps; uIndex += 1) {
    for (let vIndex = 0; vIndex < vSteps; vIndex += 1) {
      const u = (uIndex / uSteps) * Math.PI * 2;
      const v = (vIndex / vSteps) * Math.PI * 2;
      addSegment(segments, point(u, v), point(((uIndex + 1) / uSteps) * Math.PI * 2, v));
      addSegment(segments, point(u, v), point(u, ((vIndex + 1) / vSteps) * Math.PI * 2));
    }
  }

  return fitSegments(segments);
}

function waveFunction() {
  const segments = [];
  const size = 3.2;
  const steps = 21;

  const point = (x, z) => {
    const y = Math.sin(x * 2.1) * Math.cos(z * 2.1) * 0.42;
    return new THREE.Vector3(x, y, z);
  };

  for (let xIndex = 0; xIndex < steps; xIndex += 1) {
    for (let zIndex = 0; zIndex < steps; zIndex += 1) {
      const x = -size / 2 + (xIndex / (steps - 1)) * size;
      const z = -size / 2 + (zIndex / (steps - 1)) * size;
      if (xIndex + 1 < steps) {
        const nextX = -size / 2 + ((xIndex + 1) / (steps - 1)) * size;
        addSegment(segments, point(x, z), point(nextX, z));
      }
      if (zIndex + 1 < steps) {
        const nextZ = -size / 2 + ((zIndex + 1) / (steps - 1)) * size;
        addSegment(segments, point(x, z), point(x, nextZ));
      }
    }
  }

  return fitSegments(segments);
}

function cylinderFunction() {
  const segments = [];
  const radius = 1.05;
  const height = 2.4;
  const radialSteps = 28;
  const heightSteps = 12;

  for (let yIndex = 0; yIndex <= heightSteps; yIndex += 1) {
    const y = -height / 2 + (yIndex / heightSteps) * height;
    for (let step = 0; step < radialSteps; step += 1) {
      const a = (step / radialSteps) * Math.PI * 2;
      const b = ((step + 1) / radialSteps) * Math.PI * 2;
      addSegment(
        segments,
        new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius),
        new THREE.Vector3(Math.cos(b) * radius, y, Math.sin(b) * radius)
      );
    }
  }

  for (let step = 0; step < radialSteps; step += 1) {
    const angle = (step / radialSteps) * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    addSegment(segments, new THREE.Vector3(x, -height / 2, z), new THREE.Vector3(x, height / 2, z));
  }

  return fitSegments(segments);
}

function coneFunction() {
  const segments = [];
  const radius = 1.25;
  const height = 2.5;
  const radialSteps = 32;
  const rings = 14;
  const apex = new THREE.Vector3(0, height / 2, 0);

  for (let ring = 0; ring <= rings; ring += 1) {
    const t = ring / rings;
    const y = -height / 2 + t * height;
    const ringRadius = radius * (1 - t);

    for (let step = 0; step < radialSteps; step += 1) {
      const a = (step / radialSteps) * Math.PI * 2;
      const b = ((step + 1) / radialSteps) * Math.PI * 2;
      addSegment(
        segments,
        new THREE.Vector3(Math.cos(a) * ringRadius, y, Math.sin(a) * ringRadius),
        new THREE.Vector3(Math.cos(b) * ringRadius, y, Math.sin(b) * ringRadius)
      );
    }
  }

  for (let step = 0; step < radialSteps; step += 2) {
    const angle = (step / radialSteps) * Math.PI * 2;
    addSegment(
      segments,
      new THREE.Vector3(Math.cos(angle) * radius, -height / 2, Math.sin(angle) * radius),
      apex
    );
  }

  return fitSegments(segments);
}

function hyperbolicParaboloidFunction() {
  const segments = [];
  const size = 3.2;
  const steps = 23;

  const point = (x, z) => new THREE.Vector3(x, (x * x - z * z) * 0.22, z);

  for (let xIndex = 0; xIndex < steps; xIndex += 1) {
    for (let zIndex = 0; zIndex < steps; zIndex += 1) {
      const x = -size / 2 + (xIndex / (steps - 1)) * size;
      const z = -size / 2 + (zIndex / (steps - 1)) * size;

      if (xIndex + 1 < steps) {
        const nextX = -size / 2 + ((xIndex + 1) / (steps - 1)) * size;
        addSegment(segments, point(x, z), point(nextX, z));
      }
      if (zIndex + 1 < steps) {
        const nextZ = -size / 2 + ((zIndex + 1) / (steps - 1)) * size;
        addSegment(segments, point(x, z), point(x, nextZ));
      }
    }
  }

  return fitSegments(segments);
}

function segmentsFromEdgesGeometry(geometry) {
  const edges = new THREE.EdgesGeometry(geometry);
  const positions = edges.attributes.position;
  const segments = [];

  for (let index = 0; index < positions.count; index += 2) {
    addSegment(
      segments,
      new THREE.Vector3(positions.getX(index), positions.getY(index), positions.getZ(index)),
      new THREE.Vector3(positions.getX(index + 1), positions.getY(index + 1), positions.getZ(index + 1))
    );
  }

  edges.dispose();
  geometry.dispose();
  return fitSegments(segments);
}

function knotFunction() {
  return segmentsFromEdgesGeometry(new THREE.TorusKnotGeometry(0.92, 0.22, 80, 10, 2, 7));
}

function scatterSegments(seed) {
  const segments = [];
  const random = mulberry32(seed);
  for (let index = 0; index < fragmentCount; index += 1) {
    const center = new THREE.Vector3(
      (random() - 0.5) * 4.8,
      (random() - 0.5) * 3.2,
      (random() - 0.5) * 4.8
    );
    const direction = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    const length = 0.08 + random() * 0.16;
    addSegment(
      segments,
      center.clone().addScaledVector(direction, -length),
      center.clone().addScaledVector(direction, length)
    );
  }
  return segments;
}

function mulberry32(seed) {
  return () => {
    let value = seed += 0x6d2b79f5;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function writeSegments(segments) {
  for (let index = 0; index < fragmentCount; index += 1) {
    const [start, end] = segments[index];
    const offset = index * 6;
    fragmentPositions[offset] = start.x;
    fragmentPositions[offset + 1] = start.y;
    fragmentPositions[offset + 2] = start.z;
    fragmentPositions[offset + 3] = end.x;
    fragmentPositions[offset + 4] = end.y;
    fragmentPositions[offset + 5] = end.z;
  }
  fragmentGeometry.attributes.position.needsUpdate = true;
}

function interpolateSegments(from, to, progress) {
  const eased = progress < 0.5
    ? 4 * progress * progress * progress
    : 1 - Math.pow(-2 * progress + 2, 3) / 2;

  for (let index = 0; index < fragmentCount; index += 1) {
    const [fromStart, fromEnd] = from[index];
    const [toStart, toEnd] = to[index];
    const offset = index * 6;
    fragmentPositions[offset] = THREE.MathUtils.lerp(fromStart.x, toStart.x, eased);
    fragmentPositions[offset + 1] = THREE.MathUtils.lerp(fromStart.y, toStart.y, eased);
    fragmentPositions[offset + 2] = THREE.MathUtils.lerp(fromStart.z, toStart.z, eased);
    fragmentPositions[offset + 3] = THREE.MathUtils.lerp(fromEnd.x, toEnd.x, eased);
    fragmentPositions[offset + 4] = THREE.MathUtils.lerp(fromEnd.y, toEnd.y, eased);
    fragmentPositions[offset + 5] = THREE.MathUtils.lerp(fromEnd.z, toEnd.z, eased);
  }
  fragmentGeometry.attributes.position.needsUpdate = true;
}

const functionMeshes = [
  { kind: "sphere", segments: sphereFunction() },
  { kind: "torus", segments: torusFunction() },
  { kind: "wave", segments: waveFunction() },
  { kind: "cylinder", segments: cylinderFunction() },
  { kind: "cone", segments: coneFunction() },
  { kind: "saddle", segments: hyperbolicParaboloidFunction() },
  { kind: "knot", segments: knotFunction() }
];
let currentSegments = cubeLineMesh();
let nextSegments = scatterSegments(12);
let currentKind = "cube";
let nextKind = "scatter";
let functionIndex = 0;
let morphStartedAt = performance.now() + 3200;
let morphDuration = 2600;
let holdUntil = performance.now() + 3200;
writeSegments(currentSegments);

function updateAnimatedShape(time) {
  animatedShape.position.y = 0.1 + Math.sin(time * 0.0014) * 0.18;
  animatedShape.rotation.y += 0.006;
  animatedShape.rotation.x = Math.sin(time * 0.0008) * 0.12;
  solidShape.visible = currentKind !== "scatter" && time < holdUntil;

  if (time < holdUntil) return;

  const progress = Math.min((time - morphStartedAt) / morphDuration, 1);
  interpolateSegments(currentSegments, nextSegments, progress);

  if (progress < 1) return;

  currentSegments = nextSegments;
  currentKind = nextKind;
  holdUntil = time + (nextKind === "function" ? 3600 : 900);
  morphStartedAt = holdUntil;

  if (nextKind === "scatter") {
    const nextFunction = functionMeshes[functionIndex % functionMeshes.length];
    nextSegments = nextFunction.segments;
    replaceSolidShape(solidGeometryFor(nextFunction.kind));
    functionIndex += 1;
    nextKind = "function";
    morphDuration = 2600;
  } else {
    nextSegments = scatterSegments(Math.floor(time));
    nextKind = "scatter";
    morphDuration = 1800;
  }
}

const plotted = new THREE.Group();
scene.add(plotted);

const geometryFactories = {
  cube: () => new THREE.BoxGeometry(1, 1, 1),
  sphere: () => new THREE.SphereGeometry(0.65, 48, 32),
  cylinder: () => new THREE.CylinderGeometry(0.55, 0.55, 1.2, 48),
  cone: () => new THREE.ConeGeometry(0.65, 1.3, 48),
  torus: () => new THREE.TorusGeometry(0.55, 0.18, 24, 72),
  plane: () => new THREE.PlaneGeometry(1.5, 1.5)
};

function resize() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(height, 1);
  camera.updateProjectionMatrix();
}

function setStatus(payload) {
  if (status) {
    status.textContent = JSON.stringify(payload, null, 2);
  }
}

function clearPlottedObjects() {
  for (const child of plotted.children) {
    child.geometry.dispose();
    child.material.dispose();
  }
  plotted.clear();
}

function renderScene(scenePayload) {
  clearPlottedObjects();

  for (const item of scenePayload.objects) {
    const geometry = (geometryFactories[item.type] || geometryFactories.cube)();
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(item.color),
      roughness: 0.42,
      metalness: 0.18
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.fromArray(item.position);
    mesh.rotation.fromArray(item.rotation);
    mesh.scale.fromArray(item.scale);
    plotted.add(mesh);
  }

  setStatus(scenePayload);
}

async function fetchScene() {
  const response = await fetch("/api/scene");
  renderScene(await response.json());
}

async function submitInstruction(instruction) {
  const response = await fetch("/api/plot", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ instruction })
  });
  const payload = await response.json();

  if (!response.ok) {
    setStatus(payload);
    return;
  }

  renderScene(payload);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  submitInstruction(instructionInput.value);
});

instructionInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    submitInstruction(instructionInput.value);
  }
});

function animate() {
  const time = performance.now();
  resize();
  controls.update();
  updateAnimatedShape(time);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

fetchScene();
animate();
