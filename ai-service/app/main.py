from __future__ import annotations

import hmac
import logging
import math
import os
import time
from contextlib import asynccontextmanager
from typing import Any

import sklearn
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from app.api.schemas import (
    MAX_DAYS_VALUE,
    LeadScoreExplainResponse,
    LeadScoreRequest,
    LeadScoreResponse,
    LegacyLeadScoreRequest,
)
from app.config import (
    LEGACY_MODEL_VERSION,
    MODEL_PATH,
    MODEL_VERSION,
    get_internal_api_key,
    is_internal_api_key_required,
    level_from_probability,
)
from app.parts_assistant.api.router import (
    close_parts_assistant_resources,
    router as parts_assistant_router,
)
from app.services.lead_scoring_service import LeadScoringService

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("mekong_ai")


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        app.state.lead_scoring_service = LeadScoringService(str(MODEL_PATH))
    except RuntimeError as exc:
        raise RuntimeError(f"Failed to load model at startup: {exc}") from exc
    try:
        yield
    finally:
        close_parts_assistant_resources()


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


LEGACY_ONLY_KEYS = frozenset({"budget_range", "interaction_count", "test_drive_completed", "has_trade_in_car"})


def _coerce_legacy_payload(payload: dict) -> LeadScoreRequest:
    if "source" in payload or "interested_model_id" in payload or not (LEGACY_ONLY_KEYS & payload.keys()):
        return LeadScoreRequest(**payload)

    legacy = LegacyLeadScoreRequest(**payload)
    budget_min = max(0.0, legacy.budget_range * 0.6)
    budget_max = legacy.budget_range

    normalized_payload = {
        "lead_id": legacy.lead_id or "LEGACY-LEAD",
        "source": "Website",
        "interested_model_id": "Model-A" if legacy.budget_range >= 500_000_000 else "Model-B",
        "budget_min": budget_min,
        "budget_max": budget_max,
        "days_since_last_contact": legacy.days_since_last_contact,
        "lead_age_days": max(7, min(MAX_DAYS_VALUE, legacy.interaction_count * 4 + 5)),
        "days_to_next_follow_up": max(0, 7 - legacy.interaction_count),
        "has_test_drive": int(legacy.test_drive_completed),
        "has_quotation": int(legacy.test_drive_completed),
    }
    return LeadScoreRequest(**normalized_payload)


def _legacy_score(payload: LegacyLeadScoreRequest) -> float:
    score = 0.15
    score += min(0.32, payload.budget_range / 3_000_000_000)
    score += 0.18 if payload.test_drive_completed else 0.0
    score += min(0.22, payload.interaction_count * 0.04)
    score += 0.12 if payload.has_trade_in_car else 0.0
    score -= min(0.25, payload.days_since_last_contact * 0.015)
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


def _require_internal_api_key(request: Request) -> None:
    # End-user requests proxied through API Gateway carry Gateway-injected identity headers;
    # Lead Scoring endpoints are strictly internal service-to-service (sales-service -> ai-service).
    if request.headers.get("X-User-Id") is not None or request.headers.get("X-User-Roles") is not None:
        raise HTTPException(
            status_code=403,
            detail="Internal Lead Scoring endpoint is restricted to internal services",
        )
    expected_key = get_internal_api_key()
    if not expected_key:
        if is_internal_api_key_required():
            raise HTTPException(
                status_code=503,
                detail="AI_INTERNAL_API_KEY is required when APP_ENV is not development",
            )
        return
    provided_key = (request.headers.get("X-AI-Api-Key") or "").strip()
    if not provided_key or not hmac.compare_digest(provided_key, expected_key):
        raise HTTPException(status_code=401, detail="Invalid or missing internal AI API key")


def _parse_score_request(payload: dict) -> LeadScoreRequest:
    if payload is None or not isinstance(payload, dict) or not payload:
        raise HTTPException(
            status_code=422,
            detail=[{"loc": ["body"], "msg": "Request body cannot be empty", "type": "value_error.missing"}],
        )

    try:
        return _coerce_legacy_payload(payload)
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.errors(include_url=False, include_context=False)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _log_prediction_audit(endpoint: str, payload: LeadScoreRequest, result: LeadScoreResponse) -> None:
    logger.info(
        "ai_prediction_audit endpoint=%s lead_id=%s source=%s model_id=%s model_version=%s probability=%.4f level=%s",
        endpoint,
        result.lead_id,
        payload.source,
        payload.interested_model_id,
        result.model_version,
        result.probability,
        result.level,
    )


def _handle_prediction(payload: LeadScoreRequest) -> LeadScoreResponse:
    try:
        service: LeadScoringService = get_lead_scoring_service()
        result = service.predict(payload)
        _log_prediction_audit("/api/ai/lead-score", payload, result)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # pragma: no cover - defensive catch
        raise HTTPException(status_code=500, detail=f"Unexpected prediction error: {exc}") from exc


@app.post(
    "/api/ai/lead-score",
    response_model=LeadScoreResponse,
    dependencies=[Depends(_require_internal_api_key)],
)
def score_lead(payload: dict) -> LeadScoreResponse:
    normalized = _parse_score_request(payload)
    return _handle_prediction(normalized)


@app.post(
    "/api/ai/lead-score/explain",
    response_model=LeadScoreExplainResponse,
    dependencies=[Depends(_require_internal_api_key)],
)
def explain_lead(
    payload: dict,
    top_k: int = Query(default=5, ge=1, le=8),
) -> LeadScoreExplainResponse:
    normalized = _parse_score_request(payload)
    try:
        service: LeadScoringService = get_lead_scoring_service()
        result = service.explain(normalized, top_k=top_k)
        _log_prediction_audit("/api/ai/lead-score/explain", normalized, result)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # pragma: no cover - defensive catch
        raise HTTPException(status_code=500, detail=f"Unexpected explanation error: {exc}") from exc


@app.post(
    "/api/v1/ai/lead-scoring",
    response_model=LeadScoreResponse,
    dependencies=[Depends(_require_internal_api_key)],
)
def score_legacy_lead(payload: dict) -> LeadScoreResponse:
    try:
        normalized = LegacyLeadScoreRequest(**payload)
    except ValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail=exc.errors(include_url=False, include_context=False),
        ) from exc

    probability = round(_legacy_score(normalized), 4)
    level = level_from_probability(probability)
    return LeadScoreResponse(
        lead_id=normalized.lead_id or "LEGACY-LEAD",
        probability=probability,
        level=level,
        model_version=LEGACY_MODEL_VERSION,
    )


def _sanitize_json_value(value: Any) -> Any:
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    if isinstance(value, dict):
        return {key: _sanitize_json_value(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_sanitize_json_value(item) for item in value]
    return value


@app.exception_handler(RequestValidationError)
async def request_validation_exception_handler(_, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={"detail": jsonable_encoder(_sanitize_json_value(exc.errors()))},
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(_, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": jsonable_encoder(_sanitize_json_value(exc.detail))},
        headers=exc.headers,
    )

