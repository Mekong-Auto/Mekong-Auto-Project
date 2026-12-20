from __future__ import annotations

import pytest

from app.parts_assistant.services.rate_limiter import SlidingWindowRateLimiter


class FakeClock:
    def __init__(self, start: float = 100.0) -> None:
        self.now = start

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


def test_rate_limiter_enforces_limit_and_resets_after_window() -> None:
    clock = FakeClock()
    limiter = SlidingWindowRateLimiter(window_seconds=60.0, max_requests=2, clock=clock)

    assert limiter.allow("owner-a") is True
    clock.advance(10.0)
    assert limiter.allow("owner-a") is True
    assert limiter.allow("owner-a") is False

    # Different owner is completely isolated.
    assert limiter.allow("owner-b") is True

    # First request expires after 60s from t=100 (at t=160.1).
    clock.advance(50.1)
    assert limiter.allow("owner-a") is True
    assert limiter.allow("owner-a") is False


def test_rate_limiter_bounds_tracked_owners() -> None:
    clock = FakeClock()
    limiter = SlidingWindowRateLimiter(window_seconds=60.0, max_requests=5, max_owners=2, clock=clock)

    assert limiter.allow("owner-1") is True
    clock.advance(1.0)
    assert limiter.allow("owner-2") is True
    clock.advance(1.0)
    assert limiter.allow("owner-3") is True

    assert len(limiter._entries) == 2
    assert "owner-1" not in limiter._entries


@pytest.mark.parametrize(
    "kwargs",
    [{"window_seconds": 0}, {"max_requests": 0}, {"max_owners": 0}],
)
def test_rate_limiter_rejects_invalid_limits(kwargs: dict[str, int]) -> None:
    with pytest.raises(ValueError):
        SlidingWindowRateLimiter(**kwargs)
