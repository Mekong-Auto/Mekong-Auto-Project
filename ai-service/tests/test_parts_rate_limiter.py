from __future__ import annotations

import pytest

from app.parts_assistant.services.rate_limiter import (
    RedisSlidingWindowRateLimiter,
    SlidingWindowRateLimiter,
)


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


class _FakeRedisEvalClient:
    def __init__(self, *, fail: bool = False) -> None:
        self.fail = fail
        self.zsets: dict[str, list[tuple[int, str]]] = {}

    def eval(self, script: str, numkeys: int, key: str, now_ms: int, window_ms: int, limit: int, member: str) -> int:
        if self.fail:
            raise ConnectionError("redis down")
        assert numkeys == 1
        assert "ZREMRANGEBYSCORE" in script
        cutoff = now_ms - window_ms
        bucket = [(ts, m) for ts, m in self.zsets.get(key, []) if ts > cutoff]
        if len(bucket) >= limit:
            self.zsets[key] = bucket
            return 0
        bucket.append((now_ms, member))
        self.zsets[key] = bucket
        return 1


def test_redis_rate_limiter_enforces_atomic_sliding_window_across_owners() -> None:
    clock = FakeClock(start=500.0)
    fake = _FakeRedisEvalClient()
    limiter = RedisSlidingWindowRateLimiter(fake, window_seconds=60.0, max_requests=2, clock=clock)

    assert limiter.allow("owner-a") is True
    clock.advance(5.0)
    assert limiter.allow("owner-a") is True
    assert limiter.allow("owner-a") is False
    assert limiter.allow("owner-b") is True

    clock.advance(56.0)
    assert limiter.allow("owner-a") is True
    assert limiter.allow("owner-a") is False


def test_redis_rate_limiter_falls_back_to_ram_on_redis_failure() -> None:
    clock = FakeClock(start=200.0)
    fallback = SlidingWindowRateLimiter(window_seconds=60.0, max_requests=1, clock=clock)
    limiter = RedisSlidingWindowRateLimiter(_FakeRedisEvalClient(fail=True), max_requests=1, fallback=fallback)

    assert limiter.allow("owner-fb") is True
    assert limiter.allow("owner-fb") is False
