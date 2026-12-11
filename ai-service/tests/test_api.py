from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_check() -> None:
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "UP"
    assert "model_version" in data


def test_lead_score_success() -> None:
    payload = {
        "lead_id": "LEAD-2001",
        "source": "Website",
        "interested_model_id": "Model-A",
        "budget_min": 600000000.0,
        "budget_max": 900000000.0,
        "lead_status": "Qualified",
        "ai_score": 82.0,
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

    response = client.post("/api/ai/lead-score", json=payload)
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["lead_id"] == "LEAD-2001"
    assert data["level"] in {"HOT", "WARM", "COLD"}
    assert 0 <= data["probability"] <= 1
    assert "model_version" in data


def test_empty_payload_is_rejected() -> None:
    response = client.post("/api/ai/lead-score", json={})
    assert response.status_code in {400, 422}, response.text


def test_budget_min_cannot_exceed_budget_max() -> None:
    payload = {
        "lead_id": "LEAD-2002",
        "source": "Website",
        "interested_model_id": "Model-A",
        "budget_min": 900000000.0,
        "budget_max": 500000000.0,
        "lead_status": "Qualified",
        "ai_score": 74.0,
        "ai_classification": "High",
        "budget_ratio": 0.62,
        "days_since_last_contact": 6,
        "lead_age_days": 12,
        "days_to_next_follow_up": 4,
        "has_test_drive": 0,
        "has_quotation": 0,
        "is_recent_contact": 0,
        "is_follow_up_soon": 1,
    }

    response = client.post("/api/ai/lead-score", json=payload)
    assert response.status_code == 422, response.text


def test_business_flags_change_probability() -> None:
    base_payload = {
        "lead_id": "LEAD-2003",
        "source": "Website",
        "interested_model_id": "Model-A",
        "budget_min": 500000000.0,
        "budget_max": 800000000.0,
        "lead_status": "Qualified",
        "ai_score": 68.0,
        "ai_classification": "Medium",
        "budget_ratio": 0.62,
        "days_since_last_contact": 6,
        "lead_age_days": 12,
        "days_to_next_follow_up": 4,
        "has_test_drive": 0,
        "has_quotation": 0,
        "is_recent_contact": 0,
        "is_follow_up_soon": 1,
    }

    response_a = client.post("/api/ai/lead-score", json=base_payload)
    response_b = client.post(
        "/api/ai/lead-score",
        json={**base_payload, "lead_id": "LEAD-2004", "has_test_drive": 1, "has_quotation": 1},
    )

    assert response_a.status_code == 200, response_a.text
    assert response_b.status_code == 200, response_b.text
    assert response_a.json()["probability"] != response_b.json()["probability"]


def test_lead_score_rejects_invalid_category() -> None:
    payload = {
        "lead_id": "LEAD-2005",
        "source": "UnknownChannel",
        "interested_model_id": "Model-A",
        "budget_min": 500000000.0,
        "budget_max": 800000000.0,
        "lead_status": "Qualified",
        "ai_score": 74.0,
        "ai_classification": "High",
        "budget_ratio": 0.62,
        "days_since_last_contact": 6,
        "lead_age_days": 12,
        "days_to_next_follow_up": 4,
        "has_test_drive": 0,
        "has_quotation": 0,
        "is_recent_contact": 0,
        "is_follow_up_soon": 1,
    }

    response = client.post("/api/ai/lead-score", json=payload)
    assert response.status_code == 400
    assert "Unknown category" in response.json()["detail"]


def test_lead_score_rejects_missing_value() -> None:
    payload = {
        "lead_id": "LEAD-2003",
        "source": "Website",
        "interested_model_id": "Model-A",
        "budget_min": 400000000.0,
        "budget_max": 700000000.0,
        "lead_status": "Qualified",
        "ai_score": 65.0,
        "ai_classification": "",
        "budget_ratio": 0.57,
        "days_since_last_contact": 10,
        "lead_age_days": 9,
        "days_to_next_follow_up": 4,
        "has_test_drive": 0,
        "has_quotation": 0,
        "is_recent_contact": 0,
        "is_follow_up_soon": 0,
    }

    response = client.post("/api/ai/lead-score", json=payload)
    assert response.status_code == 422


def test_lead_score_supports_all_eight_vehicle_model_ids() -> None:
    for model_id in range(1, 9):
        payload = {
            "lead_id": f"LEAD-MODEL-{model_id}",
            "source": "Website",
            "interested_model_id": str(model_id),
            "budget_min": 600000000.0,
            "budget_max": 900000000.0,
            "lead_status": "Qualified",
            "ai_score": 82.0,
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

        response = client.post("/api/ai/lead-score", json=payload)
        assert response.status_code == 200, f"model_id={model_id}: {response.text}"
        data = response.json()
        assert 0 <= data["probability"] <= 1
        assert data["level"] in {"HOT", "WARM", "COLD"}
