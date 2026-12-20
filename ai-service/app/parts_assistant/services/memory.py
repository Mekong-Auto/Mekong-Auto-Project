"""In-memory, TTL-bounded conversation store for the AI Parts Assistant.

Stores only user/assistant message text; caller JWTs and raw backend payloads
are never retained in conversation memory.
"""

from __future__ import annotations

import hashlib
import threading
import time
from dataclasses import dataclass
from typing import Callable, Literal

DEFAULT_TTL_SECONDS = 1800
DEFAULT_MAX_MESSAGES = 20
DEFAULT_MAX_CONVERSATIONS = 1000
ANONYMOUS_OWNER_KEY = "anonymous"


@dataclass(frozen=True)
class ConversationMessage:
    role: Literal["user", "assistant"]
    content: str

    def to_llm_dict(self) -> dict[str, str]:
        return {"role": self.role, "content": self.content}


@dataclass
class _ConversationSession:
    messages: list[ConversationMessage]
    expires_at: float


def derive_owner_key(*, user_id: str | None = None, access_token: str | None = None) -> str:
    """Derive a stable, non-reversible isolation key for conversation ownership.

    Prefers the Gateway-supplied X-User-Id so sessions survive JWT refreshes.
    Falls back to a SHA-256 digest of the token when called directly so the raw
    JWT is never stored in memory.
    """
    if isinstance(user_id, str):
        normalized_user = user_id.strip()
        if normalized_user:
            digest = hashlib.sha256(normalized_user.encode("utf-8")).hexdigest()
            return f"user:{digest}"

    if isinstance(access_token, str):
        token = access_token.strip()
        if token[:7].lower() == "bearer ":
            token = token[7:].strip()
        elif token.lower() == "bearer":
            token = ""
        if token:
            digest = hashlib.sha256(token.encode("utf-8")).hexdigest()
            return f"token:{digest}"

    return ANONYMOUS_OWNER_KEY


class ConversationMemoryStore:
    """Thread-safe in-memory conversation history with sliding TTL and capacity bounds."""

    def __init__(
        self,
        *,
        ttl_seconds: int = DEFAULT_TTL_SECONDS,
        max_messages: int = DEFAULT_MAX_MESSAGES,
        max_conversations: int = DEFAULT_MAX_CONVERSATIONS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if ttl_seconds < 1:
            raise ValueError("ttl_seconds must be at least 1")
        if max_messages < 1:
            raise ValueError("max_messages must be at least 1")
        if max_conversations < 1:
            raise ValueError("max_conversations must be at least 1")
        self._ttl_seconds = ttl_seconds
        self._max_messages = max_messages
        self._max_conversations = max_conversations
        self._clock = clock
        self._sessions: dict[tuple[str, str], _ConversationSession] = {}
        self._lock = threading.Lock()

    def _prune_expired_locked(self, now: float) -> None:
        expired = [key for key, session in self._sessions.items() if now >= session.expires_at]
        for key in expired:
            del self._sessions[key]

    def _evict_if_full_locked(self, incoming_key: tuple[str, str]) -> None:
        if incoming_key in self._sessions or len(self._sessions) < self._max_conversations:
            return
        oldest_key = min(self._sessions, key=lambda key: self._sessions[key].expires_at)
        del self._sessions[oldest_key]

    def get_messages(
        self,
        owner_key: str,
        conversation_id: str,
        *,
        ttl_seconds: int | None = None,
    ) -> list[ConversationMessage]:
        effective_ttl = self._ttl_seconds if ttl_seconds is None else ttl_seconds
        if effective_ttl < 1:
            raise ValueError("ttl_seconds must be at least 1")
        now = self._clock()
        key = (owner_key, conversation_id)
        with self._lock:
            self._prune_expired_locked(now)
            session = self._sessions.get(key)
            if session is None:
                return []
            session.expires_at = now + effective_ttl
            return list(session.messages)

    def append_turn(
        self,
        owner_key: str,
        conversation_id: str,
        *,
        user_message: str,
        assistant_message: str,
        ttl_seconds: int | None = None,
        max_messages: int | None = None,
    ) -> list[ConversationMessage]:
        effective_ttl = self._ttl_seconds if ttl_seconds is None else ttl_seconds
        effective_max = self._max_messages if max_messages is None else max_messages
        if effective_ttl < 1:
            raise ValueError("ttl_seconds must be at least 1")
        if effective_max < 1:
            raise ValueError("max_messages must be at least 1")

        now = self._clock()
        key = (owner_key, conversation_id)
        new_entries = [
            ConversationMessage(role="user", content=user_message),
            ConversationMessage(role="assistant", content=assistant_message),
        ]
        with self._lock:
            self._prune_expired_locked(now)
            self._evict_if_full_locked(key)
            session = self._sessions.get(key)
            if session is None:
                messages = new_entries[-effective_max:]
                self._sessions[key] = _ConversationSession(messages=messages, expires_at=now + effective_ttl)
            else:
                session.messages.extend(new_entries)
                if len(session.messages) > effective_max:
                    session.messages = session.messages[-effective_max:]
                session.expires_at = now + effective_ttl
                messages = session.messages
            return list(messages)

    def active_conversation_count(self) -> int:
        now = self._clock()
        with self._lock:
            self._prune_expired_locked(now)
            return len(self._sessions)

    def clear(self) -> None:
        with self._lock:
            self._sessions.clear()
