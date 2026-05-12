from typing import Annotated

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import re


app = FastAPI(title="Tjabane Agent Strang API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PlotRequest(BaseModel):
    instruction: Annotated[str, Field(min_length=1)]


class SceneObject(BaseModel):
    type: str
    color: str
    position: list[float]
    rotation: list[float]
    scale: list[float]


class Scene(BaseModel):
    instruction: str
    objects: list[SceneObject]


current_scene = Scene(instruction="", objects=[])

SHAPES = {"cube", "sphere", "cylinder", "cone", "torus", "plane"}
COLOR_PATTERN = re.compile(r"#[0-9a-f]{6}\b", re.IGNORECASE)
AT_PATTERN = re.compile(
    r"\bat\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)",
    re.IGNORECASE,
)
SCALE_PATTERN = re.compile(r"\bscale\s+(-?\d+(?:\.\d+)?)", re.IGNORECASE)


def parse_instruction_text(text: str) -> SceneObject:
    words = set(text.lower().split())
    shape = next((candidate for candidate in SHAPES if candidate in words), "cube")
    color_match = COLOR_PATTERN.search(text)
    at_match = AT_PATTERN.search(text)
    scale_match = SCALE_PATTERN.search(text)
    scale = float(scale_match.group(1)) if scale_match else 1.0

    return SceneObject(
        type=shape,
        color=color_match.group(0) if color_match else "#4f8cff",
        position=[
            float(at_match.group(1)),
            float(at_match.group(2)),
            float(at_match.group(3)),
        ]
        if at_match
        else [0, 0, 0],
        rotation=[0.2, 0.35, 0],
        scale=[scale, scale, scale],
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/scene", response_model=Scene)
def get_scene() -> Scene:
    return current_scene


@app.post("/api/plot", response_model=Scene)
def plot(request: PlotRequest) -> Scene:
    global current_scene

    instruction = request.instruction.strip()
    if not instruction:
        raise HTTPException(status_code=400, detail="Expected an instruction string.")

    current_scene = Scene(
        instruction=instruction,
        objects=[parse_instruction_text(instruction)],
    )
    return current_scene
