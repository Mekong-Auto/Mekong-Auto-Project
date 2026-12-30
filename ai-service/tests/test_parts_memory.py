from __future__ import annotations

import pytest

from app.parts_assistant.services.memory import (
    ANONYMOUS_OWNER_KEY,
    ConversationMemoryStore,
    ConversationMessage,
    derive_owner_key,
)


class FakeClock:
    def __init__(self, start: float = 1000.0) -> None:
        self.now = start

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


def test_derive_owner_key_prefers_user_id_and_never_exposes_raw_jwt() -> None:
    jwt_a = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEifQ.c2lnLWE"
    jwt_b = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEifQ.c2lnLWI"

    # Same X-User-Id keeps the same owner key across JWT refreshes.
    key_1 = derive_owner_key(user_id="user-1", access_token=f"Bearer {jwt_a}")
    key_2 = derive_owner_key(user_id=" user-1 ", access_token=f"Bearer {jwt_b}")
    assert key_1 == key_2
    assert key_1.startswith("user:")
    assert jwt_a not in key_1
    assert "user-1" not in key_1

    # Direct call without X-User-Id hashes the token without Bearer prefix differences.
    tok_1 = derive_owner_key(access_token=jwt_a)
    tok_2 = derive_owner_key(access_token=f"Bearer {jwt_a}")
    tok_3 = derive_owner_key(access_token=jwt_b)
    assert tok_1 == tok_2
    assert tok_1 != tok_3
    assert jwt_a not in tok_1

    # Missing user_id and missing/blank token falls back to anonymous.
    assert derive_owner_key() == ANONYMOUS_OWNER_KEY
    assert derive_owner_key(user_id="   ", access_token="Bearer ") == ANONYMOUS_OWNER_KEY


def test_memory_records_and_returns_isolated_turns_per_owner() -> None:
    clock = FakeClock()
    store = ConversationMemoryStore(ttl_seconds=60, max_messages=20, clock=clock)
    owner_a = derive_owner_key(user_id="staff-a")
    owner_b = derive_owner_key(user_id="staff-b")

    store.append_turn(owner_a, "conv-shared-id", user_message="Tìm lọc gió", assistant_message="Có 10 cái lọc gió.")

    history_a = store.get_messages(owner_a, "conv-shared-id")
    history_b = store.get_messages(owner_b, "conv-shared-id")

    assert history_a == [
        ConversationMessage(role="user", content="Tìm lọc gió"),
        ConversationMessage(role="assistant", content="Có 10 cái lọc gió."),
    ]
    assert history_b == []

    # Mutating the returned list must not alter stored messages.
    history_a.clear()
    assert len(store.get_messages(owner_a, "conv-shared-id")) == 2


def test_memory_expires_sessions_after_ttl_and_refreshes_on_activity() -> None:
    clock = FakeClock()
    store = ConversationMemoryStore(ttl_seconds=30, max_messages=10, clock=clock)
    owner = derive_owner_key(user_id="staff-1")

    store.append_turn(owner, "conv-ttl", user_message="Hỏi 1", assistant_message="Trả lời 1")
    clock.advance(20)
    # Reading at t=20 refreshes sliding TTL to t=50.
    assert len(store.get_messages(owner, "conv-ttl")) == 2

    clock.advance(25)
    # At t=45, still alive.
    assert len(store.get_messages(owner, "conv-ttl")) == 2

    clock.advance(30)
    # At t=75 (30s after last access at t=45), expired.
    assert store.get_messages(owner, "conv-ttl") == []
    assert store.active_conversation_count() == 0


def test_memory_trims_to_max_messages() -> None:
    clock = FakeClock()
    store = ConversationMemoryStore(ttl_seconds=60, max_messages=4, clock=clock)
    owner = derive_owner_key(user_id="staff-1")

    for idx in range(1, 5):
        store.append_turn(owner, "conv-trim", user_message=f"Q{idx}", assistant_message=f"A{idx}")

    messages = store.get_messages(owner, "conv-trim")
    assert [m.to_llm_dict() for m in messages] == [
        {"role": "user", "content": "Q3"},
        {"role": "assistant", "content": "A3"},
        {"role": "user", "content": "Q4"},
        {"role": "assistant", "content": "A4"},
    ]


def test_memory_evicts_oldest_session_when_capacity_reached() -> None:
    clock = FakeClock()
    store = ConversationMemoryStore(ttl_seconds=60, max_messages=10, max_conversations=2, clock=clock)
    owner = derive_owner_key(user_id="staff-1")

    store.append_turn(owner, "conv-1", user_message="Q1", assistant_message="A1")
    clock.advance(5)
    store.append_turn(owner, "conv-2", user_message="Q2", assistant_message="A2")
    clock.advance(5)
    store.append_turn(owner, "conv-3", user_message="Q3", assistant_message="A3")

    assert store.active_conversation_count() == 2
    assert store.get_messages(owner, "conv-1") == []
    assert len(store.get_messages(owner, "conv-2")) == 2
    assert len(store.get_messages(owner, "conv-3")) == 2


@pytest.mark.parametrize("kwargs", [{"ttl_seconds": 0}, {"max_messages": 0}, {"max_conversations": 0}])
def test_memory_rejects_non_positive_limits(kwargs: dict[str, int]) -> None:
    with pytest.raises(ValueError):
        ConversationMemoryStore(**kwargs)
