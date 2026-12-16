import json
import threading

import httpx
import pytest

from app.core.config import Settings
from app.services import quiz_generation as qg

lock = threading.Lock()
sleeps: list[float] = []


def make_question(text: str, correct_count: int = 1) -> dict:
    return {
        "question_text": text,
        "explanation": "because",
        "options": [{"key": key, "text": f"opt{key}", "is_correct": n < correct_count} for n, key in enumerate("ABCD")],
    }


def completion(questions: list[dict], status: int = 200, headers: dict | None = None) -> httpx.Response:
    body = {"choices": [{"message": {"content": json.dumps({"questions": questions})}, "finish_reason": "stop"}], "usage": {}}
    return httpx.Response(status, json=body, headers=headers or {}, request=httpx.Request("POST", "http://x/chat/completions"))


def error(status: int, headers: dict | None = None) -> httpx.Response:
    return httpx.Response(status, json={"error": {}}, headers=headers or {}, request=httpx.Request("POST", "http://x"))


def payload(request):
    return json.loads(request["messages"][1]["content"])


@pytest.fixture
def env(monkeypatch):
    settings = Settings(database_url="x", supabase_url="http://s", quiz_ai_api_key="k", quiz_ai_base_url="http://x", quiz_ai_batch_size=10)
    monkeypatch.setattr(qg, "get_settings", lambda: settings)
    sleeps.clear()
    monkeypatch.setattr(qg.time, "sleep", lambda s: sleeps.append(s))
    return settings, []


def install(monkeypatch, env, responder):
    """responder(request_json, call_number) -> httpx.Response. Records every call."""
    calls = env[1]

    def fake_post(url, headers=None, json=None, timeout=None):
        with lock:
            calls.append({"json": json, "timeout": timeout})
            number = len(calls)
        return responder(json, number)

    monkeypatch.setattr(qg.httpx, "post", fake_post)


def run(count):
    return qg.generate_questions(title="t", chapter=None, language="hi", source_text="src", count=count)


def unique_questions(prefix: str, n: int) -> list[dict]:
    return [make_question(f"{prefix} question about topic number {i} {prefix * 3}") for i in range(n)]


def test_twenty_with_batch_ten_is_two_parallel_calls_with_focus(monkeypatch, env):
    def responder(request, number):
        focus = payload(request)["batch_focus"]
        return completion(unique_questions("alpha" if "batch 1 of 2" in focus else "omega", 10))

    install(monkeypatch, env, responder)
    result = run(20)
    assert len(result) == 20
    calls = env[1]
    assert len(calls) == 2
    assert sorted(payload(c["json"])["batch_focus"][:23] for c in calls) == ["This is batch 1 of 2; f", "This is batch 2 of 2; f"]
    assert all(payload(c["json"])["required_question_count"] == 10 for c in calls)


def test_seven_questions_with_batch_five_split_four_and_three(env, monkeypatch):
    env[0].quiz_ai_batch_size = 5
    install(monkeypatch, env, lambda req, n: completion(unique_questions(f"call{n}", payload(req)["required_question_count"])))
    assert len(run(7)) == 7
    assert sorted(payload(c["json"])["required_question_count"] for c in env[1]) == [3, 4]


def test_single_batch_has_no_focus(monkeypatch, env):
    install(monkeypatch, env, lambda req, n: completion(unique_questions("solo", 5)))
    run(5)
    assert "batch_focus" not in payload(env[1][0]["json"])
    assert env[1][0]["json"]["max_tokens"] == 8192


def test_extra_questions_are_truncated(monkeypatch, env):
    install(monkeypatch, env, lambda req, n: completion(unique_questions("x", 8)))
    assert len(run(5)) == 5


def test_short_batch_is_retried_once_for_missing(monkeypatch, env):
    def responder(req, n):
        return completion(unique_questions("first", 3)) if n == 1 else completion(unique_questions("second", 2))

    install(monkeypatch, env, responder)
    assert len(run(5)) == 5
    assert [payload(c["json"])["required_question_count"] for c in env[1]] == [5, 2]
    assert len(payload(env[1][1]["json"])["avoid_repeating_these_questions"]) == 3


def test_invalid_question_dropped_and_replaced(monkeypatch, env):
    def responder(req, n):
        if n == 1:
            return completion([make_question("good one alpha topic"), make_question("bad one beta topic", correct_count=2)])
        return completion([make_question("replacement gamma topic")])

    install(monkeypatch, env, responder)
    assert len(run(2)) == 2


def test_still_short_after_retry_and_topup_raises(monkeypatch, env):
    install(monkeypatch, env, lambda req, n: completion([]))
    with pytest.raises(qg.QuizGenerationError):
        run(5)
    assert len(env[1]) == 4  # batch + its retry, then top-up + its retry


def test_unparseable_batch_is_retried(monkeypatch, env):
    bad = httpx.Response(200, json={"choices": [{"message": {"content": '{"questions": [{"quest'}, "finish_reason": "length"}]}, request=httpx.Request("POST", "http://x"))
    install(monkeypatch, env, lambda req, n: bad if n == 1 else completion(unique_questions("ok", 2)))
    assert len(run(2)) == 2


def test_duplicate_across_batches_dropped_and_topped_up(monkeypatch, env):
    shared = make_question("What is the highest dharma in Jainism?")

    def responder(req, n):
        p = payload(req)
        if "avoid_repeating_these_questions" in p and p["required_question_count"] == 1 and "batch_focus" not in p:
            return completion([make_question("A brand new topup question about Paryushan")])
        part = "alpha" if "batch 1 of 2" in p["batch_focus"] else "omega"
        qs = unique_questions(part, 9)
        qs.insert(0, shared if part == "alpha" else make_question("what is the highest dharma in jainism"))
        return completion(qs)

    install(monkeypatch, env, responder)
    result = run(20)
    assert len(result) == 20
    texts = [q.question_text for q in result]
    assert sum("highest dharma" in t.lower() for t in texts) == 1
    assert "A brand new topup question about Paryushan" in texts
    topup = env[1][-1]["json"]
    assert payload(topup)["required_question_count"] == 1
    assert len(payload(topup)["avoid_repeating_these_questions"]) == 19


def test_contained_question_counts_as_duplicate():
    a = qg.GeneratedQuestion.model_validate(make_question("What is ahimsa?"))
    b = qg.GeneratedQuestion.model_validate(make_question("Q: what is ahimsa? (in Jainism)"))
    assert qg._drop_duplicates([a, b]) == [a]


def test_hindi_text_normalization_keeps_matras():
    assert qg._normalize("अहिंसा क्या है?") == "अहिंसा क्या है"


def test_timeout_setting_is_passed_to_httpx(monkeypatch, env):
    env[0].quiz_ai_timeout_seconds = 77.0
    install(monkeypatch, env, lambda req, n: completion(unique_questions("t", 3)))
    run(3)
    assert env[1][0]["timeout"] == 77.0


def test_default_timeout_is_120_seconds():
    assert Settings(database_url="x", supabase_url="http://s").quiz_ai_timeout_seconds == 120.0


def test_rate_limit_retries_once_then_succeeds(monkeypatch, env):
    install(monkeypatch, env, lambda req, n: error(429, {"retry-after": "7"}) if n == 1 else completion(unique_questions("r", 1)))
    assert len(run(1)) == 1
    assert sleeps == [7.0]


def test_rate_limit_wait_is_capped(monkeypatch, env):
    install(monkeypatch, env, lambda req, n: error(429, {"retry-after": "300"}) if n == 1 else completion(unique_questions("r", 1)))
    run(1)
    assert sleeps == [20.0]


@pytest.mark.parametrize("status", [500, 502, 503, 504])
def test_server_error_retries_once_after_three_seconds(monkeypatch, env, status):
    install(monkeypatch, env, lambda req, n: error(status) if n == 1 else completion(unique_questions("s", 1)))
    assert len(run(1)) == 1
    assert sleeps == [3.0]
    assert len(env[1]) == 2


def test_persistent_server_error_raises(monkeypatch, env):
    install(monkeypatch, env, lambda req, n: error(503))
    with pytest.raises(qg.QuizGenerationError):
        run(1)
    assert len(env[1]) == 2


def test_non_retryable_status_is_not_retried(monkeypatch, env):
    install(monkeypatch, env, lambda req, n: error(404))
    with pytest.raises(qg.QuizGenerationError):
        run(1)
    assert len(env[1]) == 1
