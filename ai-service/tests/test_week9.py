from __future__ import annotations

import math

import pytest
from fastapi.testclient import TestClient

from app.config import HOT_THRESHOLD, WARM_THRESHOLD, level_from_probability
from app.main import app
from app.services.lead_scoring_service import LeadScoringService


client = TestClient(app)


def valid_payload(**overrides):
    payload = {
        "lead_id": "LEAD-WEEK9-001",
        "source": "Website",
        "interested_model_id": "Model-A",
        "budget_min": 600_000_000,
        "budget_max": 900_000_000,
        "lead_status": "Qualified",
        "ai_score": 82,
        "ai_classification": "High",
        "budget_ratio": 0.67,
        "days_since_last_contact": 4,
        "lead_age_days": 15,
        "days_to_next_follow_up": 2,
        "has_test_drive": 1,
        "has_quotation": 1,
        "is_recent_contact": 1,
        "is_follow_up_soon": 1,
    }
    payload.update(overrides)
    return payload


def test_valid_request_returns_probability_in_range_and_configured_level():
    response = client.post("/api/ai/lead-score", json=valid_payload())
    assert response.status_code == 200, response.text

    data = response.json()
    probability = data["probability"]
    assert 0.0 <= probability <= 1.0
    expected = "HOT" if probability >= HOT_THRESHOLD else "WARM" if probability >= WARM_THRESHOLD else "COLD"
    assert data["level"] == expected


def test_missing_required_field_is_rejected():
    payload = valid_payload()
    payload.pop("source")
    response = client.post("/api/ai/lead-score", json=payload)
    assert response.status_code == 422

    payload_no_model = valid_payload()
    payload_no_model.pop("interested_model_id")
    response_no_model = client.post("/api/ai/lead-score", json=payload_no_model)
    assert response_no_model.status_code == 422


@pytest.mark.parametrize("field,value", [
    ("budget_min", "not-a-number"),
    ("days_since_last_contact", "four"),
    ("has_test_drive", "yes"),
    ("interested_model_id", 1.5),
    ("interested_model_id", ["1"]),
    ("has_test_drive", True),
])
def test_wrong_type_is_rejected(field, value):
    response = client.post("/api/ai/lead-score", json=valid_payload(**{field: value}))
    assert response.status_code == 422


@pytest.mark.parametrize("raw_field,raw_value", [
    ("budget_min", "NaN"),
    ("budget_max", "Infinity"),
])
def test_non_finite_numeric_is_rejected(raw_field, raw_value):
    import json

    payload = valid_payload()
    payload_text = json.dumps(payload)
    payload_text = payload_text.replace(
        f'"{raw_field}": {json.dumps(payload[raw_field])}',
        f'"{raw_field}": {raw_value}',
    )
    response = client.post(
        "/api/ai/lead-score",
        content=payload_text,
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code in {422, 400}


def test_unknown_category_is_rejected():
    response = client.post("/api/ai/lead-score", json=valid_payload(source="UnknownChannel"))
    assert response.status_code == 400
    assert "Unknown category" in response.json()["detail"]


def test_empty_payload_is_rejected():
    response = client.post("/api/ai/lead-score", json={})
    assert response.status_code == 422


def test_model_missing_file_returns_runtime_error():
    with pytest.raises(RuntimeError, match="Model file not found"):
        LeadScoringService("missing-model.joblib")


def test_threshold_boundary_levels():
    assert level_from_probability(HOT_THRESHOLD) == "HOT"
    assert level_from_probability(WARM_THRESHOLD) == "WARM"
    assert level_from_probability(max(0.0, WARM_THRESHOLD - 0.01)) == "COLD"


def test_probability_is_finite():
    response = client.post("/api/ai/lead-score", json=valid_payload())
    assert response.status_code == 200
    probability = response.json()["probability"]
    assert math.isfinite(probability)


def test_liveness_and_readiness_endpoints():
    live = client.get("/health/live")
    assert live.status_code == 200
    assert live.json()["status"] == "UP"

    ready = client.get("/health/ready")
    assert ready.status_code == 200
    assert ready.json()["status"] == "READY"
