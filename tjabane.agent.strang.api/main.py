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


class GraphObjectPlan(BaseModel):
    type: Literal["function", "parametric", "points"]
    color: str
    equation: str
    curve: CurvePlan | None = None
    point_list: list[list[float]] | None = None
    animation: Literal["draw", "pulse", "trace", "none"]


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


def normalize_equation(expression: str) -> str:
    cleaned = expression.strip()
    if "=" in cleaned:
        left, right = cleaned.split("=", 1)
        if left.strip().lower() in {"y", "f(x)"}:
            return right.strip()
    return cleaned


def safe_eval(expression: str, variables: dict[str, float]) -> float:
    try:
        tree = ast.parse(normalize_equation(expression).replace("^", "**"), mode="eval")
    except SyntaxError as error:
        raise ValueError("Expression syntax is invalid.") from error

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


def sample_function(equation: str, steps: int = 320) -> list[list[float]]:
    points: list[list[float]] = []
    x_min, x_max = -10.0, 10.0

    for index in range(steps + 1):
        x = x_min + (index / steps) * (x_max - x_min)
        try:
            y = safe_eval(equation, {"x": x})
            if -50 <= y <= 50:
                points.append([x, y])
        except ValueError:
            continue
    return points


def sample_curve(curve: CurvePlan, steps: int = 320) -> list[list[float]]:
    points: list[list[float]] = []
    t_min, t_max = -math.pi * 2, math.pi * 2
    for index in range(steps + 1):
        t = t_min + (index / steps) * (t_max - t_min)
        try:
            points.append(
                [
                    safe_eval(curve.x, {"t": t}),
                    safe_eval(curve.y, {"t": t}),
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
                        "You turn a student's math request into a concise 2D graph lesson. "
                        "Return only supported structured objects. For normal graphs, use type "
                        "function and equation as y=f(x). For parametric graphs, use type "
                        "parametric and set curve x/y as functions of t. For discrete examples, "
                        "use type points with point_list. Use only these "
                        "operators and functions in equations: +, -, *, /, **, sin, cos, tan, sqrt, "
                        "abs, exp, log, pi, e. Keep expressions bounded and classroom friendly. "
                        "Prefer one or two graph objects. Choose friendly colors and a useful "
                        "animation from draw, pulse, trace, or none."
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
        if item.type == "function":
            objects.append(
                SceneObject(
                    type="function",
                    color=color,
                    position=[0, 0, 0],
                    rotation=[0, 0, 0],
                    scale=[1, 1, 1],
                    animation=item.animation,
                    points=sample_function(item.equation),
                    label=f"y = {normalize_equation(item.equation)}",
                )
            )
        elif item.type == "parametric" and item.curve is not None:
            objects.append(
                SceneObject(
                    type="parametric",
                    color=color,
                    position=[0, 0, 0],
                    rotation=[0, 0, 0],
                    scale=[1, 1, 1],
                    animation=item.animation,
                    points=sample_curve(item.curve),
                    label=item.equation,
                )
            )
        else:
            objects.append(
                SceneObject(
                    type="points",
                    color=color,
                    position=[0, 0, 0],
                    rotation=[0, 0, 0],
                    scale=[1, 1, 1],
                    animation=item.animation,
                    points=item.point_list or [],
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
