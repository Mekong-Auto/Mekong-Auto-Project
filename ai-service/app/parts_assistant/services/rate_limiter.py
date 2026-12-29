"""In-memory sliding-window rate limiter per caller owner_key for AI Parts Assistant."""

from __future__ import annotations

import logging
import threading
import time
import uuid
from collections import deque
from typing import Any, Callable

logger = logging.getLogger(__name__)

DEFAULT_WINDOW_SECONDS = 60.0
DEFAULT_MAX_REQUESTS_PER_WINDOW = 20
DEFAULT_MAX_TRACKED_OWNERS = 5000
DEFAULT_REDIS_RATE_LIMIT_PREFIX = "mekong:parts_assistant:rl"

_REDIS_SLIDING_WINDOW_LUA = """
local key = KEYS[1]
local now_ms = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
local cutoff = now_ms - window_ms
redis.call('ZREMRANGEBYSCORE', key, '-inf', cutoff)
local count = redis.call('ZCARD', key)
if count >= limit then
    redis.call('PEXPIRE', key, window_ms)
    return 0
end
redis.call('ZADD', key, now_ms, member)
redis.call('PEXPIRE', key, window_ms)
return 1
""".strip()


class SlidingWindowRateLimiter:
    """Thread-safe per-owner sliding-window limiter with bounded memory."""

    def __init__(
        self,
        *,
        window_seconds: float = DEFAULT_WINDOW_SECONDS,
        max_requests: int = DEFAULT_MAX_REQUESTS_PER_WINDOW,
        max_owners: int = DEFAULT_MAX_TRACKED_OWNERS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if window_seconds <= 0:
            raise ValueError("window_seconds must be positive")
        if max_requests < 1:
            raise ValueError("max_requests must be at least 1")
        if max_owners < 1:
            raise ValueError("max_owners must be at least 1")
        self._window_seconds = float(window_seconds)
        self._max_requests = max_requests
        self._max_owners = max_owners
        self._clock = clock
        self._entries: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def _prune_owner_locked(self, bucket: deque[float], cutoff: float) -> None:
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

    def _prune_empty_locked(self, cutoff: float) -> None:
        stale = []
        for owner, bucket in self._entries.items():
            self._prune_owner_locked(bucket, cutoff)
            if not bucket:
                stale.append(owner)
        for owner in stale:
            del self._entries[owner]

    def allow(self, owner_key: str, *, max_requests: int | None = None) -> bool:
        limit = self._max_requests if max_requests is None else max_requests
        if limit < 1:
            raise ValueError("max_requests must be at least 1")
        now = self._clock()
        cutoff = now - self._window_seconds
        with self._lock:
            bucket = self._entries.get(owner_key)
            if bucket is not None:
                self._prune_owner_locked(bucket, cutoff)
            else:
                if len(self._entries) >= self._max_owners:
                    self._prune_empty_locked(cutoff)
                    if len(self._entries) >= self._max_owners:
                        oldest_owner = min(self._entries, key=lambda key: self._entries[key][-1])
                        del self._entries[oldest_owner]
                bucket = deque()
                self._entries[owner_key] = bucket

            if len(bucket) >= limit:
                return False
            bucket.append(now)
            return True

    def clear(self) -> None:
        with self._lock:
            self._entries.clear()


class RedisSlidingWindowRateLimiter:
    """Multi-worker atomic Redis ZSET sliding-window rate limiter with safe RAM fallback."""

    def __init__(
        self,
        redis_client: Any,
        *,
        window_seconds: float = DEFAULT_WINDOW_SECONDS,
        max_requests: int = DEFAULT_MAX_REQUESTS_PER_WINDOW,
        key_prefix: str = DEFAULT_REDIS_RATE_LIMIT_PREFIX,
        clock: Callable[[], float] = time.time,
        fallback: SlidingWindowRateLimiter | None = None,
    ) -> None:
        if window_seconds <= 0:
            raise ValueError("window_seconds must be positive")
        if max_requests < 1:
            raise ValueError("max_requests must be at least 1")
        self._redis = redis_client
        self._window_seconds = float(window_seconds)
        self._max_requests = max_requests
        self._key_prefix = key_prefix.rstrip(":")
        self._clock = clock
        self._fallback = fallback or SlidingWindowRateLimiter(
            window_seconds=window_seconds,
            max_requests=max_requests,
        )

    def _redis_key(self, owner_key: str) -> str:
        return f"{self._key_prefix}:{owner_key}"

    def allow(self, owner_key: str, *, max_requests: int | None = None) -> bool:
        limit = self._max_requests if max_requests is None else max_requests
        if limit < 1:
            raise ValueError("max_requests must be at least 1")
        key = self._redis_key(owner_key)
        now_ms = int(self._clock() * 1000)
        window_ms = max(1, int(self._window_seconds * 1000))
        member = f"{now_ms}:{uuid.uuid4().hex}"
        try:
            allowed = self._redis.eval(_REDIS_SLIDING_WINDOW_LUA, 1, key, now_ms, window_ms, limit, member)
            return bool(int(allowed))
        except Exception as exc:
            logger.warning(
                "parts_assistant redis_rate_limiter_fallback error=%s",
                type(exc).__name__,
            )
            return self._fallback.allow(owner_key, max_requests=limit)

    def clear(self) -> None:
        self._fallback.clear()
