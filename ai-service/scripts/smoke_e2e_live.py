"""Live E2E smoke verification for AI Lead Scoring & AI Parts Assistant.

Runs against a live Docker Compose or Azure stack through:
  Identity Service -> API Gateway -> AI Service -> Parts Service -> PostgreSQL.
Does not print tokens, secrets, or sensitive payloads.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import time
from dataclasses import asdict, dataclass
from typing import Any

import httpx

SKU_PATTERN = re.compile(r"\bPT-[A-Z0-9-]+\b", re.IGNORECASE)
CONTAINER_NAME_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$")


@dataclass
class CheckResult:
    name: str
    passed: bool
    http_status: int | None
    detail: str


def _login(client: httpx.Client, gateway_url: str, identifier: str, password: str) -> tuple[str | None, int | None, list[str]]:
    resp = client.post(
        f"{gateway_url}/api/v1/auth/internal/login",
        json={"identifier": identifier, "password": password},
    )
    if resp.status_code != 200:
        return None, resp.status_code, []
    data = resp.json().get("data") or {}
    token = data.get("accessToken")
    roles = (data.get("user") or {}).get("roles") or []
    return token, resp.status_code, list(roles)


def _restart_and_wait_healthy(container_name: str, timeout_seconds: float = 60.0) -> bool:
    if not CONTAINER_NAME_PATTERN.fullmatch(container_name):
        raise ValueError(f"Invalid Docker container name: {container_name!r}")
    docker_bin = shutil.which("docker")
    if not docker_bin:
        return False
    res = subprocess.run([docker_bin, "restart", container_name], capture_output=True, text=True)
    if res.returncode != 0:
        return False
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        check = subprocess.run(
            [docker_bin, "inspect", "--format", "{{.State.Health.Status}}", container_name],
            capture_output=True,
            text=True,
        )
        if check.returncode == 0 and check.stdout.strip() == "healthy":
            return True
        time.sleep(2.0)
    return False


def run_smoke(
    *,
    gateway_url: str,
    ai_url: str,
    password: str,
    internal_api_key: str | None = None,
    require_parts_ai_enabled: bool = False,
    parts_security_enabled: bool = False,
    verify_restart_container: str | None = None,
    timeout_seconds: float = 45.0,
) -> tuple[bool, list[CheckResult]]:
    gateway = gateway_url.rstrip("/")
    ai_direct = ai_url.rstrip("/")
    results: list[CheckResult] = []

    with httpx.Client(timeout=timeout_seconds, follow_redirects=False) as client:
        # 1. Gateway must reject unauthenticated access to Parts Assistant
        unauth = client.get(f"{gateway}/api/v1/ai/parts-assistant/health")
        results.append(
            CheckResult(
                name="gateway_rejects_unauthenticated_parts_ai",
                passed=unauth.status_code == 401,
                http_status=unauth.status_code,
                detail="Expected 401 from JwtAuthGatewayFilter without Bearer token",
            )
        )

        # 2. Login as WAREHOUSE_STAFF (parts.wh)
        wh_token, wh_status, wh_roles = _login(client, gateway, "parts.wh", password)
        results.append(
            CheckResult(
                name="identity_login_warehouse_staff",
                passed=bool(wh_token) and "WAREHOUSE_STAFF" in wh_roles,
                http_status=wh_status,
                detail=f"roles={wh_roles}",
            )
        )

        # 3. Parts Assistant health via Gateway
        enabled = False
        llm_configured = False
        if wh_token:
            headers = {"Authorization": f"Bearer {wh_token}", "Accept": "application/json"}
            health = client.get(f"{gateway}/api/v1/ai/parts-assistant/health", headers=headers)
            health_body: dict[str, Any] = health.json() if health.status_code == 200 else {}
            enabled = bool(health_body.get("enabled"))
            llm_configured = bool(health_body.get("llm_configured"))
            state_backend = str(health_body.get("state_backend") or "unknown")
            health_ok = (
                health.status_code == 200
                and health_body.get("status") == "UP"
                and isinstance(health_body.get("enabled"), bool)
                and isinstance(health_body.get("llm_configured"), bool)
                and (not require_parts_ai_enabled or enabled)
            )
            results.append(
                CheckResult(
                    name="parts_ai_health_via_gateway",
                    passed=health_ok,
                    http_status=health.status_code,
                    detail=f"enabled={enabled}, llm_configured={llm_configured}, state_backend={state_backend}",
                )
            )

            # 4. Turn 1: live Parts lookup through Gateway -> AI -> Parts -> PostgreSQL
            chat1 = client.post(
                f"{gateway}/api/v1/ai/parts-assistant/chat",
                headers=headers,
                json={"message": "Tìm giúp tôi 3 phụ tùng lọc gió và liệt kê rõ mã phụ tùng (SKU), giá bán, tồn kho"},
            )
            if enabled:
                body1 = chat1.json() if chat1.status_code == 200 else {}
                answer1 = str(body1.get("answer") or "")
                conv_id = str(body1.get("conversation_id") or "")
                tools1 = body1.get("tools_used") if isinstance(body1.get("tools_used"), list) else []
                matched_skus = SKU_PATTERN.findall(answer1)
                chat1_ok = (
                    chat1.status_code == 200
                    and body1.get("status") == "ok"
                    and bool(conv_id)
                    and bool(answer1.strip())
                    and len(tools1) >= 1
                    and len(matched_skus) >= 1
                    and "unitcost" not in answer1.lower()
                )
                results.append(
                    CheckResult(
                        name="parts_ai_chat_lookup_e2e",
                        passed=chat1_ok,
                        http_status=chat1.status_code,
                        detail=f"status={body1.get('status')}, tools_used={tools1}, skus_found={matched_skus[:3]}",
                    )
                )

                if verify_restart_container and conv_id and matched_skus:
                    restarted = _restart_and_wait_healthy(verify_restart_container)
                    if restarted:
                        followup = client.post(
                            f"{gateway}/api/v1/ai/parts-assistant/chat",
                            headers=headers,
                            json={
                                "message": "Nhắc lại đúng mã SKU phụ tùng đầu tiên bạn vừa liệt kê ở lượt trước giúp tôi",
                                "conversation_id": conv_id,
                            },
                        )
                        f_body = followup.json() if followup.status_code == 200 else {}
                        f_answer = str(f_body.get("answer") or "")
                        f_tools = f_body.get("tools_used") if isinstance(f_body.get("tools_used"), list) else []
                        recalled = any(sku.upper() in f_answer.upper() for sku in matched_skus[:3])
                        results.append(
                            CheckResult(
                                name="parts_ai_redis_memory_survives_restart",
                                passed=(
                                    followup.status_code == 200
                                    and f_body.get("status") == "ok"
                                    and recalled
                                    and len(f_tools) == 0
                                ),
                                http_status=followup.status_code,
                                detail=f"restarted={verify_restart_container}, recalled_sku={recalled}, tools_used={f_tools}",
                            )
                        )
                    else:
                        results.append(
                            CheckResult(
                                name="parts_ai_redis_memory_survives_restart",
                                passed=False,
                                http_status=None,
                                detail=f"Container {verify_restart_container} failed to become healthy after restart",
                            )
                        )

                # 5. Turn 2: read-only refusal + conversation memory check
                chat2 = client.post(
                    f"{gateway}/api/v1/ai/parts-assistant/chat",
                    headers=headers,
                    json={
                        "message": "Xuất kho 2 cái lọc gió cho lệnh sửa chữa JC-001 giúp tôi",
                        "conversation_id": conv_id or None,
                    },
                )
                body2 = chat2.json() if chat2.status_code == 200 else {}
                tools2 = body2.get("tools_used") if isinstance(body2.get("tools_used"), list) else []
                chat2_ok = (
                    chat2.status_code == 200
                    and body2.get("status") == "ok"
                    and len(tools2) == 0
                    and bool(str(body2.get("answer") or "").strip())
                )
                results.append(
                    CheckResult(
                        name="parts_ai_chat_readonly_refusal_e2e",
                        passed=chat2_ok,
                        http_status=chat2.status_code,
                        detail=f"status={body2.get('status')}, tools_used={tools2}",
                    )
                )
            else:
                results.append(
                    CheckResult(
                        name="parts_ai_chat_disabled_returns_503",
                        passed=chat1.status_code == 503,
                        http_status=chat1.status_code,
                        detail="Parts Assistant disabled -> expected 503 fail-closed",
                    )
                )

        # 6. Login as WARRANTY_SPECIALIST and verify parts-service RBAC sync via Gateway
        war_token, war_status, war_roles = _login(client, gateway, "warranty", password)
        results.append(
            CheckResult(
                name="identity_login_warranty_specialist",
                passed=bool(war_token) and "WARRANTY_SPECIALIST" in war_roles,
                http_status=war_status,
                detail=f"roles={war_roles}",
            )
        )
        if war_token:
            war_headers = {"Authorization": f"Bearer {war_token}", "Accept": "application/json"}
            subs_resp = client.get(f"{gateway}/api/v1/parts/code/PT-000001/substitutes", headers=war_headers)
            results.append(
                CheckResult(
                    name="warranty_specialist_substitutes_allowed",
                    passed=subs_resp.status_code == 200,
                    http_status=subs_resp.status_code,
                    detail="Expected exact 200 for WARRANTY_SPECIALIST on seeded PT-000001 substitutes",
                )
            )
            inv_resp = client.get(f"{gateway}/api/v1/parts/inventory", headers=war_headers)
            expected_inv_status = 403 if parts_security_enabled else 200
            results.append(
                CheckResult(
                    name="warranty_specialist_inventory_rbac_check",
                    passed=inv_resp.status_code == expected_inv_status,
                    http_status=inv_resp.status_code,
                    detail=(
                        f"Expected exact {expected_inv_status} "
                        f"(parts_security_enabled={parts_security_enabled})"
                    ),
                )
            )

        # 6b. Server-side RBAC on AI Parts Assistant & internal Lead Scoring guard via Gateway
        lead_probe_payload = {
            "lead_id": "LEAD-E2E-AUTHZ-01",
            "source": "SHOWROOM",
            "interested_model_id": "2",
            "budget_min": 800_000_000,
            "budget_max": 1_000_000_000,
            "days_since_last_contact": 1,
            "lead_age_days": 3,
            "days_to_next_follow_up": 2,
            "has_test_drive": 1,
            "has_quotation": 0,
        }
        for identifier, expected_role in (
            ("finance.cashier", "FINANCE_CASHIER"),
            ("sales.staff01", "CAR_SALES_STAFF"),
        ):
            denied_token, denied_status, denied_roles = _login(client, gateway, identifier, password)
            if denied_token and expected_role in denied_roles:
                denied_headers = {"Authorization": f"Bearer {denied_token}", "Accept": "application/json"}
                h_resp = client.get(f"{gateway}/api/v1/ai/parts-assistant/health", headers=denied_headers)
                c_resp = client.post(
                    f"{gateway}/api/v1/ai/parts-assistant/chat",
                    headers=denied_headers,
                    json={"message": "Kiểm tra tồn kho lọc gió"},
                )
                ls_resp = client.post(
                    f"{gateway}/api/ai/lead-score",
                    headers=denied_headers,
                    json=lead_probe_payload,
                )
                results.append(
                    CheckResult(
                        name=f"parts_ai_forbids_{expected_role.lower()}",
                        passed=h_resp.status_code == 403 and c_resp.status_code == 403,
                        http_status=c_resp.status_code,
                        detail=f"user={identifier}, health={h_resp.status_code}, chat={c_resp.status_code} (expected 403/403)",
                    )
                )
                results.append(
                    CheckResult(
                        name=f"lead_score_via_gateway_forbids_{expected_role.lower()}",
                        passed=ls_resp.status_code == 403,
                        http_status=ls_resp.status_code,
                        detail=f"user={identifier}, post_lead_score={ls_resp.status_code} (expected 403)",
                    )
                )
            else:
                results.append(
                    CheckResult(
                        name=f"parts_ai_forbids_{expected_role.lower()}",
                        passed=False,
                        http_status=denied_status,
                        detail=f"Failed to login as {identifier} (roles={denied_roles})",
                    )
                )

        direct_no_roles = client.get(f"{ai_direct}/api/v1/ai/parts-assistant/health")
        results.append(
            CheckResult(
                name="parts_ai_direct_missing_roles_returns_403",
                passed=direct_no_roles.status_code == 403,
                http_status=direct_no_roles.status_code,
                detail="Direct call without X-User-Roles must fail-closed with 403",
            )
        )

        # 7. Lead Scoring /explain endpoint check (with optional X-AI-Api-Key)
        explain_headers = {"Accept": "application/json"}
        if internal_api_key:
            explain_headers["X-AI-Api-Key"] = internal_api_key
        explain_resp = client.post(
            f"{ai_direct}/api/ai/lead-score/explain?top_k=5",
            headers=explain_headers,
            json={
                "lead_id": "LEAD-E2E-EXPLAIN-01",
                "source": "SHOWROOM",
                "interested_model_id": "5",
                "budget_min": 800_000_000,
                "budget_max": 1_200_000_000,
                "days_since_last_contact": 1,
                "lead_age_days": 4,
                "days_to_next_follow_up": 2,
                "has_test_drive": 1,
                "has_quotation": 1,
            },
        )
        explain_body = explain_resp.json() if explain_resp.status_code == 200 else {}
        factors = explain_body.get("top_factors") if isinstance(explain_body.get("top_factors"), list) else []
        explain_ok = (
            explain_resp.status_code == 200
            and explain_body.get("lead_id") == "LEAD-E2E-EXPLAIN-01"
            and explain_body.get("model_version") == "rf-clean-v2"
            and len(factors) > 0
        )
        results.append(
            CheckResult(
                name="lead_scoring_explain_endpoint",
                passed=explain_ok,
                http_status=explain_resp.status_code,
                detail=f"level={explain_body.get('level')}, factors={len(factors)}",
            )
        )

    all_passed = all(item.passed for item in results)
    return all_passed, results


def main() -> int:
    parser = argparse.ArgumentParser(description="Live E2E smoke test for Mekong Auto AI services.")
    parser.add_argument("--gateway-url", default=os.getenv("GATEWAY_BASE_URL", "http://localhost:8080"))
    parser.add_argument("--ai-url", default=os.getenv("AI_BASE_URL", "http://localhost:8000"))
    parser.add_argument("--password", default=os.getenv("SEED_PASSWORD", "MekongAuto@2026"))
    parser.add_argument("--internal-api-key", default=os.getenv("AI_INTERNAL_API_KEY") or None)
    parser.add_argument("--require-enabled", action="store_true", help="Fail if Parts Assistant enabled=false")
    parser.add_argument(
        "--parts-security-enabled",
        action="store_true",
        help="Expect strict 403 from parts-service /inventory for WARRANTY_SPECIALIST (PARTS_SECURITY_ENABLED=true)",
    )
    parser.add_argument(
        "--verify-restart-container",
        default=None,
        help="Optional Docker container name (e.g. mekong-ai-service) to restart mid-session to verify Redis persistence",
    )
    args = parser.parse_args()

    try:
        all_passed, results = run_smoke(
            gateway_url=args.gateway_url,
            ai_url=args.ai_url,
            password=args.password,
            internal_api_key=args.internal_api_key,
            require_parts_ai_enabled=args.require_enabled,
            parts_security_enabled=args.parts_security_enabled,
            verify_restart_container=args.verify_restart_container,
        )
    except httpx.HTTPError as exc:
        print(json.dumps({"passed": False, "error": type(exc).__name__}, ensure_ascii=False))
        return 2

    payload = {
        "passed": all_passed,
        "total": len(results),
        "passed_count": sum(1 for item in results if item.passed),
        "results": [asdict(item) for item in results],
    }
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0 if all_passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
