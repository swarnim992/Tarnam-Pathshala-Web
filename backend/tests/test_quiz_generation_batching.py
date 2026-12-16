import json

import httpx
import pytest

from app.core.config import Settings
from app.services import quiz_generation as qg


def make_question(i: int, correct_count: int = 1) -> dict:
    return {
        "question_text": f"Q{i}",
        "explanation": "because",
        "options": [
            {"key": key, "text": f"opt{key}", "is_correct": n < correct_count}
            for n, key in enumerate("ABCD")
        ],
    }


def completion(questions: list[dict], status: int = 200, headers: dict | None = None) -> httpx.Response:
    body = {"choices": [{"message": {"content": json.dumps({"questions": questions})}, "finish_reason": "stop"}], "usage": {}}
    return httpx.Response(status, json=body, headers=headers or {}, request=httpx.Request("POST", "http://x/chat/completions"))


@pytest.fixture
def calls(monkeypatch):
    settings = Settings(database_url="x", supabase_url="http://s", quiz_ai_api_key="k", quiz_ai_base_url="http://x", quiz_ai_batch_size=5)
    monkeypatch.setattr(qg, "get_settings", lambda: settings)
    monkeypatch.setattr(qg.time, "sleep", lambda s: sleeps.append(s))
    sleeps.clear()
    log: list[dict] = []
    return log


sleeps: list[float] = []


def install(monkeypatch, calls, responses):
    queue = list(responses)

    def fake_post(url, headers=None, json=None, timeout=None):
        calls.append(json)
        return queue.pop(0)

    monkeypatch.setattr(qg.httpx, "post", fake_post)


def run(count):
    return qg.generate_questions(title="t", chapter=None, language="hi", source_text="src", count=count)


def payload(request):
    return json.loads(request["messages"][1]["content"])


def test_ten_questions_use_two_calls_of_five(monkeypatch, calls):
    install(monkeypatch, calls, [completion([make_question(i) for i in range(5)]), completion([make_question(i) for i in range(5, 10)])])
    result = run(10)
    assert len(result) == 10
    assert len(calls) == 2
    assert [payload(c)["required_question_count"] for c in calls] == [5, 5]
    assert payload(calls[0]).get("avoid_repeating_these_questions") is None
    assert payload(calls[1])["avoid_repeating_these_questions"] == [f"Q{i}" for i in range(5)]
    assert calls[0]["max_tokens"] == 8192


def test_seven_questions_split_five_and_two(monkeypatch, calls):
    install(monkeypatch, calls, [completion([make_question(i) for i in range(5)]), completion([make_question(5), make_question(6)])])
    assert len(run(7)) == 7
    assert [payload(c)["required_question_count"] for c in calls] == [5, 2]


def test_extra_questions_are_truncated(monkeypatch, calls):
    install(monkeypatch, calls, [completion([make_question(i) for i in range(6)])])
    result = run(5)
    assert [q.question_text for q in result] == [f"Q{i}" for i in range(5)]
    assert len(calls) == 1


def test_short_batch_is_retried_once_for_missing(monkeypatch, calls):
    install(monkeypatch, calls, [completion([make_question(i) for i in range(3)]), completion([make_question(3), make_question(4)])])
    assert len(run(5)) == 5
    assert [payload(c)["required_question_count"] for c in calls] == [5, 2]
    assert payload(calls[1])["avoid_repeating_these_questions"] == ["Q0", "Q1", "Q2"]


def test_invalid_question_dropped_and_counted_missing(monkeypatch, calls):
    install(monkeypatch, calls, [completion([make_question(0), make_question(1, correct_count=2)]), completion([make_question(2)])])
    assert len(run(2)) == 2


def test_still_short_after_retry_raises(monkeypatch, calls):
    install(monkeypatch, calls, [completion([make_question(0)]), completion([])])
    with pytest.raises(qg.QuizGenerationError):
        run(5)
    assert len(calls) == 2


def test_unparseable_batch_is_retried(monkeypatch, calls):
    bad = httpx.Response(200, json={"choices": [{"message": {"content": '{"questions": [{"quest'}, "finish_reason": "length"}]}, request=httpx.Request("POST", "http://x"))
    install(monkeypatch, calls, [bad, completion([make_question(i) for i in range(2)])])
    assert len(run(2)) == 2


def test_rate_limit_retries_once_then_succeeds(monkeypatch, calls):
    limited = httpx.Response(429, json={"error": {}}, headers={"retry-after": "7"}, request=httpx.Request("POST", "http://x"))
    install(monkeypatch, calls, [limited, completion([make_question(0)])])
    assert len(run(1)) == 1
    assert sleeps == [7.0]


def test_rate_limit_wait_is_capped(monkeypatch, calls):
    limited = httpx.Response(429, json={}, headers={"retry-after": "300"}, request=httpx.Request("POST", "http://x"))
    install(monkeypatch, calls, [limited, completion([make_question(0)])])
    run(1)
    assert sleeps == [20.0]


def test_persistent_rate_limit_raises(monkeypatch, calls):
    limited = lambda: httpx.Response(429, json={}, request=httpx.Request("POST", "http://x"))
    install(monkeypatch, calls, [limited(), limited()])
    with pytest.raises(qg.QuizGenerationError):
        run(1)
