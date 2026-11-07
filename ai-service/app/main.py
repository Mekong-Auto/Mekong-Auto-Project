from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse

from app.api.schemas import LeadScoreRequest, LeadScoreResponse
from app.config import MODEL_PATH, MODEL_VERSION
from app.services.lead_scoring_service import LeadScoringService

app = FastAPI(
    title="Mekong Auto AI Service",
    description="Lead scoring API for independent AI service execution without database or .NET dependency.",
    version="1.0.0",
)


def get_lead_scoring_service() -> LeadScoringService:
    service = getattr(app.state, "lead_scoring_service", None)
    if service is None:
        service = LeadScoringService(str(MODEL_PATH))
        app.state.lead_scoring_service = service
    return service


@app.on_event("startup")
def startup_event() -> None:
    try:
        app.state.lead_scoring_service = LeadScoringService(str(MODEL_PATH))
    except RuntimeError as exc:
        raise RuntimeError(f"Failed to load model at startup: {exc}") from exc


@app.get("/")
def health_check() -> dict:
    return {
        "status": "UP",
        "service": "Mekong Auto AI Service",
        "model_version": MODEL_VERSION,
        "model_path": str(MODEL_PATH),
    }


@app.post("/api/ai/lead-score", response_model=LeadScoreResponse)
def score_lead(payload: LeadScoreRequest) -> LeadScoreResponse:
    try:
        service: LeadScoringService = get_lead_scoring_service()
        return service.predict(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # pragma: no cover - defensive catch
        raise HTTPException(status_code=500, detail=f"Unexpected prediction error: {exc}") from exc


@app.exception_handler(HTTPException)
async def http_exception_handler(_, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

