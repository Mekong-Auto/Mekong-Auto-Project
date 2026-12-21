from __future__ import annotations

import uuid
from pathlib import Path

import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = PROJECT_ROOT / "data" / "processed"

SOURCES = ("SHOWROOM", "WEBSITE", "FACEBOOK", "REFERRAL", "PHONE", "EVENT", "OTHER")
SOURCE_PROBS = (0.20, 0.20, 0.16, 0.14, 0.12, 0.10, 0.08)

MODEL_PRICE_BANDS: dict[int, tuple[int, int]] = {
    1: (760_000_000, 960_000_000),   # Corolla Cross
    2: (720_000_000, 880_000_000),   # Corolla Altis
    3: (670_000_000, 1_000_000_000), # Hilux
    4: (1_100_000_000, 1_500_000_000), # Camry
    5: (458_000_000, 560_000_000),   # Vios
    6: (1_055_000_000, 1_360_000_000), # Fortuner
    7: (810_000_000, 1_000_000_000), # Innova Cross
    8: (638_000_000, 680_000_000),   # Veloz Cross
}

SOURCE_LOGIT_BONUS: dict[str, float] = {
    "SHOWROOM": 0.45,
    "REFERRAL": 0.55,
    "WEBSITE": 0.15,
    "FACEBOOK": 0.05,
    "PHONE": 0.10,
    "EVENT": -0.15,
    "OTHER": -0.30,
}

MODEL_LOGIT_BONUS: dict[int, float] = {
    1: 0.15,
    2: 0.00,
    3: 0.05,
    4: -0.10,
    5: 0.20,
    6: -0.05,
    7: 0.10,
    8: 0.15,
}


def generate_mock_datasets(
    n_leads: int = 1500,
    target_converted: int = 300,
    n_draft_unsigned_contracts: int = 25,
    seed: int = 42,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Generate schema-aligned mock leads and contracts with realistic pre-scoring signals.

    Assumptions (mock data only, not production dealer statistics):
    - Conversion is simulated from pre-scoring signals (source channel, completed test drives,
      approved/sent quotations, contact recency, follow-up readiness, budget completeness) plus noise.
    - Target `converted` is derived strictly from contracts where `signed_at` is non-null.
    - Includes a small set of unsigned DRAFT contracts and post-signing CANCELLED contracts to
      exercise the `signed_at IS NOT NULL` business rule.
    - Contains realistic missing values in budget and contact/follow-up timestamps.
    """
    rng = np.random.default_rng(seed)
    base_start = pd.Timestamp("2024-01-15")
    staff_pool = [str(uuid.UUID(int=int(rng.integers(0, 2**63)) | (i << 64))) for i in range(1, 13)]

    lead_ids = np.arange(1, n_leads + 1)
    customer_ids = [str(uuid.UUID(int=int(rng.integers(0, 2**63)) | ((i + 1000) << 64))) for i in range(n_leads)]
    assigned_staff = rng.choice(staff_pool, size=n_leads)
    sources = rng.choice(SOURCES, size=n_leads, p=SOURCE_PROBS)
    model_ids = rng.integers(1, 9, size=n_leads)

    created_offsets = rng.integers(0, 480, size=n_leads)
    created_dates = [base_start + pd.Timedelta(days=int(d)) for d in created_offsets]
    lead_ages = rng.integers(0, 45, size=n_leads)
    scoring_dates = [c + pd.Timedelta(days=int(age)) for c, age in zip(created_dates, lead_ages)]

    # Contact & follow-up timestamps strictly at or before/after scoring_timestamp with realistic nulls.
    has_contact = rng.random(n_leads) > 0.12
    last_contact_dates: list[pd.Timestamp | pd.NaT] = []
    days_since_contact = np.full(n_leads, np.nan)
    for i in range(n_leads):
        if has_contact[i]:
            gap = int(rng.integers(0, max(1, int(lead_ages[i]) + 1)))
            gap = min(gap, 30)
            days_since_contact[i] = gap
            last_contact_dates.append(scoring_dates[i] - pd.Timedelta(days=gap))
        else:
            last_contact_dates.append(pd.NaT)

    has_follow_up = rng.random(n_leads) > 0.18
    next_follow_up_dates: list[pd.Timestamp | pd.NaT] = []
    days_to_follow_up = np.full(n_leads, np.nan)
    for i in range(n_leads):
        if has_follow_up[i]:
            ahead = int(rng.integers(0, 21))
            days_to_follow_up[i] = ahead
            next_follow_up_dates.append(scoring_dates[i] + pd.Timedelta(days=ahead))
        else:
            next_follow_up_dates.append(pd.NaT)

    # Budget ranges aligned with vehicle model price bands, with ~15% missing values.
    budget_min = np.full(n_leads, np.nan)
    budget_max = np.full(n_leads, np.nan)
    budget_present = rng.random(n_leads) > 0.15
    for i in range(n_leads):
        if budget_present[i]:
            low, high = MODEL_PRICE_BANDS[int(model_ids[i])]
            b_min = round(float(rng.uniform(low * 0.72, high * 0.92)), -6)
            span = round(float(rng.uniform(50_000_000, 320_000_000)), -6)
            budget_min[i] = max(250_000_000.0, b_min)
            budget_max[i] = budget_min[i] + span

    # Pre-scoring engagement counters (occurred at or before scoring_timestamp).
    test_drive_count = rng.choice([0, 1, 2], size=n_leads, p=[0.66, 0.28, 0.06])
    quotation_count = rng.choice([0, 1, 2, 3], size=n_leads, p=[0.52, 0.30, 0.13, 0.05])

    # Latent conversion score driven strictly by pre-scoring signals + noise.
    logits = np.zeros(n_leads, dtype=float)
    for i in range(n_leads):
        score = SOURCE_LOGIT_BONUS[str(sources[i])] + MODEL_LOGIT_BONUS[int(model_ids[i])]
        if test_drive_count[i] > 0:
            score += 1.05 + 0.15 * min(int(test_drive_count[i]) - 1, 2)
        if quotation_count[i] > 0:
            score += 0.90 + 0.15 * min(int(quotation_count[i]) - 1, 2)
        if not np.isnan(days_since_contact[i]):
            score += 0.55 if days_since_contact[i] <= 7 else (0.20 if days_since_contact[i] <= 14 else -0.35)
        else:
            score -= 0.45
        if not np.isnan(days_to_follow_up[i]) and days_to_follow_up[i] <= 7:
            score += 0.35
        if budget_present[i]:
            ratio = budget_min[i] / budget_max[i]
            score += 0.25 + 0.30 * ratio
        else:
            score -= 0.25
        if lead_ages[i] > 30:
            score -= 0.25
        logits[i] = score

    # Calibrate latent log-odds + realistic noise so high-signal leads convert more often
    # without becoming deterministic, while keeping exact target_converted count (20% mock rate).
    noisy_scores = logits + rng.normal(0.0, 1.25, size=n_leads)
    top_indices = np.argsort(noisy_scores)[-target_converted:]
    converted_indices = set(top_indices.tolist())

    leads_df = pd.DataFrame(
        {
            "lead_id": lead_ids,
            "customer_id": customer_ids,
            "assigned_sales_staff_id": assigned_staff,
            "source": sources,
            "interested_model_id": model_ids,
            "budget_min": budget_min,
            "budget_max": budget_max,
            "test_drive_count": test_drive_count,
            "quotation_count": quotation_count,
            "last_contact_date": [d.strftime("%Y-%m-%d") if pd.notna(d) else "" for d in last_contact_dates],
            "next_follow_up_date": [d.strftime("%Y-%m-%d") if pd.notna(d) else "" for d in next_follow_up_dates],
            "created_at": [d.strftime("%Y-%m-%d") for d in created_dates],
            "scoring_timestamp": [d.strftime("%Y-%m-%d") for d in scoring_dates],
            "updated_at": [d.strftime("%Y-%m-%d") for d in scoring_dates],
        }
    )

    contract_rows = []
    contract_seq = 1
    signed_statuses = ("FULLY_PAID", "DISBURSED", "DEPOSITED", "CANCELLED")
    signed_status_probs = (0.55, 0.25, 0.14, 0.06)

    for idx in sorted(converted_indices):
        low, high = MODEL_PRICE_BANDS[int(model_ids[idx])]
        total_price = int(round(float(rng.uniform(low, high)), -6))
        status = str(rng.choice(signed_statuses, p=signed_status_probs))
        paid_amount = total_price if status in {"FULLY_PAID", "DISBURSED"} else int(total_price * 0.2)
        created_contract = scoring_dates[idx] + pd.Timedelta(days=int(rng.integers(1, 10)))
        signed_contract = created_contract + pd.Timedelta(days=int(rng.integers(0, 6)))
        contract_rows.append(
            {
                "lead_id": int(lead_ids[idx]),
                "contract_id": str(uuid.UUID(int=int(rng.integers(0, 2**63)) | ((contract_seq + 5000) << 64))),
                "contract_number": f"CT-{contract_seq:05d}",
                "customer_id": customer_ids[idx],
                "vin": f"VIN{contract_seq:06d}A",
                "sales_staff_id": assigned_staff[idx],
                "total_price": total_price,
                "paid_amount": paid_amount,
                "contract_status": status,
                "created_at": created_contract.strftime("%Y-%m-%d"),
                "signed_at": signed_contract.strftime("%Y-%m-%d"),
            }
        )
        contract_seq += 1

    # Add unsigned DRAFT contracts for non-converted leads to verify signed_at rule.
    non_converted_pool = [i for i in range(n_leads) if i not in converted_indices]
    draft_indices = rng.choice(non_converted_pool, size=min(n_draft_unsigned_contracts, len(non_converted_pool)), replace=False)
    for idx in sorted(draft_indices.tolist()):
        low, high = MODEL_PRICE_BANDS[int(model_ids[idx])]
        total_price = int(round(float(rng.uniform(low, high)), -6))
        created_contract = scoring_dates[idx] + pd.Timedelta(days=int(rng.integers(1, 10)))
        contract_rows.append(
            {
                "lead_id": int(lead_ids[idx]),
                "contract_id": str(uuid.UUID(int=int(rng.integers(0, 2**63)) | ((contract_seq + 5000) << 64))),
                "contract_number": f"CT-{contract_seq:05d}",
                "customer_id": customer_ids[idx],
                "vin": f"VIN{contract_seq:06d}A",
                "sales_staff_id": assigned_staff[idx],
                "total_price": total_price,
                "paid_amount": 0,
                "contract_status": "DRAFT",
                "created_at": created_contract.strftime("%Y-%m-%d"),
                "signed_at": "",
            }
        )
        contract_seq += 1

    contracts_df = pd.DataFrame(contract_rows)
    return leads_df, contracts_df


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    leads_df, contracts_df = generate_mock_datasets()
    leads_path = DATA_DIR / "mock_leads.csv"
    contracts_path = DATA_DIR / "mock_sales_contracts.csv"
    leads_df.to_csv(leads_path, index=False)
    contracts_df.to_csv(contracts_path, index=False)
    signed_count = int(contracts_df["signed_at"].astype(str).str.strip().ne("").sum())
    print(f"Saved {len(leads_df)} leads to {leads_path}")
    print(f"Saved {len(contracts_df)} contracts ({signed_count} signed) to {contracts_path}")


if __name__ == "__main__":
    main()
