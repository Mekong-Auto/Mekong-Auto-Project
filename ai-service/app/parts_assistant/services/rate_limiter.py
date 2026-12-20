"""In-memory sliding-window rate limiter per caller owner_key for AI Parts Assistant."""

from __future__ import annotations

import threading
import time
from collections import deque
from typing import Callable

DEFAULT_WINDOW_SECONDS = 60.0
DEFAULT_MAX_REQUESTS_PER_WINDOW = 20
DEFAULT_MAX_TRACKED_OWNERS = 5000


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
