# Math Graph Learning App

A math-learning graph app split into a Next.js frontend and a FastAPI backend.

## Projects

- `tjabane.agent.strang.web`: Next.js web application
- `tjabane.agent.strang.api`: Python FastAPI application

## Run the API

```bash
cd tjabane.agent.strang.api
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
set OPENAI_API_KEY=your_api_key
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## Run the web app

```bash
cd tjabane.agent.strang.web
npm install
npm run dev
```

Open `http://localhost:3000`.

## API examples

```bash
curl http://localhost:8000/api/scene

curl -X POST http://localhost:8000/api/plot \
  -H "Content-Type: application/json" \
  -d "{\"instruction\":\"Graph y = sin(x) and explain amplitude and period.\"}"
```

The backend accepts only JSON plot instructions with an `instruction` string. It
parses a small command shape such as:

```text
plot torus color #f05d23 at 0 0 0 scale 1.4
```
