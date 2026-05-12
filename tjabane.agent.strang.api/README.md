# Math Graph API

FastAPI backend for the math graph learning app.

## Run locally

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Open `http://localhost:8000/docs` for the generated API docs.

## OpenAI configuration

The `/api/plot` endpoint uses the OpenAI Python SDK. Set these environment
variables before starting the API:

```bash
set OPENAI_API_KEY=your_api_key
set OPENAI_MODEL=gpt-5.4-mini
```

`OPENAI_MODEL` is optional and defaults to `gpt-5.4-mini`.
