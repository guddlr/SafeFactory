"""수집기 공통: .env 로드, 프로젝트 경로, 요청 함수."""
import json
import os
from pathlib import Path

import httpx
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / "raw"
load_dotenv(ROOT / ".env")

DATA_KEY = os.getenv("DATA_GO_KR_SERVICE_KEY", "")
LAW_OC = os.getenv("LAW_OC", "")

client = httpx.Client(timeout=30, follow_redirects=True)


def get(url: str, params: dict) -> httpx.Response:
    r = client.get(url, params=params)
    r.raise_for_status()
    return r


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
