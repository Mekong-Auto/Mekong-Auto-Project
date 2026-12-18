#!/usr/bin/env python3
"""Shared change-detection CLI for CI/CD workflows and local deploy scripts."""

from __future__ import annotations

import argparse
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest
from typing import Any
from unittest import mock

ALL_SERVICES: tuple[str, ...] = (
    "ai-service",
    "api-gateway",
    "identity-service",
    "parts-service",
    "sales-service",
    "vehicle-service",
    "workshop-service",
    "finance-service",
    "customer-portal",
    "staff-portal",
    "admin-portal",
    "mobile-web",
)

JAVA_DOCKER_SERVICES: tuple[str, ...] = (
    "api-gateway",
    "identity-service",
    "parts-service",
    "sales-service",
    "vehicle-service",
    "workshop-service",
    "finance-service",
)

ALL_MAVEN_MODULES: tuple[str, ...] = (
    "common-library",
    "api-gateway",
    "identity-service",
    "sales-service",
    "vehicle-service",
    "workshop-service",
    "parts-service",
    "finance-service",
)

BACKEND_NON_MAVEN_FILES: frozenset[str] = frozenset(
    {
        "Dockerfile",
        ".dockerignore",
        "Dockerfile.dockerignore",
        "server.js",
        "overrides.json",
    }
)

ALL_HIBERNATE_SERVICES: tuple[str, ...] = (
    "identity-service",
    "sales-service",
    "vehicle-service",
    "workshop-service",
    "finance-service",
)

DOCKER_CI_DEFINITIONS: dict[str, dict[str, str]] = {
    "ai-service": {
        "service": "ai-service",
        "context": "./ai-service",
        "dockerfile": "./ai-service/Dockerfile",
        "build_args": "",
    },
    "api-gateway": {
        "service": "api-gateway",
        "context": "./backend",
        "dockerfile": "./backend/api-gateway/Dockerfile",
        "build_args": "",
    },
    "identity-service": {
        "service": "identity-service",
        "context": "./backend",
        "dockerfile": "./backend/identity-service/Dockerfile",
        "build_args": "",
    },
    "parts-service": {
        "service": "parts-service",
        "context": "./backend",
        "dockerfile": "./backend/parts-service/Dockerfile",
        "build_args": "",
    },
    "sales-service": {
        "service": "sales-service",
        "context": "./backend",
        "dockerfile": "./backend/sales-service/Dockerfile",
        "build_args": "",
    },
    "vehicle-service": {
        "service": "vehicle-service",
        "context": "./backend",
        "dockerfile": "./backend/vehicle-service/Dockerfile",
        "build_args": "",
    },
    "workshop-service": {
        "service": "workshop-service",
        "context": "./backend",
        "dockerfile": "./backend/workshop-service/Dockerfile",
        "build_args": "",
    },
    "finance-service": {
        "service": "finance-service",
        "context": "./backend",
        "dockerfile": "./backend/finance-service/Dockerfile",
        "build_args": "",
    },
    "customer-portal": {
        "service": "customer-portal",
        "context": "./frontend",
        "dockerfile": "./frontend/Dockerfile",
        "build_args": "PORTAL_APP=customer-portal",
    },
    "staff-portal": {
        "service": "staff-portal",
        "context": "./frontend",
        "dockerfile": "./frontend/Dockerfile",
        "build_args": "PORTAL_APP=staff-portal",
    },
    "admin-portal": {
        "service": "admin-portal",
        "context": "./frontend",
        "dockerfile": "./frontend/Dockerfile",
        "build_args": "PORTAL_APP=admin-portal",
    },
    "mobile-web": {
        "service": "mobile-web",
        "context": "./mobile-app",
        "dockerfile": "./devops/docker/mobile-web.server.Dockerfile",
        "build_args": "",
    },
}

DOCKER_CI_SERVER_FRONTEND: dict[str, str] = {
    "service": "customer-portal-server",
    "context": "./frontend",
    "dockerfile": "./devops/docker/frontend.server.Dockerfile",
    "build_args": "PORTAL_APP=customer-portal",
}

CD_DEFINITIONS: dict[str, dict[str, str]] = {
    "ai-service": {
        "service": "ai-service",
        "context": "./ai-service",
        "dockerfile": "./ai-service/Dockerfile",
        "build_args": "",
    },
    "api-gateway": {
        "service": "api-gateway",
        "context": "./backend",
        "dockerfile": "./backend/api-gateway/Dockerfile",
        "build_args": "",
    },
    "identity-service": {
        "service": "identity-service",
        "context": "./backend",
        "dockerfile": "./backend/identity-service/Dockerfile",
        "build_args": "",
    },
    "parts-service": {
        "service": "parts-service",
        "context": "./backend",
        "dockerfile": "./backend/parts-service/Dockerfile",
        "build_args": "",
    },
    "sales-service": {
        "service": "sales-service",
        "context": "./backend",
        "dockerfile": "./backend/sales-service/Dockerfile",
        "build_args": "",
    },
    "vehicle-service": {
        "service": "vehicle-service",
        "context": "./backend",
        "dockerfile": "./backend/vehicle-service/Dockerfile",
        "build_args": "",
    },
    "workshop-service": {
        "service": "workshop-service",
        "context": "./backend",
        "dockerfile": "./backend/workshop-service/Dockerfile",
        "build_args": "",
    },
    "finance-service": {
        "service": "finance-service",
        "context": "./backend",
        "dockerfile": "./backend/finance-service/Dockerfile",
        "build_args": "",
    },
    "customer-portal": {
        "service": "customer-portal",
        "context": "./frontend",
        "dockerfile": "./devops/docker/frontend.server.Dockerfile",
        "build_args": "\n".join(
            [
                "PORTAL_APP=customer-portal",
                "VITE_AUTH_API_URL=https://mekongauto3s.id.vn",
                "VITE_SALES_API_URL=https://mekongauto3s.id.vn",
                "VITE_VEHICLE_API_URL=https://mekongauto3s.id.vn",
                "VITE_WORKSHOP_API_URL=https://mekongauto3s.id.vn",
                "VITE_PARTS_API_URL=https://mekongauto3s.id.vn",
                "VITE_FINANCE_API_URL=https://mekongauto3s.id.vn",
                "VITE_WS_URL=wss://mekongauto3s.id.vn",
                "VITE_CUSTOMER_PORTAL_URL=https://mekongauto3s.id.vn",
                "VITE_STAFF_PORTAL_URL=https://staff.mekongauto3s.id.vn",
                "VITE_ADMIN_PORTAL_URL=https://admin.mekongauto3s.id.vn",
            ]
        ),
    },
    "staff-portal": {
        "service": "staff-portal",
        "context": "./frontend",
        "dockerfile": "./devops/docker/frontend.server.Dockerfile",
        "build_args": "\n".join(
            [
                "PORTAL_APP=staff-portal",
                "VITE_AUTH_API_URL=https://staff.mekongauto3s.id.vn",
                "VITE_SALES_API_URL=https://staff.mekongauto3s.id.vn",
                "VITE_VEHICLE_API_URL=https://staff.mekongauto3s.id.vn",
                "VITE_WORKSHOP_API_URL=https://staff.mekongauto3s.id.vn",
                "VITE_PARTS_API_URL=https://staff.mekongauto3s.id.vn",
                "VITE_FINANCE_API_URL=https://staff.mekongauto3s.id.vn",
                "VITE_WS_URL=wss://staff.mekongauto3s.id.vn",
                "VITE_CUSTOMER_PORTAL_URL=https://mekongauto3s.id.vn",
                "VITE_STAFF_PORTAL_URL=https://staff.mekongauto3s.id.vn",
                "VITE_ADMIN_PORTAL_URL=https://admin.mekongauto3s.id.vn",
            ]
        ),
    },
    "admin-portal": {
        "service": "admin-portal",
        "context": "./frontend",
        "dockerfile": "./devops/docker/frontend.server.Dockerfile",
        "build_args": "\n".join(
            [
                "PORTAL_APP=admin-portal",
                "VITE_AUTH_API_URL=https://admin.mekongauto3s.id.vn",
                "VITE_SALES_API_URL=https://admin.mekongauto3s.id.vn",
                "VITE_VEHICLE_API_URL=https://admin.mekongauto3s.id.vn",
                "VITE_WORKSHOP_API_URL=https://admin.mekongauto3s.id.vn",
                "VITE_PARTS_API_URL=https://admin.mekongauto3s.id.vn",
                "VITE_FINANCE_API_URL=https://admin.mekongauto3s.id.vn",
                "VITE_WS_URL=wss://admin.mekongauto3s.id.vn",
                "VITE_CUSTOMER_PORTAL_URL=https://mekongauto3s.id.vn",
                "VITE_STAFF_PORTAL_URL=https://staff.mekongauto3s.id.vn",
                "VITE_ADMIN_PORTAL_URL=https://admin.mekongauto3s.id.vn",
            ]
        ),
    },
    "mobile-web": {
        "service": "mobile-web",
        "context": "./mobile-app",
        "dockerfile": "./devops/docker/mobile-web.server.Dockerfile",
        "build_args": "\n".join(
            [
                "EXPO_PUBLIC_USE_MOCK_API=false",
                "EXPO_PUBLIC_USE_MOCK_SOCKET=false",
                "EXPO_PUBLIC_USE_WORKSHOP_INTAKE_API=true",
                "EXPO_PUBLIC_USE_WORKSHOP_TECH_API=true",
                "EXPO_PUBLIC_API_BASE_URL=https://app.mekongauto3s.id.vn/api/v1",
                "EXPO_PUBLIC_WORKSHOP_SERVICE_URL=https://app.mekongauto3s.id.vn/api/v1",
                "EXPO_PUBLIC_WS_URL=wss://app.mekongauto3s.id.vn/ws/service-progress",
                "EXPO_PUBLIC_WORKSHOP_ADVISOR_ID=11111111-1111-4111-8111-111111111106",
                "EXPO_PUBLIC_WORKSHOP_FOREMAN_ID=11111111-1111-4111-8111-111111111107",
                "EXPO_PUBLIC_WORKSHOP_TECHNICIAN_ID=11111111-1111-4111-8111-111111111108",
            ]
        ),
    },
}

ZERO_SHA = "0" * 40


def parse_bool(value: Any, default: bool = False) -> bool:
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    text = str(value).strip().lower()
    if text == "":
        return default
    if text in {"1", "true", "yes", "y", "on"}:
        return True
    if text in {"0", "false", "no", "n", "off"}:
        return False
    raise ValueError(f"Invalid boolean value: {value!r}")


def normalize_path(path: str) -> str:
    norm = path.strip().replace("\\", "/")
    while norm.startswith("./"):
        norm = norm[2:]
    return norm


def run_git(repo_root: pathlib.Path, args: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", "-C", str(repo_root), *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )


def detect_repo_root(explicit_root: str | None) -> pathlib.Path:
    if explicit_root:
        return pathlib.Path(explicit_root).resolve()
    res = subprocess.run(
        ["git", "rev-parse", "--show-toplevel"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if res.returncode == 0 and res.stdout.strip():
        return pathlib.Path(res.stdout.strip()).resolve()
    return pathlib.Path(".").resolve()


def git_commit_exists(repo_root: pathlib.Path, ref: str) -> bool:
    if not ref:
        return False
    res = run_git(repo_root, ["cat-file", "-e", f"{ref}^{{commit}}"])
    return res.returncode == 0


def git_rev_parse_commit(repo_root: pathlib.Path, ref: str) -> str | None:
    if not ref:
        return None
    res = run_git(repo_root, ["rev-parse", "--verify", f"{ref}^{{commit}}"])
    if res.returncode != 0:
        return None
    sha = res.stdout.strip()
    return sha or None


def git_diff_names(repo_root: pathlib.Path, base_ref: str, head_ref: str) -> list[str] | None:
    res = run_git(
        repo_root,
        ["-c", "core.quotePath=false", "diff", "--name-only", base_ref, head_ref],
    )
    if res.returncode != 0:
        return None
    return [normalize_path(line) for line in res.stdout.splitlines() if line.strip()]


def resolve_pr_changed_files(
    repo_root: pathlib.Path, base_ref: str, head_ref: str
) -> list[str] | None:
    if not base_ref:
        return None

    base_commit: str | None = None
    remote_base = f"origin/{base_ref}"
    if git_commit_exists(repo_root, remote_base):
        base_commit = remote_base
    elif git_commit_exists(repo_root, base_ref):
        base_commit = base_ref
    else:
        run_git(
            repo_root,
            ["fetch", "--no-tags", "origin", f"{base_ref}:refs/remotes/origin/{base_ref}"],
        )
        if git_commit_exists(repo_root, remote_base):
            base_commit = remote_base

    if not base_commit:
        return None

    merge_base_res = run_git(repo_root, ["merge-base", base_commit, head_ref])
    if merge_base_res.returncode != 0 or not merge_base_res.stdout.strip():
        return None

    merge_base_sha = merge_base_res.stdout.strip()
    return git_diff_names(repo_root, merge_base_sha, head_ref)


def resolve_push_changed_files(
    repo_root: pathlib.Path, before_sha: str, head_ref: str
) -> list[str] | None:
    if not before_sha or before_sha == ZERO_SHA:
        return None
    if not git_commit_exists(repo_root, before_sha):
        return None
    if not git_commit_exists(repo_root, head_ref):
        return None
    return git_diff_names(repo_root, before_sha, head_ref)


def resolve_dispatch_diff_files(
    repo_root: pathlib.Path, prev_sha: str, head_ref: str
) -> list[str] | None:
    if prev_sha and prev_sha != ZERO_SHA and git_commit_exists(repo_root, prev_sha):
        return git_diff_names(repo_root, prev_sha, head_ref)
    parent_ref = f"{head_ref}~1"
    if git_commit_exists(repo_root, parent_ref):
        return git_diff_names(repo_root, parent_ref, head_ref)
    return None


def resolve_changed_files_for_ci(
    mode: str,
    repo_root: pathlib.Path,
    event_name: str,
    base_ref: str,
    head_ref: str,
    before_sha: str,
    prev_sha: str,
    skip_build: bool,
    force_build_all: bool,
) -> list[str] | None:
    if event_name == "pull_request":
        return resolve_pr_changed_files(repo_root, base_ref, head_ref)
    if event_name == "push":
        return resolve_push_changed_files(repo_root, before_sha, head_ref)
    if event_name == "workflow_dispatch":
        if mode == "cd" and skip_build:
            return []
        if force_build_all:
            return None
        return resolve_dispatch_diff_files(repo_root, prev_sha, head_ref)
    if before_sha and before_sha != ZERO_SHA and git_commit_exists(repo_root, before_sha):
        return git_diff_names(repo_root, before_sha, head_ref)
    return None


def is_postgresql_non_upgrade(path: str) -> bool:
    return path.startswith("Data Mekong-Auto/postgresql/") and not path.startswith(
        "Data Mekong-Auto/postgresql/upgrades/"
    )


def classify_container_changes(
    changed_files: list[str], include_server_frontend_alias: bool
) -> tuple[set[str], bool, bool]:
    changed_names: set[str] = set()
    infra_changed = False
    sql_changed = False

    for raw in changed_files:
        f = normalize_path(raw)
        if not f:
            continue

        if f.startswith("ai-service/") and not f.endswith(".md"):
            changed_names.add("ai-service")
        elif f in ("backend/pom.xml", "backend/.dockerignore") or (
            f.startswith("backend/common-library/") and not f.endswith(".md")
        ):
            changed_names.update(JAVA_DOCKER_SERVICES)
        else:
            for java_svc in JAVA_DOCKER_SERVICES:
                if f.startswith(f"backend/{java_svc}/") and not f.endswith(".md"):
                    changed_names.add(java_svc)
                    break

        if f.startswith("frontend/") and not f.endswith(".md"):
            changed_names.update(("customer-portal", "staff-portal", "admin-portal"))
        elif f == "devops/docker/frontend.server.Dockerfile":
            if include_server_frontend_alias:
                changed_names.add("customer-portal-server")
            else:
                changed_names.update(("customer-portal", "staff-portal", "admin-portal"))
        elif (f.startswith("mobile-app/") and not f.endswith(".md")) or (
            f == "devops/docker/mobile-web.server.Dockerfile"
        ):
            changed_names.add("mobile-web")

        if f == "devops/docker/database-init.sh" or is_postgresql_non_upgrade(f):
            sql_changed = True

        if (
            f.startswith("devops/docker/")
            or f.startswith("devops/caddy/")
            or f.startswith("devops/mockoon/")
            or f.startswith("devops/monitoring/")
            or (f.startswith("devops/scripts/") and (f.endswith(".sh") or f.endswith(".py")))
            or is_postgresql_non_upgrade(f)
            or f == ".github/workflows/cd-deploy-dev.yml"
        ):
            infra_changed = True

    return changed_names, infra_changed, sql_changed


def evaluate_docker_ci(changed_files: list[str] | None) -> dict[str, Any]:
    if changed_files is None or any(
        normalize_path(f)
        in (".github/workflows/docker-ci.yml", "devops/scripts/detect-changed-services.py")
        for f in changed_files
    ):
        selected = [DOCKER_CI_DEFINITIONS[s] for s in ALL_SERVICES]
        if changed_files is not None and any(
            normalize_path(f) == "devops/docker/frontend.server.Dockerfile"
            for f in changed_files
        ):
            selected.append(DOCKER_CI_SERVER_FRONTEND)
    else:
        changed_names, _, _ = classify_container_changes(
            changed_files, include_server_frontend_alias=True
        )
        selected = [
            DOCKER_CI_DEFINITIONS[s] for s in ALL_SERVICES if s in changed_names
        ]
        if "customer-portal-server" in changed_names:
            selected.append(DOCKER_CI_SERVER_FRONTEND)

    return {
        "services_matrix": selected,
    }


def evaluate_cd(
    changed_files: list[str] | None,
    event_name: str,
    skip_build: bool,
    force_build_all: bool,
) -> dict[str, Any]:
    if event_name == "workflow_dispatch":
        should_deploy = True
        infra_changed = True
        if skip_build:
            changed_names: set[str] = set()
            sql_changed = False
        elif force_build_all or changed_files is None:
            changed_names = set(ALL_SERVICES)
            sql_changed = True
        else:
            changed_names, _, sql_changed = classify_container_changes(
                changed_files, include_server_frontend_alias=False
            )
    elif changed_files is None:
        changed_names = set(ALL_SERVICES)
        infra_changed = True
        sql_changed = True
        should_deploy = True
    else:
        changed_names, infra_changed, sql_changed = classify_container_changes(
            changed_files, include_server_frontend_alias=False
        )
        if any(
            normalize_path(f) == "devops/scripts/detect-changed-services.py"
            for f in changed_files
        ):
            infra_changed = True
        should_deploy = bool(changed_names) or infra_changed or sql_changed

    changed_service_names = [s for s in ALL_SERVICES if s in changed_names]
    unchanged_service_names = [s for s in ALL_SERVICES if s not in changed_names]
    changed_matrix = [CD_DEFINITIONS[s] for s in changed_service_names]

    return {
        "should_deploy": should_deploy,
        "changed_matrix": changed_matrix,
        "unchanged_services": unchanged_service_names,
        "infra_changed": infra_changed,
        "sql_changed": sql_changed,
        "changed_services": changed_service_names,
    }


def evaluate_local_deploy(
    repo_root: pathlib.Path,
    prev_sha: str,
    head_ref: str,
    force_build_all: bool,
) -> dict[str, Any]:
    if force_build_all:
        changed_names = set(ALL_SERVICES)
        infra_changed = True
        sql_changed = True
        should_deploy = True
        changed_files_count = 0
    else:
        head_sha = git_rev_parse_commit(repo_root, head_ref)
        prev_valid = bool(
            prev_sha and prev_sha != ZERO_SHA and git_commit_exists(repo_root, prev_sha)
        )
        if not prev_valid or not head_sha:
            changed_names = set(ALL_SERVICES)
            infra_changed = True
            sql_changed = True
            should_deploy = True
            changed_files_count = 0
        elif prev_sha == head_sha:
            changed_names = set()
            infra_changed = False
            sql_changed = False
            should_deploy = False
            changed_files_count = 0
        else:
            changed_files = git_diff_names(repo_root, prev_sha, head_sha)
            if changed_files is None:
                changed_names = set(ALL_SERVICES)
                infra_changed = True
                sql_changed = True
                should_deploy = True
                changed_files_count = 0
            else:
                changed_files_count = len(changed_files)
                changed_names, infra_changed, sql_changed = classify_container_changes(
                    changed_files, include_server_frontend_alias=False
                )
                should_deploy = bool(changed_names) or infra_changed or sql_changed

    changed_list = [s for s in ALL_SERVICES if s in changed_names]
    unchanged_list = [s for s in ALL_SERVICES if s not in changed_names]

    return {
        "changed_services": changed_list,
        "unchanged_services": unchanged_list,
        "infra_changed": infra_changed,
        "sql_changed": sql_changed,
        "should_deploy": should_deploy,
        "changed_files_count": changed_files_count,
    }


def evaluate_backend_ci(changed_files: list[str] | None) -> dict[str, Any]:
    if changed_files is None:
        return {
            "should_run": True,
            "run_all": True,
            "maven_modules": list(ALL_MAVEN_MODULES),
            "maven_args": "",
        }

    run_all = False
    picked: set[str] = set()

    for raw in changed_files:
        f = normalize_path(raw)
        if not f:
            continue
        if f in (
            "backend/pom.xml",
            ".github/workflows/backend-ci.yml",
            "devops/scripts/detect-changed-services.py",
            "devops/scripts/mvn-ci.sh",
        ):
            run_all = True
            break
        if f.startswith("backend/"):
            rest = f[len("backend/") :]
            if "/" not in rest:
                continue
            module, sub_path = rest.split("/", 1)
            if module not in ALL_MAVEN_MODULES:
                continue
            base_name = sub_path.rsplit("/", 1)[-1]
            if (
                sub_path in BACKEND_NON_MAVEN_FILES
                or base_name in BACKEND_NON_MAVEN_FILES
                or sub_path.endswith(".md")
            ):
                continue
            if module == "common-library":
                run_all = True
                break
            picked.add(module)

    if run_all:
        return {
            "should_run": True,
            "run_all": True,
            "maven_modules": list(ALL_MAVEN_MODULES),
            "maven_args": "",
        }

    modules = [m for m in ALL_MAVEN_MODULES if m in picked]
    if modules:
        return {
            "should_run": True,
            "run_all": False,
            "maven_modules": modules,
            "maven_args": f"-pl {','.join(modules)} -am",
        }

    return {
        "should_run": False,
        "run_all": False,
        "maven_modules": [],
        "maven_args": "",
    }


def evaluate_db_ci(
    changed_files: list[str] | None,
    event_name: str,
    validate_all: bool,
) -> dict[str, Any]:
    if event_name == "workflow_dispatch":
        selected = list(ALL_HIBERNATE_SERVICES) if validate_all else []
        return {"hibernate_services": selected}

    if changed_files is None:
        return {"hibernate_services": list(ALL_HIBERNATE_SERVICES)}

    picked: set[str] = set()
    for raw in changed_files:
        f = normalize_path(raw)
        if not f:
            continue
        if f.startswith("Data Mekong-Auto/postgresql/upgrades/"):
            continue

        if (
            f
            in (
                "devops/docker/database-init.sh",
                ".github/workflows/db-migration-ci.yml",
                "devops/scripts/detect-changed-services.py",
                "devops/scripts/mvn-ci.sh",
                "backend/pom.xml",
                "Data Mekong-Auto/postgresql/00_create_databases.sql",
            )
            or f.startswith("backend/common-library/")
        ):
            picked.update(ALL_HIBERNATE_SERVICES)

        if (
            f.startswith("backend/identity-service/src/main/")
            or f == "backend/identity-service/pom.xml"
            or f == "Data Mekong-Auto/postgresql/01_identity.sql"
            or (
                f.startswith("Data Mekong-Auto/postgresql/migrations/")
                and "identity" in f
            )
        ):
            picked.add("identity-service")

        if (
            f.startswith("backend/sales-service/src/main/")
            or f == "backend/sales-service/pom.xml"
            or f == "Data Mekong-Auto/postgresql/03_sales.sql"
            or (f.startswith("Data Mekong-Auto/postgresql/migrations/") and "sales" in f)
        ):
            picked.add("sales-service")

        if (
            f.startswith("backend/vehicle-service/src/main/")
            or f == "backend/vehicle-service/pom.xml"
            or f == "Data Mekong-Auto/postgresql/02_vehicle.sql"
            or (
                f.startswith("Data Mekong-Auto/postgresql/migrations/")
                and "vehicle" in f
                and "workshop" not in f
            )
        ):
            picked.add("vehicle-service")

        if (
            f.startswith("backend/workshop-service/src/main/")
            or f == "backend/workshop-service/pom.xml"
            or f == "Data Mekong-Auto/postgresql/04_workshop.sql"
            or f.startswith("Data Mekong-Auto/postgresql/workshop_")
            or (
                f.startswith("Data Mekong-Auto/postgresql/migrations/")
                and "workshop" in f
            )
        ):
            picked.add("workshop-service")

        if (
            f.startswith("backend/finance-service/src/main/")
            or f == "backend/finance-service/pom.xml"
            or f == "Data Mekong-Auto/postgresql/06_finance.sql"
            or (
                f.startswith("Data Mekong-Auto/postgresql/migrations/")
                and "finance" in f
            )
        ):
            picked.add("finance-service")

    selected = [svc for svc in ALL_HIBERNATE_SERVICES if svc in picked]
    return {"hibernate_services": selected}


def evaluate_frontend_ci(changed_files: list[str] | None) -> dict[str, Any]:
    if changed_files is None or any(
        normalize_path(f)
        in (".github/workflows/frontend-ci.yml", "devops/scripts/detect-changed-services.py")
        for f in changed_files
    ):
        return {"frontend": True, "mobile": True}

    frontend = False
    mobile = False
    for raw in changed_files:
        f = normalize_path(raw)
        if not f:
            continue
        if (
            f.startswith("frontend/")
            and f != "frontend/.dockerignore"
            and not f.endswith(".md")
        ):
            frontend = True
        if (
            f.startswith("mobile-app/")
            and f != "mobile-app/.dockerignore"
            and not f.endswith(".md")
        ):
            mobile = True

    return {"frontend": frontend, "mobile": mobile}


def format_github_outputs(mode: str, result: dict[str, Any]) -> dict[str, str]:
    if mode == "backend-ci":
        return {
            "should_run": "true" if result["should_run"] else "false",
            "run_all": "true" if result["run_all"] else "false",
            "maven_modules": json.dumps(result["maven_modules"], separators=(",", ":")),
            "maven_args": result["maven_args"],
        }
    if mode == "db-ci":
        return {
            "hibernate_services": json.dumps(
                result["hibernate_services"], separators=(",", ":")
            )
        }
    if mode == "frontend-ci":
        return {
            "frontend": "true" if result["frontend"] else "false",
            "mobile": "true" if result["mobile"] else "false",
        }
    if mode == "docker-ci":
        return {
            "services_matrix": json.dumps(
                result["services_matrix"], separators=(",", ":")
            )
        }
    if mode == "cd":
        return {
            "should_deploy": "true" if result["should_deploy"] else "false",
            "changed_matrix": json.dumps(result["changed_matrix"], separators=(",", ":")),
            "unchanged_services": " ".join(result["unchanged_services"]),
            "infra_changed": "true" if result["infra_changed"] else "false",
            "sql_changed": "true" if result["sql_changed"] else "false",
            "changed_services": " ".join(result["changed_services"]),
        }
    return {
        "changed_services": json.dumps(result["changed_services"], separators=(",", ":")),
        "unchanged_services": json.dumps(
            result["unchanged_services"], separators=(",", ":")
        ),
        "infra_changed": "true" if result["infra_changed"] else "false",
        "sql_changed": "true" if result["sql_changed"] else "false",
        "should_deploy": "true" if result["should_deploy"] else "false",
        "changed_files_count": str(result["changed_files_count"]),
    }


def write_github_outputs(path: str, outputs: dict[str, str]) -> None:
    if not path:
        return
    with open(path, "a", encoding="utf-8", newline="\n") as fh:
        for key, value in outputs.items():
            fh.write(f"{key}={value}\n")


def build_markdown_summary(mode: str, result: dict[str, Any]) -> str:
    if mode == "cd":
        changed = ", ".join(result["changed_services"]) or "none"
        unchanged = ", ".join(result["unchanged_services"]) or "none"
        lines = [
            "### Smart CD Change Detection",
            f"- Deploy required: **`{result['should_deploy']}`**",
            f"- Rebuild images ({len(result['changed_matrix'])}): `{changed}`",
            f"- Reuse `:develop` via manifest re-tag ({len(result['unchanged_services'])}): `{unchanged}`",
            f"- Infra changed: **`{result['infra_changed']}`**, SQL changed: **`{result['sql_changed']}`**",
        ]
        return "\n".join(lines) + "\n"
    if mode == "backend-ci":
        modules = ", ".join(result["maven_modules"]) or "none"
        lines = [
            "### Backend CI Change Detection",
            f"- Run Maven: **`{result['should_run']}`** (run_all=`{result['run_all']}`)",
            f"- Modules: `{modules}`",
            f"- Maven args: `{result['maven_args'] or 'all'}`",
        ]
        return "\n".join(lines) + "\n"
    if mode == "db-ci":
        services = ", ".join(result["hibernate_services"]) or "none"
        return (
            "### DB Migration & Hibernate Scope\n"
            f"- Hibernate `ddl-auto=validate` services: `{services}`\n"
        )
    if mode == "frontend-ci":
        return (
            "### Frontend & Mobile Scope\n"
            f"- Web frontend: **`{result['frontend']}`**, Mobile app: **`{result['mobile']}`**\n"
        )
    if mode == "docker-ci":
        services = ", ".join(s["service"] for s in result["services_matrix"]) or "none"
        return f"### Docker CI Matrix\n- Images to build: `{services}`\n"
    changed = ", ".join(result["changed_services"]) or "none"
    return (
        "### Local Deploy Plan\n"
        f"- Should deploy: **`{result['should_deploy']}`** (changed files: `{result['changed_files_count']}`)\n"
        f"- Rebuild services: `{changed}`\n"
        f"- Infra changed: **`{result['infra_changed']}`**, SQL changed: **`{result['sql_changed']}`**\n"
    )


def write_github_summary(path: str, summary_md: str) -> None:
    if not path:
        return
    with open(path, "a", encoding="utf-8", newline="\n") as fh:
        fh.write(summary_md)


def evaluate(
    mode: str,
    repo_root: pathlib.Path,
    event_name: str = "",
    base_ref: str = "",
    head_ref: str = "HEAD",
    before_sha: str = "",
    prev_sha: str = "",
    skip_build: bool = False,
    force_build_all: bool = False,
    validate_all: bool = True,
) -> dict[str, Any]:
    if mode == "local-deploy":
        return evaluate_local_deploy(repo_root, prev_sha, head_ref, force_build_all)

    if mode == "db-ci" and event_name == "workflow_dispatch":
        return evaluate_db_ci(None, event_name, validate_all)

    changed_files = resolve_changed_files_for_ci(
        mode=mode,
        repo_root=repo_root,
        event_name=event_name,
        base_ref=base_ref,
        head_ref=head_ref,
        before_sha=before_sha,
        prev_sha=prev_sha,
        skip_build=skip_build,
        force_build_all=force_build_all,
    )

    if mode == "backend-ci":
        return evaluate_backend_ci(changed_files)
    if mode == "db-ci":
        return evaluate_db_ci(changed_files, event_name, validate_all)
    if mode == "frontend-ci":
        return evaluate_frontend_ci(changed_files)
    if mode == "docker-ci":
        return evaluate_docker_ci(changed_files)
    if mode == "cd":
        return evaluate_cd(changed_files, event_name, skip_build, force_build_all)

    raise ValueError(f"Unsupported mode: {mode}")


class DetectChangedServicesSelfTest(unittest.TestCase):
    def test_all_six_modes_contract(self) -> None:
        self.assertEqual(
            set(format_github_outputs("backend-ci", evaluate_backend_ci(None)).keys()),
            {"should_run", "run_all", "maven_modules", "maven_args"},
        )
        self.assertEqual(
            set(format_github_outputs("db-ci", evaluate_db_ci(None, "push", True)).keys()),
            {"hibernate_services"},
        )
        self.assertEqual(
            set(format_github_outputs("frontend-ci", evaluate_frontend_ci(None)).keys()),
            {"frontend", "mobile"},
        )
        self.assertEqual(
            set(format_github_outputs("docker-ci", evaluate_docker_ci(None)).keys()),
            {"services_matrix"},
        )
        self.assertEqual(
            set(
                format_github_outputs(
                    "cd", evaluate_cd(None, "push", False, False)
                ).keys()
            ),
            {
                "should_deploy",
                "changed_matrix",
                "unchanged_services",
                "infra_changed",
                "sql_changed",
                "changed_services",
            },
        )
        local_res = evaluate_local_deploy(pathlib.Path("."), "", "HEAD", True)
        self.assertEqual(
            set(local_res.keys()),
            {
                "changed_services",
                "unchanged_services",
                "infra_changed",
                "sql_changed",
                "should_deploy",
                "changed_files_count",
            },
        )
        self.assertIsInstance(local_res["should_deploy"], bool)
        self.assertIsInstance(local_res["changed_files_count"], int)

    def test_backend_ci_rules(self) -> None:
        res_non_java = evaluate_backend_ci(
            [
                "backend/sales-service/Dockerfile",
                "backend/.dockerignore",
                "backend/sales-service/DOCKER.md",
                "backend/parts-service/server.js",
                "backend/parts-service/overrides.json",
            ]
        )
        self.assertFalse(res_non_java["should_run"])
        self.assertFalse(res_non_java["run_all"])
        self.assertEqual(res_non_java["maven_modules"], [])
        self.assertEqual(res_non_java["maven_args"], "")

        res_two = evaluate_backend_ci(
            [
                "backend/sales-service/src/main/java/App.java",
                "backend/parts-service/pom.xml",
                "backend/sales-service/Dockerfile",
            ]
        )
        self.assertTrue(res_two["should_run"])
        self.assertFalse(res_two["run_all"])
        self.assertEqual(res_two["maven_modules"], ["sales-service", "parts-service"])
        self.assertEqual(res_two["maven_args"], "-pl sales-service,parts-service -am")

        for full_trigger in (
            ["backend/pom.xml"],
            ["backend/common-library/src/main/java/Base.java"],
            [".github/workflows/backend-ci.yml"],
            ["devops/scripts/detect-changed-services.py"],
            ["devops/scripts/mvn-ci.sh"],
        ):
            res_full = evaluate_backend_ci(full_trigger)
            self.assertTrue(res_full["should_run"])
            self.assertTrue(res_full["run_all"])
            self.assertEqual(res_full["maven_modules"], list(ALL_MAVEN_MODULES))
            self.assertEqual(res_full["maven_args"], "")

    def test_db_ci_rules(self) -> None:
        self.assertEqual(
            evaluate_db_ci(
                ["Data Mekong-Auto/postgresql/upgrades/sales_v1_to_v2.sql"],
                "pull_request",
                True,
            )["hibernate_services"],
            [],
        )
        self.assertEqual(
            evaluate_db_ci(
                ["Data Mekong-Auto/postgresql/03_sales.sql"],
                "pull_request",
                True,
            )["hibernate_services"],
            ["sales-service"],
        )
        self.assertEqual(
            evaluate_db_ci(
                ["Data Mekong-Auto/postgresql/migrations/025_sales_ai_scoring_metadata.sql"],
                "pull_request",
                True,
            )["hibernate_services"],
            ["sales-service"],
        )
        self.assertEqual(
            evaluate_db_ci(
                ["Data Mekong-Auto/postgresql/migrations/039_vehicle_pdi_sync_guard.sql"],
                "pull_request",
                True,
            )["hibernate_services"],
            ["vehicle-service"],
        )
        self.assertEqual(
            evaluate_db_ci(
                ["Data Mekong-Auto/postgresql/migrations/029_finance_sales_receipts.sql"],
                "pull_request",
                True,
            )["hibernate_services"],
            ["sales-service", "finance-service"],
        )
        self.assertEqual(
            evaluate_db_ci(
                ["devops/docker/database-init.sh"],
                "pull_request",
                True,
            )["hibernate_services"],
            list(ALL_HIBERNATE_SERVICES),
        )
        self.assertEqual(
            evaluate_db_ci(
                ["devops/scripts/detect-changed-services.py"],
                "pull_request",
                True,
            )["hibernate_services"],
            list(ALL_HIBERNATE_SERVICES),
        )
        self.assertEqual(
            evaluate_db_ci(
                ["devops/scripts/mvn-ci.sh"],
                "pull_request",
                True,
            )["hibernate_services"],
            list(ALL_HIBERNATE_SERVICES),
        )
        self.assertEqual(
            evaluate_db_ci(None, "workflow_dispatch", False)["hibernate_services"],
            [],
        )
        self.assertEqual(
            evaluate_db_ci(None, "workflow_dispatch", True)["hibernate_services"],
            list(ALL_HIBERNATE_SERVICES),
        )

    def test_frontend_ci_rules(self) -> None:
        self.assertEqual(
            evaluate_frontend_ci(["mobile-app/.dockerignore", "frontend/README.md"]),
            {"frontend": False, "mobile": False},
        )
        self.assertEqual(
            evaluate_frontend_ci(["frontend/apps/staff-portal/src/App.tsx"]),
            {"frontend": True, "mobile": False},
        )
        self.assertEqual(
            evaluate_frontend_ci(["mobile-app/src/App.tsx"]),
            {"frontend": False, "mobile": True},
        )
        self.assertEqual(
            evaluate_frontend_ci(["devops/scripts/detect-changed-services.py"]),
            {"frontend": True, "mobile": True},
        )

    def test_docker_ci_rules(self) -> None:
        res_srv = evaluate_docker_ci(["devops/docker/frontend.server.Dockerfile"])
        self.assertEqual(
            [s["service"] for s in res_srv["services_matrix"]],
            ["customer-portal-server"],
        )
        self.assertEqual(
            res_srv["services_matrix"][0]["build_args"], "PORTAL_APP=customer-portal"
        )

        res_common = evaluate_docker_ci(["backend/common-library/src/main/java/Dto.java"])
        self.assertEqual(
            [s["service"] for s in res_common["services_matrix"]],
            list(JAVA_DOCKER_SERVICES),
        )

    def test_cd_rules(self) -> None:
        res_maint = evaluate_cd(
            ["devops/scripts/vm-maintenance.sh"], "push", False, False
        )
        self.assertTrue(res_maint["infra_changed"])
        self.assertTrue(res_maint["should_deploy"])
        self.assertFalse(res_maint["sql_changed"])
        self.assertEqual(res_maint["changed_services"], [])

        res_upg = evaluate_cd(
            ["Data Mekong-Auto/postgresql/upgrades/sales_v1_to_v2.sql"],
            "push",
            False,
            False,
        )
        self.assertFalse(res_upg["sql_changed"])
        self.assertFalse(res_upg["infra_changed"])
        self.assertFalse(res_upg["should_deploy"])

        res_skip = evaluate_cd(None, "workflow_dispatch", True, False)
        self.assertTrue(res_skip["should_deploy"])
        self.assertTrue(res_skip["infra_changed"])
        self.assertEqual(res_skip["changed_services"], [])
        self.assertEqual(res_skip["unchanged_services"], list(ALL_SERVICES))

        res_force = evaluate_cd(["ai-service/app/main.py"], "workflow_dispatch", False, True)
        self.assertEqual(res_force["changed_services"], list(ALL_SERVICES))
        self.assertEqual(res_force["unchanged_services"], [])

        res_no_force = evaluate_cd(
            ["ai-service/app/main.py"], "workflow_dispatch", False, False
        )
        self.assertEqual(res_no_force["changed_services"], ["ai-service"])
        self.assertIn("sales-service", res_no_force["unchanged_services"])

        full_cd = evaluate_cd(None, "push", False, False)
        by_name = {item["service"]: item for item in full_cd["changed_matrix"]}
        self.assertIn(
            "VITE_AUTH_API_URL=https://mekongauto3s.id.vn",
            by_name["customer-portal"]["build_args"],
        )
        self.assertIn(
            "VITE_AUTH_API_URL=https://staff.mekongauto3s.id.vn",
            by_name["staff-portal"]["build_args"],
        )
        self.assertIn(
            "VITE_ADMIN_PORTAL_URL=https://admin.mekongauto3s.id.vn",
            by_name["staff-portal"]["build_args"],
        )
        self.assertIn(
            "VITE_AUTH_API_URL=https://admin.mekongauto3s.id.vn",
            by_name["admin-portal"]["build_args"],
        )
        self.assertIn(
            "EXPO_PUBLIC_USE_MOCK_API=false",
            by_name["mobile-web"]["build_args"],
        )
        self.assertIn(
            "EXPO_PUBLIC_API_BASE_URL=https://app.mekongauto3s.id.vn/api/v1",
            by_name["mobile-web"]["build_args"],
        )

    def test_git_temp_repo_pr_push_dispatch_local_deploy(self) -> None:
        with tempfile.TemporaryDirectory(prefix="mekong-detect-test-") as tmp:
            repo = pathlib.Path(tmp)

            def git(*args: str) -> str:
                res = subprocess.run(
                    ["git", "-C", str(repo), *args],
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    check=True,
                )
                return res.stdout.strip()

            git("init", "-b", "develop")
            git("config", "user.name", "Test Engineer")
            git("config", "user.email", "test@example.com")

            (repo / "README.md").write_text("base\n", encoding="utf-8")
            git("add", "README.md")
            git("commit", "-m", "initial commit")
            base_sha = git("rev-parse", "HEAD")

            # Create feature branch and commit changes
            git("checkout", "-b", "feature/test-change")
            sales_file = repo / "backend" / "sales-service" / "src" / "main" / "App.java"
            sales_file.parent.mkdir(parents=True, exist_ok=True)
            sales_file.write_text("class App {}\n", encoding="utf-8")
            git("add", "backend/sales-service/src/main/App.java")
            git("commit", "-m", "update sales service")
            head_sha = git("rev-parse", "HEAD")

            # Advance develop with unrelated file to verify merge-base behavior
            git("checkout", "develop")
            (repo / "ai-service").mkdir(parents=True, exist_ok=True)
            (repo / "ai-service" / "main.py").write_text("print('hi')\n", encoding="utf-8")
            git("add", "ai-service/main.py")
            git("commit", "-m", "develop unrelated ai commit")

            # pull_request: merge-base isolates feature changes (only sales-service, not ai-service)
            pr_backend = evaluate(
                mode="backend-ci",
                repo_root=repo,
                event_name="pull_request",
                base_ref="develop",
                head_ref=head_sha,
            )
            self.assertEqual(pr_backend["maven_modules"], ["sales-service"])
            self.assertEqual(pr_backend["maven_args"], "-pl sales-service -am")

            # push with all-zero before_sha must safely fall back to full run
            push_zero = evaluate(
                mode="backend-ci",
                repo_root=repo,
                event_name="push",
                before_sha=ZERO_SHA,
                head_ref=head_sha,
            )
            self.assertTrue(push_zero["run_all"])
            self.assertEqual(push_zero["maven_modules"], list(ALL_MAVEN_MODULES))

            # push with valid before_sha diffs cleanly
            push_diff = evaluate(
                mode="backend-ci",
                repo_root=repo,
                event_name="push",
                before_sha=base_sha,
                head_ref=head_sha,
            )
            self.assertFalse(push_diff["run_all"])
            self.assertEqual(push_diff["maven_modules"], ["sales-service"])

            # workflow_dispatch on cd: force_build_all=true vs false differ genuinely
            cd_force_true = evaluate(
                mode="cd",
                repo_root=repo,
                event_name="workflow_dispatch",
                head_ref=head_sha,
                prev_sha=base_sha,
                force_build_all=True,
            )
            cd_force_false = evaluate(
                mode="cd",
                repo_root=repo,
                event_name="workflow_dispatch",
                head_ref=head_sha,
                prev_sha=base_sha,
                force_build_all=False,
            )
            self.assertEqual(cd_force_true["changed_services"], list(ALL_SERVICES))
            self.assertEqual(cd_force_false["changed_services"], ["sales-service"])

            # local-deploy: identical SHA returns should_deploy=False
            ld_same = evaluate(
                mode="local-deploy",
                repo_root=repo,
                prev_sha=head_sha,
                head_ref=head_sha,
                force_build_all=False,
            )
            self.assertFalse(ld_same["should_deploy"])
            self.assertEqual(ld_same["changed_files_count"], 0)

            # local-deploy: diff between base_sha and head_sha picks sales-service
            ld_diff = evaluate(
                mode="local-deploy",
                repo_root=repo,
                prev_sha=base_sha,
                head_ref=head_sha,
                force_build_all=False,
            )
            self.assertTrue(ld_diff["should_deploy"])
            self.assertEqual(ld_diff["changed_services"], ["sales-service"])
            self.assertEqual(ld_diff["changed_files_count"], 1)

    def test_head_ref_env_fallback_ignores_github_head_ref(self) -> None:
        with mock.patch.dict(
            os.environ,
            {
                "GITHUB_HEAD_REF": "feature/nonexistent-local-ref",
                "GITHUB_SHA": "abc1234",
            },
            clear=True,
        ):
            resolved = resolve_head_ref(None)
            self.assertEqual(resolved, "abc1234")

    def test_quote_path_false_passed_to_git_diff(self) -> None:
        fake_res = subprocess.CompletedProcess(
            args=["git"], returncode=0, stdout="backend/sales-service/pom.xml\n", stderr=""
        )
        with mock.patch("subprocess.run", return_value=fake_res) as mocked_run:
            files = git_diff_names(pathlib.Path("."), "aaa", "bbb")
            self.assertEqual(files, ["backend/sales-service/pom.xml"])
            cmd = mocked_run.call_args[0][0]
            self.assertIn("-c", cmd)
            self.assertIn("core.quotePath=false", cmd)

    def test_cli_json_and_github_output_files(self) -> None:
        with tempfile.TemporaryDirectory(prefix="mekong-cli-test-") as tmp:
            tmp_dir = pathlib.Path(tmp)
            gh_out = tmp_dir / "github_output.txt"
            gh_sum = tmp_dir / "github_summary.md"
            stdout_buf: list[str] = []
            with mock.patch("builtins.print", side_effect=lambda *a, **k: stdout_buf.append(" ".join(str(x) for x in a))):
                rc = main(
                    [
                        "--mode",
                        "local-deploy",
                        "--force-build-all",
                        "--format",
                        "json",
                        "--github-output",
                        str(gh_out),
                        "--github-summary",
                        str(gh_sum),
                        "--repo-root",
                        ".",
                    ]
                )
            self.assertEqual(rc, 0)
            self.assertEqual(len(stdout_buf), 1)
            payload = json.loads(stdout_buf[0])
            self.assertTrue(payload["should_deploy"])
            self.assertEqual(payload["changed_services"], list(ALL_SERVICES))
            out_text = gh_out.read_text(encoding="utf-8")
            self.assertIn("should_deploy=true\n", out_text)
            self.assertIn("changed_files_count=0\n", out_text)
            self.assertIn("Local Deploy Plan", gh_sum.read_text(encoding="utf-8"))


def resolve_head_ref(cli_head_ref: str | None) -> str:
    return (
        cli_head_ref
        or os.environ.get("HEAD_REF")
        or os.environ.get("HEAD_SHA")
        or os.environ.get("GITHUB_SHA")
        or "HEAD"
    )


def run_self_tests() -> int:
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(DetectChangedServicesSelfTest)
    runner = unittest.TextTestRunner(verbosity=2)
    result = runner.run(suite)
    return 0 if result.wasSuccessful() else 1


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Detect changed services and build/test scope for Mekong Auto 3S."
    )
    parser.add_argument(
        "--mode",
        choices=["cd", "docker-ci", "db-ci", "backend-ci", "frontend-ci", "local-deploy"],
        help="Evaluation mode.",
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Run built-in unit tests and exit.",
    )
    parser.add_argument(
        "--github-output",
        default=None,
        help="Path to GITHUB_OUTPUT file (defaults to GITHUB_OUTPUT env var).",
    )
    parser.add_argument(
        "--github-summary",
        default=None,
        help="Path to GITHUB_STEP_SUMMARY file (defaults to GITHUB_STEP_SUMMARY env var).",
    )
    parser.add_argument(
        "--format",
        choices=["text", "json"],
        default="text",
        help="Stdout format (text or json).",
    )
    parser.add_argument("--event-name", default=None, help="GitHub event name.")
    parser.add_argument("--base-ref", default=None, help="PR base branch name.")
    parser.add_argument("--head-ref", default=None, help="Head commit SHA or ref.")
    parser.add_argument("--before-sha", default=None, help="Push event before SHA.")
    parser.add_argument("--prev-sha", default=None, help="Previous deployed commit SHA.")
    parser.add_argument(
        "--skip-build",
        nargs="?",
        const="true",
        default=None,
        help="Boolean flag to skip container builds in cd dispatch.",
    )
    parser.add_argument(
        "--force-build-all",
        nargs="?",
        const="true",
        default=None,
        help="Boolean flag to force building/running all services.",
    )
    parser.add_argument(
        "--validate-all",
        nargs="?",
        const="true",
        default=None,
        help="Boolean flag for db-ci workflow_dispatch validation scope.",
    )
    parser.add_argument("--repo-root", default=None, help="Path to repository root.")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.self_test:
        return run_self_tests()

    if not args.mode:
        parser.error("--mode is required unless --self-test is specified.")

    event_name = (
        args.event_name
        if args.event_name is not None
        else (os.environ.get("EVENT_NAME") or os.environ.get("GITHUB_EVENT_NAME") or "")
    )
    base_ref = (
        args.base_ref
        if args.base_ref is not None
        else (os.environ.get("BASE_REF") or os.environ.get("GITHUB_BASE_REF") or "")
    )
    head_ref = resolve_head_ref(args.head_ref)
    before_sha = (
        args.before_sha
        if args.before_sha is not None
        else (os.environ.get("BEFORE_SHA") or "")
    )
    prev_sha = (
        args.prev_sha
        if args.prev_sha is not None
        else (os.environ.get("PREV_SHA") or "")
    )

    skip_build = parse_bool(
        args.skip_build if args.skip_build is not None else os.environ.get("SKIP_BUILD"),
        default=False,
    )

    force_env = os.environ.get("FORCE_BUILD_ALL")
    if force_env is None or force_env.strip() == "":
        force_env = os.environ.get("FORCE_ALL")
    default_force = event_name == "workflow_dispatch" and args.mode in {
        "backend-ci",
        "frontend-ci",
        "docker-ci",
    }
    force_build_all = parse_bool(
        args.force_build_all if args.force_build_all is not None else force_env,
        default=default_force,
    )

    validate_all = parse_bool(
        args.validate_all
        if args.validate_all is not None
        else os.environ.get("VALIDATE_ALL"),
        default=True,
    )

    repo_root = detect_repo_root(args.repo_root)
    result = evaluate(
        mode=args.mode,
        repo_root=repo_root,
        event_name=event_name,
        base_ref=base_ref,
        head_ref=head_ref,
        before_sha=before_sha,
        prev_sha=prev_sha,
        skip_build=skip_build,
        force_build_all=force_build_all,
        validate_all=validate_all,
    )

    gh_output_path = (
        args.github_output
        if args.github_output is not None
        else os.environ.get("GITHUB_OUTPUT", "")
    )
    gh_summary_path = (
        args.github_summary
        if args.github_summary is not None
        else os.environ.get("GITHUB_STEP_SUMMARY", "")
    )

    outputs = format_github_outputs(args.mode, result)
    write_github_outputs(gh_output_path, outputs)
    write_github_summary(gh_summary_path, build_markdown_summary(args.mode, result))

    if args.format == "json":
        print(json.dumps(result, separators=(",", ":")))
    else:
        for key, value in outputs.items():
            print(f"{key}={value}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
