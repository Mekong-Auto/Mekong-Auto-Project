import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_health_check():
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "UP"
    assert data["sklearn_version"] == "1.7.2"

def test_lead_scoring_hot():
    payload = {
        "lead_id": "LEAD-001",
        "budget_range": 950000000.0,
        "test_drive_completed": True,
        "interaction_count": 5,
        "days_since_last_contact": 1,
        "has_trade_in_car": True
    }
    response = client.post("/api/v1/ai/lead-scoring", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["lead_id"] == "LEAD-001"
    assert data["segment"] == "Hot"
    assert data["probability"] >= 0.7

def test_lead_scoring_cold():
    payload = {
        "lead_id": "LEAD-002",
        "budget_range": 500000000.0,
        "test_drive_completed": False,
        "interaction_count": 1,
        "days_since_last_contact": 15,
        "has_trade_in_car": False
    }
    response = client.post("/api/v1/ai/lead-scoring", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["segment"] == "Cold"
    assert data["probability"] < 0.4

