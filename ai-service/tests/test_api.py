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


def test_explain_endpoint_matches_score_and_returns_sorted_factors() -> None:
    payload = {
        "lead_id": "LEAD-EXPLAIN-01",
        "source": "SHOWROOM",
        "interested_model_id": "1",
        "budget_min": 800_000_000.0,
        "budget_max": 1_200_000_000.0,
        "days_since_last_contact": 1,
        "lead_age_days": 5,
        "days_to_next_follow_up": 1,
        "has_test_drive": 1,
        "has_quotation": 1,
    }
    score_resp = client.post("/api/ai/lead-score", json=payload)
    explain_resp = client.post("/api/ai/lead-score/explain?top_k=4", json=payload)
    assert score_resp.status_code == 200
    assert explain_resp.status_code == 200, explain_resp.text

    score_data = score_resp.json()
    explain_data = explain_resp.json()
    assert explain_data["lead_id"] == score_data["lead_id"]
    assert explain_data["probability"] == score_data["probability"]
    assert explain_data["level"] == score_data["level"]
    assert explain_data["model_version"] == score_data["model_version"]
    assert 0.0 <= explain_data["base_probability"] <= 1.0

    factors = explain_data["top_factors"]
    assert len(factors) == 4
    impacts = [abs(item["impact"]) for item in factors]
    assert impacts == sorted(impacts, reverse=True)
    positive_features = {item["feature"] for item in factors if item["direction"] == "positive"}
    assert "has_test_drive" in positive_features or "has_quotation" in positive_features


def test_internal_api_key_guard_enforced_when_configured(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_INTERNAL_API_KEY", "test-secret-internal-key")

    # Health endpoints remain accessible for container probes
    assert client.get("/health/live").status_code == 200
    assert client.get("/health/ready").status_code == 200

    # Scoring & explain endpoints require matching X-AI-Api-Key
    for path in ("/api/ai/lead-score", "/api/ai/lead-score/explain"):
        assert client.post(path, json=v1_payload()).status_code == 401
        assert client.post(path, json=v1_payload(), headers={"X-AI-Api-Key": "wrong-key"}).status_code == 401
        ok_resp = client.post(path, json=v1_payload(), headers={"X-AI-Api-Key": "test-secret-internal-key"})
        assert ok_resp.status_code == 200, ok_resp.text

    assert client.post("/api/v1/ai/lead-scoring", json={"budget_range": 500_000_000}).status_code == 401
    assert (
        client.post(
            "/api/v1/ai/lead-scoring",
            json={"budget_range": 500_000_000},
            headers={"X-AI-Api-Key": "test-secret-internal-key"},
        ).status_code
        == 200
    )


def test_build_features_marks_overdue_followup_and_future_contact_as_nan() -> None:
    from src.features.build_features import add_business_features

    df = pd.DataFrame(
        [
            {
                "lead_id": "L-OVERDUE",
                "source": "WEBSITE",
                "interested_model_id": 1,
                "budget_min": 500_000_000,
                "budget_max": 800_000_000,
                "created_at": "2026-01-01",
                "last_contact_date": "2026-01-20",  # future vs scoring_timestamp
                "next_follow_up_date": "2026-01-05",  # overdue vs scoring_timestamp
                "scoring_timestamp": "2026-01-10",
            }
        ]
    )
    featured = add_business_features(df)
    assert pd.isna(featured.loc[0, "days_since_last_contact"])
    assert int(featured.loc[0, "is_recent_contact"]) == 0
    assert pd.isna(featured.loc[0, "days_to_next_follow_up"])
    assert int(featured.loc[0, "is_follow_up_soon"]) == 0


def test_extract_sales_db_sql_enforces_no_pii_no_leakage_and_read_only() -> None:
    import re

    from src.data.extract_sales_db import EXTRACTED_COLUMNS, SALES_LEAD_SNAPSHOT_SQL, extract_from_connection

    sql_lower = SALES_LEAD_SNAPSHOT_SQL.lower()
    for forbidden in ("contact_phone", "contact_email", "contact_full_name", "customers", "lead_status", "ai_score", "ai_classification", "paid_amount"):
        assert re.search(rf"\b{re.escape(forbidden)}\b", sql_lower) is None, f"Forbidden column/table found in SQL: {forbidden}"
    assert "signed_at is not null" in sql_lower
    assert "la.scoring_timestamp" in sql_lower

    executed_queries: list[str] = []

    class _FakeCursor:
        description = [(col,) for col in EXTRACTED_COLUMNS]

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def execute(self, sql, _params=None):
            executed_queries.append(sql)

        def fetchall(self):
            return [
                ("uuid-1", "FACEBOOK", 8, 600_000_000.0, 900_000_000.0, "2026-01-08", "2026-01-12", "2026-01-01", "2026-01-10", 1, 1, 1),
                ("uuid-2", "WEBSITE", 4, None, None, None, None, "2026-01-02", "2026-01-10", 0, 0, 0),
            ]

    class _FakeConn:
        def cursor(self):
            return _FakeCursor()

    extracted = extract_from_connection(_FakeConn())
    assert executed_queries[0] == "SET TRANSACTION READ ONLY"
    assert len(extracted) == 2
    frame = build_training_frame(extracted, contracts_df=None)
    assert frame["converted"].tolist() == [1, 0]
    assert not (set(get_model_feature_columns(frame)) & LEAKAGE_COLUMNS)


def test_evaluate_calibration_and_rule_scorecard_helpers() -> None:
    import numpy as np

    from src.evaluation.evaluate import calibration_bin_table, compute_metrics, rule_based_scorecard_proba

    df = pd.DataFrame(
        [
            {"source": "SHOWROOM", "budget_min": 800_000_000, "budget_max": 1_000_000_000, "has_test_drive": 1, "has_quotation": 1, "is_recent_contact": 1, "is_follow_up_soon": 1},
            {"source": "OTHER", "budget_min": None, "budget_max": None, "has_test_drive": 0, "has_quotation": 0, "is_recent_contact": 0, "is_follow_up_soon": 0},
        ]
    )
    probs = rule_based_scorecard_proba(df)
    assert probs[0] > probs[1]
    assert np.all((probs >= 0.0) & (probs <= 1.0))

    metrics = compute_metrics(pd.Series([1, 0]), np.array([1, 0]), probs)
    assert metrics["pr_auc"] == 1.0
    assert 0.0 <= metrics["brier_score"] <= 1.0
    assert metrics["log_loss"] >= 0.0

    bins = calibration_bin_table(pd.Series([1, 0]), probs, n_bins=5)
    assert int(bins["count"].sum()) == 2


def test_cli_predict_lead_uses_same_default_artifact_as_api() -> None:
    from app.config import MODEL_PATH
    from src.models.predict import MODEL_PATH as CLI_MODEL_PATH, predict_lead

    assert CLI_MODEL_PATH == MODEL_PATH
    prob = predict_lead(
        lead_row={
            "source": "SHOWROOM",
            "interested_model_id": 1,
            "budget_min": 800_000_000,
            "budget_max": 1_200_000_000,
            "test_drive_count": 1,
            "quotation_count": 1,
            "last_contact_date": "2026-01-09",
            "next_follow_up_date": "2026-01-12",
            "created_at": "2026-01-05",
            "scoring_timestamp": "2026-01-10",
        }
    )
    assert isinstance(prob, float)
    assert 0.0 <= prob <= 1.0


def test_bootstrap_metric_ci_and_sql_timestamp_clamp() -> None:
    import numpy as np
    import pandas as pd
    from src.data.extract_sales_db import SALES_LEAD_SNAPSHOT_SQL
    from src.evaluation.evaluate import bootstrap_metric_ci

    assert "GREATEST(" in SALES_LEAD_SNAPSHOT_SQL

    y_true = pd.Series([1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0])
    y_prob = np.array([0.85, 0.78, 0.72, 0.65, 0.55, 0.15, 0.22, 0.30, 0.12, 0.40, 0.80, 0.25, 0.68, 0.18, 0.28, 0.35, 0.74, 0.10, 0.20, 0.32])
    ci = bootstrap_metric_ci(y_true, y_prob, n_bootstrap=200, confidence=0.95, random_state=42)

    for metric in ("roc_auc", "pr_auc", "brier_score"):
        assert ci[metric]["ci_low"] <= ci[metric]["point"] <= ci[metric]["ci_high"]

    with pytest.raises(ValueError):
        bootstrap_metric_ci(y_true, y_prob, n_bootstrap=5)
    with pytest.raises(ValueError):
        bootstrap_metric_ci(y_true, y_prob, confidence=1.5)


@pytest.mark.parametrize("app_env", ["production", "staging", "prod"])
def test_lead_score_fails_closed_when_non_dev_missing_internal_api_key(
    monkeypatch: pytest.MonkeyPatch, app_env: str
) -> None:
    monkeypatch.setenv("APP_ENV", app_env)
    monkeypatch.delenv("AI_INTERNAL_API_KEY", raising=False)

    score_resp = client.post("/api/ai/lead-score", json=v1_payload())
    explain_resp = client.post("/api/ai/lead-score/explain", json=v1_payload())

    assert score_resp.status_code == 503, score_resp.text
    assert explain_resp.status_code == 503, explain_resp.text
    assert "AI_INTERNAL_API_KEY" in score_resp.json()["detail"]

    # Once configured, valid key passes and missing/wrong key returns 401.
    monkeypatch.setenv("AI_INTERNAL_API_KEY", "dummy-prod-internal-key")
    assert client.post("/api/ai/lead-score", json=v1_payload()).status_code == 401
    ok_resp = client.post(
        "/api/ai/lead-score",
        json=v1_payload(),
        headers={"X-AI-Api-Key": "dummy-prod-internal-key"},
    )
    assert ok_resp.status_code == 200, ok_resp.text


@pytest.mark.parametrize(
    "gateway_headers",
    [
        {"X-User-Roles": "FINANCE_CASHIER"},
        {"X-User-Roles": "CAR_SALES_STAFF"},
        {"X-User-Id": "11111111-1111-4111-8111-111111111110"},
        {"X-User-Id": "11111111-1111-4111-8111-111111111104", "X-User-Roles": "CAR_SALES_STAFF"},
    ],
)
def test_lead_score_rejects_gateway_proxied_end_user_requests(
    monkeypatch: pytest.MonkeyPatch, gateway_headers: dict[str, str]
) -> None:
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.delenv("AI_INTERNAL_API_KEY", raising=False)

    score_resp = client.post("/api/ai/lead-score", json=v1_payload(), headers=gateway_headers)
    explain_resp = client.post("/api/ai/lead-score/explain", json=v1_payload(), headers=gateway_headers)

    assert score_resp.status_code == 403, score_resp.text
    assert explain_resp.status_code == 403, explain_resp.text
