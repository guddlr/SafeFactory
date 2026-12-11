"""SafeBuild 에이전트 서버 뼈대.

지금은 손으로 쓴 장면 명세를 돌려준다. 2주차에 출제 에이전트(agents/director.py)로 교체.
"""
import json
from pathlib import Path

from fastapi import FastAPI

ROOT = Path(__file__).resolve().parents[2]
app = FastAPI(title="SafeBuild Agent")

from .review import router as review_router
from .sessions import router as sessions_router
app.include_router(review_router)
app.include_router(sessions_router)
from .coach import router as coach_router
app.include_router(coach_router)
from .report_agent import router as report_router
app.include_router(report_router)


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/scene")
def scene(seed: int | None = None):
    spec = json.loads((ROOT / "shared/examples/week1_manual.json").read_text(encoding="utf-8"))
    if seed is not None:
        spec["seed"] = seed
    return spec


@app.get("/library")
def library():
    return json.loads((ROOT / "data/library/hazards.json").read_text(encoding="utf-8"))
