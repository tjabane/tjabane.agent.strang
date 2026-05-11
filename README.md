# Minimal 3D Instruction Plotter

A small vanilla Node web app with a minimal backend and a Three.js frontend.

## Run

```bash
node server.js
```

Open `http://localhost:3000`.

## API

Get the current scene:

```bash
curl http://localhost:3000/api/scene
```

Send a plotting instruction:

```bash
curl -X POST http://localhost:3000/api/plot \
  -H "Content-Type: application/json" \
  -d "{\"instruction\":\"plot sphere color #2fb344 at 0 0 0 scale 1.2\"}"
```

The backend accepts only JSON plot instructions with an `instruction` string. It
parses a small command shape such as:

```text
plot torus color #f05d23 at 0 0 0 scale 1.4
```
