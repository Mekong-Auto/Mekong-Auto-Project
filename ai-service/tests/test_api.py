from __future__ import annotations

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.main import app
from src.features.build_features import LEAKAGE_COLUMNS, build_training_frame, get_model_feature_columns

client = TestClient(app)


def v1_payload(**overrides):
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
    payload.update(overrides)
    return payload


def test_health_check() -> None:
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "UP"
    assert "model_version" in data


def test_lead_score_v1_payload_backward_compatible() -> None:
    response = client.post("/api/ai/lead-score", json=v1_payload())
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["lead_id"] == "LEAD-2001"
    assert data["level"] in {"HOT", "WARM", "COLD"}
    assert 0 <= data["probability"] <= 1
    assert "model_version" in data


def test_lead_score_v2_compact_payload_with_nullable_fields() -> None:
    payload = {
        "lead_id": "LEAD-V2-MINIMAL",
        "source": "FACEBOOK",
        "interested_model_id": 5,
        "budget_min": None,
        "budget_max": None,
        "days_since_last_contact": None,
        "lead_age_days": 0,
        "days_to_next_follow_up": None,
    }
    response = client.post("/api/ai/lead-score", json=payload)
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["lead_id"] == "LEAD-V2-MINIMAL"
    assert 0 <= data["probability"] <= 1
    assert data["level"] in {"HOT", "WARM", "COLD"}


def test_leakage_fields_do_not_affect_prediction() -> None:
    cold_prior = v1_payload(
        lead_id="LEAD-LEAK-A",
        lead_status="NEW",
        ai_score=0.0,
        ai_classification="COLD",
    )
    hot_prior = v1_payload(
        lead_id="LEAD-LEAK-B",
        lead_status="WON",
        ai_score=99.5,
        ai_classification="HOT",
    )

    resp_a = client.post("/api/ai/lead-score", json=cold_prior)
    resp_b = client.post("/api/ai/lead-score", json=hot_prior)
    assert resp_a.status_code == 200, resp_a.text
    assert resp_b.status_code == 200, resp_b.text
    assert resp_a.json()["probability"] == resp_b.json()["probability"]
    assert resp_a.json()["level"] == resp_b.json()["level"]


def test_empty_payload_is_rejected() -> None:
    response = client.post("/api/ai/lead-score", json={})
    assert response.status_code in {400, 422}, response.text


def test_budget_min_cannot_exceed_budget_max() -> None:
    response = client.post(
        "/api/ai/lead-score",
        json=v1_payload(lead_id="LEAD-2002", budget_min=900000000.0, budget_max=500000000.0),
    )
    assert response.status_code == 422, response.text


def test_business_flags_and_counts_change_probability() -> None:
    base = {
        "lead_id": "LEAD-2003",
        "source": "WEBSITE",
        "interested_model_id": "1",
        "budget_min": 500000000.0,
        "budget_max": 800000000.0,
        "days_since_last_contact": 6,
        "lead_age_days": 12,
        "days_to_next_follow_up": 4,
        "has_test_drive": 0,
        "has_quotation": 0,
    }

    response_a = client.post("/api/ai/lead-score", json=base)
    response_b = client.post(
        "/api/ai/lead-score",
        json={**base, "lead_id": "LEAD-2004", "has_test_drive": 1, "has_quotation": 1},
    )
    response_c = client.post(
        "/api/ai/lead-score",
        json={
            "lead_id": "LEAD-2004C",
            "source": "WEBSITE",
            "interested_model_id": "1",
            "budget_min": 500000000.0,
            "budget_max": 800000000.0,
            "days_since_last_contact": 6,
            "lead_age_days": 12,
            "days_to_next_follow_up": 4,
            "test_drive_count": 2,
            "quotation_count": 1,
        },
    )

    assert response_a.status_code == 200, response_a.text
    assert response_b.status_code == 200, response_b.text
    assert response_c.status_code == 200, response_c.text
    assert response_b.json()["probability"] > response_a.json()["probability"]
    assert response_c.json()["probability"] == response_b.json()["probability"]


def test_lead_score_rejects_invalid_category() -> None:
    response = client.post("/api/ai/lead-score", json=v1_payload(lead_id="LEAD-2005", source="UnknownChannel"))
    assert response.status_code == 400
    assert "Unknown category" in response.json()["detail"]


def test_lead_score_rejects_missing_required_source() -> None:
    payload = {
        "lead_id": "LEAD-2006",
        "source": "",
        "interested_model_id": "1",
    }
    response = client.post("/api/ai/lead-score", json=payload)
    assert response.status_code == 422


@pytest.mark.parametrize(
    "source_value",
    ["WEBSITE", "WEB_PORTAL", "SHOWROOM", "SHOWROOM_DIRECT", "PHONE", "HOTLINE", "FACEBOOK", "EVENT", "REFERRAL", "OTHER"],
)
def test_lead_score_supports_all_sales_lead_sources(source_value: str) -> None:
    response = client.post(
        "/api/ai/lead-score",
        json={"lead_id": f"LEAD-SRC-{source_value}", "source": source_value, "interested_model_id": "1"},
    )
    assert response.status_code == 200, f"source={source_value}: {response.text}"


def test_lead_score_supports_all_eight_vehicle_model_ids() -> None:
    for model_id in range(1, 9):
        response = client.post(
            "/api/ai/lead-score",
            json=v1_payload(lead_id=f"LEAD-MODEL-{model_id}", interested_model_id=str(model_id)),
        )
        assert response.status_code == 200, f"model_id={model_id}: {response.text}"
        data = response.json()
        assert 0 <= data["probability"] <= 1
        assert data["level"] in {"HOT", "WARM", "COLD"}

    unsupported = client.post("/api/ai/lead-score", json=v1_payload(lead_id="LEAD-MODEL-9", interested_model_id="9"))
    assert unsupported.status_code == 400


def test_training_frame_uses_signed_at_and_drops_leakage_columns() -> None:
    leads_df = pd.DataFrame(
        [
            {
                "lead_id": 1,
                "source": "FACEBOOK",
                "interested_model_id": 4,
                "budget_min": 1_000_000_000,
                "budget_max": 1_300_000_000,
                "test_drive_count": 1,
                "quotation_count": 1,
                "lead_status": "WON",
                "ai_score": 95.0,
                "ai_classification": "HOT",
                "created_at": "2025-01-01",
                "last_contact_date": "2025-01-05",
                "next_follow_up_date": "2025-01-08",
                "scoring_timestamp": "2025-01-06",
            },
            {
                "lead_id": 2,
                "source": "WEBSITE",
                "interested_model_id": 5,
                "budget_min": None,
                "budget_max": None,
                "test_drive_count": 0,
                "quotation_count": 0,
                "lead_status": "NEW",
                "ai_score": 10.0,
                "ai_classification": "COLD",
                "created_at": "2025-01-01",
                "last_contact_date": None,
                "next_follow_up_date": None,
                "scoring_timestamp": "2025-01-06",
            },
            {
                "lead_id": 3,
                "source": "SHOWROOM",
                "interested_model_id": 8,
                "budget_min": 650_000_000,
                "budget_max": 700_000_000,
                "test_drive_count": 1,
                "quotation_count": 0,
                "lead_status": "LOST",
                "ai_score": 50.0,
                "ai_classification": "WARM",
                "created_at": "2025-01-01",
                "last_contact_date": "2025-01-04",
                "next_follow_up_date": None,
                "scoring_timestamp": "2025-01-06",
            },
        ]
    )
    contracts_df = pd.DataFrame(
        [
            {"lead_id": 1, "contract_status": "CANCELLED", "signed_at": "2025-01-12"},
            {"lead_id": 2, "contract_status": "DRAFT", "signed_at": None},
        ]
    )

    frame = build_training_frame(leads_df, contracts_df)
    features = get_model_feature_columns(frame)

    assert not (set(features) & LEAKAGE_COLUMNS)
    assert frame["converted"].tolist() == [1, 0, 0]


@pytest.mark.parametrize(
    "overrides",
    [
        {"budget_min": True},
        {"budget_min": 0, "budget_max": False},
        {"budget_min": None, "budget_max": None, "budget_ratio": True},
        {"budget_min": [500_000_000]},
    ],
)
def test_rejects_boolean_and_non_scalar_budget_fields(overrides: dict) -> None:
    response = client.post("/api/ai/lead-score", json=v1_payload(**overrides))
    assert response.status_code == 422, response.text
    assert isinstance(response.json()["detail"], list)


def test_rejects_budget_ratio_above_one() -> None:
    payload = {
        "lead_id": "LEAD-RATIO-GT-1",
        "source": "WEBSITE",
        "interested_model_id": "1",
        "budget_min": None,
        "budget_max": 800_000_000.0,
        "budget_ratio": 1.5,
    }
    response = client.post("/api/ai/lead-score", json=payload)
    assert response.status_code == 422, response.text
    assert isinstance(response.json()["detail"], list)


def test_http_exception_preserves_structured_422_and_message_substrings() -> None:
    empty_resp = client.post("/api/ai/lead-score", json={})
    assert empty_resp.status_code == 422
    assert isinstance(empty_resp.json()["detail"], list)

    nan_resp = client.post(
        "/api/ai/lead-score",
        content='{"lead_id":"L-NAN","source":"WEBSITE","interested_model_id":"1","budget_min":NaN}',
        headers={"Content-Type": "application/json"},
    )
    assert nan_resp.status_code == 422
    detail = nan_resp.json()["detail"]
    assert isinstance(detail, list)
    assert detail[0]["input"] is None

    for source_name in ("finance", "info_channel", "maintenance"):
        bad_src_resp = client.post("/api/ai/lead-score", json=v1_payload(source=source_name))
        assert bad_src_resp.status_code == 400
        assert f"'{source_name}'" in bad_src_resp.json()["detail"]

    arr_nan_resp = client.post(
        "/api/ai/lead-score",
        content="[NaN]",
        headers={"Content-Type": "application/json"},
    )
    assert arr_nan_resp.status_code == 422
    assert isinstance(arr_nan_resp.json()["detail"], list)


@pytest.mark.parametrize(
    "raw_prob,expected_prob,expected_level",
    [
        (0.69996, 0.7, "HOT"),
        (0.39996, 0.4, "WARM"),
    ],
)
def test_level_matches_rounded_probability_at_threshold_boundary(
    raw_prob: float, expected_prob: float, expected_level: str
) -> None:
    import numpy as np

    from app.api.schemas import LeadScoreRequest
    from app.services.lead_scoring_service import LeadScoringService

    class _StubPipeline:
        named_steps: dict = {}

        def predict_proba(self, _df):
            return np.array([[1.0 - raw_prob, raw_prob]])

    service = LeadScoringService.__new__(LeadScoringService)
    service.model_path = "stub"
    service.model = _StubPipeline()

    result = service.predict(
        LeadScoreRequest(lead_id="LEAD-BOUNDARY", source="WEBSITE", interested_model_id="1")
    )
    assert result.probability == expected_prob
    assert result.level == expected_level


@pytest.mark.parametrize(
    "overrides",
    [
        {"budget_min": 1e39, "budget_max": 1e40},
        {"budget_max": 1e100},
        {"days_since_last_contact": 10**40},
        {"lead_age_days": 10**40},
        {"days_to_next_follow_up": 10**40},
    ],
)
def test_rejects_extreme_numeric_overflow_values(overrides: dict) -> None:
    response = client.post("/api/ai/lead-score", json=v1_payload(**overrides))
    assert response.status_code == 422, response.text
    assert isinstance(response.json()["detail"], list)


@pytest.mark.parametrize(
    "overrides",
    [
        {"lead_id": "A" * 129},
        {"lead_id": "LEAD-1\r\nFAKE_LOG"},
        {"source": "WEBSITE\x00"},
        {"interested_model_id": "1\n"},
    ],
)
def test_rejects_oversized_and_control_char_text_fields(overrides: dict) -> None:
    response = client.post("/api/ai/lead-score", json=v1_payload(**overrides))
    assert response.status_code == 422, response.text
    assert isinstance(response.json()["detail"], list)


@pytest.mark.parametrize(
    "legacy_payload",
    [
        {"lead_id": "L-B1", "budget_range": True},
        {"lead_id": "L-B2", "budget_range": 500_000_000, "interaction_count": True},
        {"lead_id": "L-B3", "budget_range": "not-a-float"},
        {"lead_id": "L-B4", "budget_range": 1e100},
    ],
)
def test_legacy_coercion_rejects_invalid_types_with_422(legacy_payload: dict) -> None:
    response = client.post("/api/ai/lead-score", json=legacy_payload)
    assert response.status_code == 422, response.text
    assert isinstance(response.json()["detail"], list)


def test_legacy_coercion_parses_false_string_boolean_correctly() -> None:
    resp_str_false = client.post(
        "/api/ai/lead-score",
        json={"lead_id": "L-STR-F", "budget_range": 500_000_000, "test_drive_completed": "false"},
    )
    resp_bool_false = client.post(
        "/api/ai/lead-score",
        json={"lead_id": "L-BOOL-F", "budget_range": 500_000_000, "test_drive_completed": False},
    )
    assert resp_str_false.status_code == 200
    assert resp_bool_false.status_code == 200
    assert resp_str_false.json()["probability"] == resp_bool_false.json()["probability"]


@pytest.mark.parametrize("model_id", ["\u0661", "+1"])
def test_rejects_non_ascii_and_signed_numeric_model_ids(model_id: str) -> None:
    response = client.post("/api/ai/lead-score", json=v1_payload(interested_model_id=model_id))
    assert response.status_code == 400, response.text
    assert "Unknown category" in response.json()["detail"]


def test_config_rejects_inverted_thresholds(monkeypatch: pytest.MonkeyPatch) -> None:
    import importlib

    import app.config as cfg_mod

    monkeypatch.setenv("HOT_THRESHOLD", "0.30")
    monkeypatch.setenv("WARM_THRESHOLD", "0.60")
    try:
        with pytest.raises(RuntimeError, match="cannot exceed HOT_THRESHOLD"):
            importlib.reload(cfg_mod)
    finally:
        monkeypatch.delenv("HOT_THRESHOLD", raising=False)
        monkeypatch.delenv("WARM_THRESHOLD", raising=False)
        importlib.reload(cfg_mod)
