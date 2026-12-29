"""In-memory, TTL-bounded conversation store for the AI Parts Assistant.

Stores only user/assistant message text; caller JWTs and raw backend payloads
are never retained in conversation memory.
"""

from __future__ import annotations

import hashlib
import json
import logging
import threading
import time
from dataclasses import dataclass
from typing import Any, Callable, Literal

from app.parts_assistant._normalization import strip_bearer_token

logger = logging.getLogger(__name__)

DEFAULT_TTL_SECONDS = 1800
DEFAULT_MAX_MESSAGES = 20
DEFAULT_MAX_CONVERSATIONS = 1000
DEFAULT_REDIS_CONV_PREFIX = "mekong:parts_assistant:conv"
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

    token = strip_bearer_token(access_token)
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


class RedisConversationMemoryStore:
    """Multi-worker Redis-backed conversation history with sliding TTL and safe RAM fallback.

    Uses atomic Redis LIST operations (RPUSH + LTRIM + EXPIRE in a transaction)
    and stores only user/assistant message text — never raw JWTs or backend payloads.
    """

    def __init__(
        self,
        redis_client: Any,
        *,
        ttl_seconds: int = DEFAULT_TTL_SECONDS,
        max_messages: int = DEFAULT_MAX_MESSAGES,
        key_prefix: str = DEFAULT_REDIS_CONV_PREFIX,
        fallback: ConversationMemoryStore | None = None,
    ) -> None:
        if ttl_seconds < 1:
            raise ValueError("ttl_seconds must be at least 1")
        if max_messages < 1:
            raise ValueError("max_messages must be at least 1")
        self._redis = redis_client
        self._ttl_seconds = ttl_seconds
        self._max_messages = max_messages
        self._key_prefix = key_prefix.rstrip(":")
        self._fallback = fallback or ConversationMemoryStore(
            ttl_seconds=ttl_seconds,
            max_messages=max_messages,
        )

    def _redis_key(self, owner_key: str, conversation_id: str) -> str:
        return f"{self._key_prefix}:{owner_key}:{conversation_id}"

    @staticmethod
    def _decode_messages(raw_items: list[Any]) -> list[ConversationMessage]:
        decoded: list[ConversationMessage] = []
        for raw in raw_items:
            text = raw.decode("utf-8") if isinstance(raw, (bytes, bytearray)) else str(raw)
            try:
                item = json.loads(text)
            except (TypeError, ValueError):
                continue
            if not isinstance(item, dict):
                continue
            role = item.get("role")
            content = item.get("content")
            if role in ("user", "assistant") and isinstance(content, str):
                decoded.append(ConversationMessage(role=role, content=content))
        return decoded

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
        key = self._redis_key(owner_key, conversation_id)
        try:
            raw_items = self._redis.lrange(key, 0, -1)
            if not raw_items:
                return []
            self._redis.expire(key, effective_ttl)
            return self._decode_messages(list(raw_items))
        except Exception as exc:
            logger.warning(
                "parts_assistant redis_memory_fallback op=get error=%s",
                type(exc).__name__,
            )
            return self._fallback.get_messages(owner_key, conversation_id, ttl_seconds=effective_ttl)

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

        key = self._redis_key(owner_key, conversation_id)
        user_payload = json.dumps({"role": "user", "content": user_message}, ensure_ascii=False)
        assistant_payload = json.dumps({"role": "assistant", "content": assistant_message}, ensure_ascii=False)
        try:
            pipe = self._redis.pipeline(transaction=True)
            pipe.rpush(key, user_payload, assistant_payload)
            pipe.ltrim(key, -effective_max, -1)
            pipe.expire(key, effective_ttl)
            pipe.lrange(key, 0, -1)
            results = pipe.execute()
            raw_items = results[-1] if results else []
            return self._decode_messages(list(raw_items))
        except Exception as exc:
            logger.warning(
                "parts_assistant redis_memory_fallback op=append error=%s",
                type(exc).__name__,
            )
            return self._fallback.append_turn(
                owner_key,
                conversation_id,
                user_message=user_message,
                assistant_message=assistant_message,
                ttl_seconds=effective_ttl,
                max_messages=effective_max,
            )

    def clear(self) -> None:
        self._fallback.clear()
