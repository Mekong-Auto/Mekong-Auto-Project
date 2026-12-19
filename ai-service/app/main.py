from __future__ import annotations

import logging
import os
import time
from contextlib import asynccontextmanager

import sklearn
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from app.api.schemas import LeadScoreRequest, LeadScoreResponse
from app.config import MODEL_PATH, MODEL_VERSION
from app.parts_assistant.api.router import router as parts_assistant_router
from app.services.lead_scoring_service import LeadScoringService

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("mekong_ai")


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        app.state.lead_scoring_service = LeadScoringService(str(MODEL_PATH))
    except RuntimeError as exc:
        raise RuntimeError(f"Failed to load model at startup: {exc}") from exc
    yield


app = FastAPI(
    title="Mekong Auto AI Service",
    description="Lead scoring API for independent AI service execution without database or .NET dependency.",
    version="1.0.0",
    lifespan=lifespan,
)

app.include_router(parts_assistant_router)


@app.middleware("http")
async def request_timing(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
    response.headers["X-Process-Time-Ms"] = str(elapsed_ms)
    logger.info("%s %s status=%s duration_ms=%s", request.method, request.url.path, response.status_code, elapsed_ms)
    return response


def _coerce_legacy_payload(payload: dict) -> LeadScoreRequest:
    if "source" in payload or "budget_min" in payload:
        return LeadScoreRequest(**payload)

    budget_range = float(payload.get("budget_range", 0.0))
    interaction_count = int(payload.get("interaction_count", 0))
    days_since_last_contact = int(payload.get("days_since_last_contact", 0))
    test_drive_completed = bool(payload.get("test_drive_completed", False))
    has_trade_in_car = bool(payload.get("has_trade_in_car", False))

    budget_min = max(0.0, budget_range * 0.6)
    budget_max = budget_range
    ai_score = 25.0 + interaction_count * 8.0 + (25.0 if test_drive_completed else 0.0) + (15.0 if has_trade_in_car else 0.0)
    ai_score = min(max(ai_score, 0.0), 100.0)
    if budget_range >= 800_000_000:
        ai_score = max(ai_score, 80.0)
    elif budget_range >= 500_000_000:
        ai_score = max(ai_score, 55.0)

    if ai_score >= 75:
        ai_classification = "High"
    elif ai_score >= 45:
        ai_classification = "Medium"
    else:
        ai_classification = "Low"

    normalized_payload = {
        "lead_id": payload.get("lead_id", "LEGACY-LEAD"),
        "source": "Website",
        "interested_model_id": "Model-A" if budget_range >= 500_000_000 else "Model-B",
        "budget_min": budget_min,
        "budget_max": budget_max,
        "lead_status": "Qualified",
        "ai_score": ai_score,
        "ai_classification": ai_classification,
        "budget_ratio": 0.7 if budget_range > 0 else 0.0,
        "days_since_last_contact": days_since_last_contact,
        "lead_age_days": max(7, interaction_count * 4 + 5),
        "days_to_next_follow_up": max(0, 7 - interaction_count),
        "has_test_drive": int(test_drive_completed),
        "has_quotation": int(test_drive_completed),
        "is_recent_contact": int(days_since_last_contact <= 14),
        "is_follow_up_soon": int(days_since_last_contact <= 7),
    }
    return LeadScoreRequest(**normalized_payload)


def _legacy_score(payload: dict) -> float:
    budget_range = float(payload.get("budget_range", 0.0))
    interaction_count = int(payload.get("interaction_count", 0))
    days_since_last_contact = int(payload.get("days_since_last_contact", 0))
    test_drive_completed = bool(payload.get("test_drive_completed", False))
    has_trade_in_car = bool(payload.get("has_trade_in_car", False))

    score = 0.15
    score += min(0.32, budget_range / 3_000_000_000)
    score += 0.18 if test_drive_completed else 0.0
    score += min(0.22, interaction_count * 0.04)
    score += 0.12 if has_trade_in_car else 0.0
    score -= min(0.25, days_since_last_contact * 0.015)
    return max(0.0, min(score, 1.0))


def get_lead_scoring_service() -> LeadScoringService:
    service = getattr(app.state, "lead_scoring_service", None)
    if service is None:
        service = LeadScoringService(str(MODEL_PATH))
        app.state.lead_scoring_service = service
    return service


@app.get("/")
def health_check() -> dict:
    return {
        "status": "UP",
        "service": "Mekong Auto AI Service",
        "model_version": MODEL_VERSION,
        "model_path": str(MODEL_PATH),
        "sklearn_version": sklearn.__version__,
    }


@app.get("/health/live")
def liveness() -> dict:
    return {"status": "UP"}


@app.get("/health/ready")
def readiness() -> dict:
    service = getattr(app.state, "lead_scoring_service", None)
    if service is None:
        raise HTTPException(status_code=503, detail="Model is not loaded")
    return {"status": "READY", "model_version": MODEL_VERSION}


def _handle_prediction(payload: LeadScoreRequest) -> LeadScoreResponse:
    try:
        service: LeadScoringService = get_lead_scoring_service()
        return service.predict(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # pragma: no cover - defensive catch
        raise HTTPException(status_code=500, detail=f"Unexpected prediction error: {exc}") from exc


@app.post("/api/ai/lead-score", response_model=LeadScoreResponse)
def score_lead(payload: dict) -> LeadScoreResponse:
    if payload is None or not isinstance(payload, dict) or not payload:
        raise HTTPException(status_code=422, detail=[{"loc": ["body"], "msg": "Request body cannot be empty", "type": "value_error.missing"}])

    try:
        normalized = _coerce_legacy_payload(payload)
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.errors(include_url=False, include_context=False)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _handle_prediction(normalized)


@app.post("/api/v1/ai/lead-scoring", response_model=LeadScoreResponse)
def score_legacy_lead(payload: dict) -> LeadScoreResponse:
    probability = _legacy_score(payload)
    if probability >= 0.70:
        level = "HOT"
    elif probability >= 0.40:
        level = "WARM"
    else:
        level = "COLD"
    return LeadScoreResponse(
        lead_id=str(payload.get("lead_id", "LEGACY-LEAD")),
        probability=round(probability, 4),
        level=level,
        model_version=MODEL_VERSION,
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(_, exc: HTTPException):
    detail = str(exc.detail).replace("nan", "null").replace("inf", "null")
    return JSONResponse(status_code=exc.status_code, content={"detail": detail})

