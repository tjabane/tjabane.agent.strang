from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from openai import OpenAI, OpenAIError
from pydantic import BaseModel, Field

import ast
import math
import os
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
    animation: str = "spin"
    vertices: list[list[float]] | None = None
    indices: list[list[int]] | None = None
    points: list[list[float]] | None = None
    label: str | None = None


class Scene(BaseModel):
    instruction: str
    title: str = "Shape Lab"
    summary: str = ""
    lesson: str = ""
    objects: list[SceneObject]


current_scene = Scene(instruction="", objects=[])
openai_client = OpenAI(api_key=os.getenv("OPENAI_API_KEY")) if os.getenv("OPENAI_API_KEY") else None
openai_model = os.getenv("OPENAI_MODEL", "gpt-5.4-mini")

SHAPES = {"cube", "sphere", "cylinder", "cone", "torus", "plane"}
COLOR_PATTERN = re.compile(r"#[0-9a-f]{6}\b", re.IGNORECASE)
AT_PATTERN = re.compile(
    r"\bat\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)",
    re.IGNORECASE,
)
SCALE_PATTERN = re.compile(r"\bscale\s+(-?\d+(?:\.\d+)?)", re.IGNORECASE)

SAFE_NAMES = {
    "abs": abs,
    "cos": math.cos,
    "e": math.e,
    "exp": math.exp,
    "log": math.log,
    "pi": math.pi,
    "pow": pow,
    "sin": math.sin,
    "sqrt": math.sqrt,
    "tan": math.tan,
}


class CurvePlan(BaseModel):
    x: str
    y: str
    z: str


class GraphObjectPlan(BaseModel):
    type: Literal["surface", "curve", "mesh"]
    color: str
    equation: str
    curve: CurvePlan | None
    mesh_shape: Literal["cube", "sphere", "cylinder", "cone", "torus", "plane"] | None
    position: list[float]
    rotation: list[float]
    scale: list[float]
    animation: Literal["spin", "pulse", "wave", "orbit", "none"]


class GraphScenePlan(BaseModel):
    title: str
    summary: str
    lesson: str
    objects: list[GraphObjectPlan]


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
        animation="spin",
        label=text,
    )


def validate_color(color: str) -> str:
    return color if COLOR_PATTERN.fullmatch(color) else "#4f8cff"


def normalize_vector(values: list[float], fallback: list[float]) -> list[float]:
    if len(values) != len(fallback):
        return fallback
    return [float(value) for value in values]


def safe_eval(expression: str, variables: dict[str, float]) -> float:
    tree = ast.parse(expression.replace("^", "**"), mode="eval")

    for node in ast.walk(tree):
        if isinstance(
            node,
            (
                ast.Expression,
                ast.BinOp,
                ast.UnaryOp,
                ast.Load,
                ast.Constant,
                ast.Add,
                ast.Sub,
                ast.Mult,
                ast.Div,
                ast.Pow,
                ast.Mod,
                ast.USub,
                ast.UAdd,
            ),
            ):
            continue
        if isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id not in SAFE_NAMES:
                raise ValueError("Unsupported function call.")
            continue
        if isinstance(node, ast.Name):
            if node.id not in SAFE_NAMES and node.id not in variables:
                raise ValueError("Unsupported variable name.")
            continue
        raise ValueError("Unsupported expression syntax.")

    names = {**SAFE_NAMES, **variables}
    try:
        value = eval(compile(tree, "<math-expression>", "eval"), {"__builtins__": {}}, names)
    except (ArithmeticError, TypeError, ValueError) as error:
        raise ValueError("Expression could not be evaluated.") from error
    if not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError("Expression produced a non-finite value.")
    return float(value)


def sample_surface(equation: str, steps: int = 30) -> tuple[list[list[float]], list[list[int]]]:
    vertices: list[list[float]] = []
    indices: list[list[int]] = []
    x_min, x_max = -3.0, 3.0
    z_min, z_max = -3.0, 3.0

    for z_index in range(steps + 1):
        z = z_min + (z_index / steps) * (z_max - z_min)
        for x_index in range(steps + 1):
            x = x_min + (x_index / steps) * (x_max - x_min)
            try:
                y = max(min(safe_eval(equation, {"x": x, "z": z}), 8.0), -8.0)
            except ValueError:
                y = 0.0
            vertices.append([x, y, z])

    row = steps + 1
    for z_index in range(steps):
        for x_index in range(steps):
            a = z_index * row + x_index
            b = a + 1
            c = a + row
            d = c + 1
            indices.append([a, c, b])
            indices.append([b, c, d])

    return vertices, indices


def sample_curve(curve: CurvePlan, steps: int = 140) -> list[list[float]]:
    points: list[list[float]] = []
    t_min, t_max = -math.pi * 2, math.pi * 2
    for index in range(steps + 1):
        t = t_min + (index / steps) * (t_max - t_min)
        try:
            points.append(
                [
                    safe_eval(curve.x, {"t": t}),
                    safe_eval(curve.y, {"t": t}),
                    safe_eval(curve.z, {"t": t}),
                ]
            )
        except ValueError:
            continue
    return points


def generate_scene_plan(instruction: str) -> GraphScenePlan:
    if openai_client is None:
        raise HTTPException(status_code=503, detail="OPENAI_API_KEY is not configured.")

    try:
        response = openai_client.responses.parse(
            model=openai_model,
            input=[
                {
                    "role": "system",
                    "content": (
                        "You turn a student's math request into a concise 3D learning scene. "
                        "Return only supported structured objects. For surfaces, use equation as "
                        "y=f(x,z). For curves, set curve x/y/z as functions of t. Use only these "
                        "operators and functions in equations: +, -, *, /, **, sin, cos, tan, sqrt, "
                        "abs, exp, log, pi, e. Keep expressions bounded and classroom friendly. "
                        "For non-graph shape requests, use mesh objects. Prefer one or two objects."
                    ),
                },
                {"role": "user", "content": instruction},
            ],
            text_format=GraphScenePlan,
        )
    except OpenAIError as error:
        raise HTTPException(status_code=502, detail=f"OpenAI request failed: {error}") from error

    if response.output_parsed is None:
        raise HTTPException(status_code=502, detail="OpenAI did not return a graph plan.")
    return response.output_parsed


def render_plan(instruction: str, plan: GraphScenePlan) -> Scene:
    objects: list[SceneObject] = []

    for item in plan.objects[:4]:
        color = validate_color(item.color)
        position = normalize_vector(item.position, [0, 0, 0])
        rotation = normalize_vector(item.rotation, [0, 0, 0])
        scale = normalize_vector(item.scale, [1, 1, 1])

        if item.type == "surface":
            vertices, indices = sample_surface(item.equation)
            objects.append(
                SceneObject(
                    type="surface",
                    color=color,
                    position=position,
                    rotation=rotation,
                    scale=scale,
                    animation=item.animation,
                    vertices=vertices,
                    indices=indices,
                    label=f"y = {item.equation}",
                )
            )
        elif item.type == "curve" and item.curve is not None:
            objects.append(
                SceneObject(
                    type="curve",
                    color=color,
                    position=position,
                    rotation=rotation,
                    scale=scale,
                    animation=item.animation,
                    points=sample_curve(item.curve),
                    label=item.equation,
                )
            )
        else:
            objects.append(
                SceneObject(
                    type=item.mesh_shape or "cube",
                    color=color,
                    position=position,
                    rotation=rotation,
                    scale=scale,
                    animation=item.animation,
                    label=item.equation,
                )
            )

    return Scene(
        instruction=instruction,
        title=plan.title,
        summary=plan.summary,
        lesson=plan.lesson,
        objects=objects,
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

    current_scene = render_plan(instruction, generate_scene_plan(instruction))
    return current_scene


@app.post("/api/plot/basic", response_model=Scene)
def plot_basic(request: PlotRequest) -> Scene:
    instruction = request.instruction.strip()
    if not instruction:
        raise HTTPException(status_code=400, detail="Expected an instruction string.")

    return Scene(instruction=instruction, objects=[parse_instruction_text(instruction)])
