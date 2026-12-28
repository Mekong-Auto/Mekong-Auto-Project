"""Shared input-normalization helpers for the AI Parts Assistant."""

from __future__ import annotations


def strip_bearer_token(raw: str | None) -> str:
    """Return the raw token without an optional Bearer prefix, or empty string if absent."""
    if not isinstance(raw, str):
        return ""
    token = raw.strip()
    if token.lower() == "bearer":
        return ""
    if token[:7].lower() == "bearer ":
        return token[7:].strip()
    return token


def normalize_part_number(value: object) -> str:
    """Trim and validate a part number safe for URL path segments."""
    normalized = value.strip() if isinstance(value, str) else ""
    if not normalized or normalized in {".", ".."} or any(ord(char) < 32 or ord(char) == 127 for char in normalized):
        raise ValueError("part_number must be a valid non-empty identifier")
    return normalized
