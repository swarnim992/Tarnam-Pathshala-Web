"""Unit tests for the agentic quiz generator. No database needed: run with --noconftest."""

import json
import random
import threading

import httpx
import pytest

from app.core.config import Settings
from app.services import quiz_generation as qg

lock = threading.Lock()
sleeps: list[float] = []


def make_question(text: str, correct_count: int = 1, answer: str | None = None) -> dict:
    return {
        "question_text": text,
        "explanation": "because",
        "options": [
            {"key": key, "text": (answer if n == 0 and answer else f"{text} opt{key}"), "is_correct": n < correct_count}
            for n, key in enumerate("ABCD")
        ],
    }


def reply(data: dict, status: int = 200, headers: dict | None = None) -> httpx.Response:
    usage = {"prompt_tokens": 1000, "completion_tokens": 200, "total_tokens": 1300, "prompt_tokens_details": {"cached_tokens": 600}}
    body = {"choices": [{"message": {"content": json.dumps(data, ensure_ascii=False)}, "finish_reason": "stop"}], "usage": usage}
    return httpx.Response(status, json=body, headers=headers or {}, request=httpx.Request("POST", "http://x/chat/completions"))


def error(status: int, headers: dict | None = None) -> httpx.Response:
    return httpx.Response(status, json={"error": {}}, headers=headers or {}, request=httpx.Request("POST", "http://x"))


def payload(request: dict) -> dict:
    return json.loads(request["messages"][-1]["content"])


TOPICS = ["jiva", "ajiva", "asrava", "bandha", "samvara", "nirjara", "moksha", "ahimsa", "satya", "achaurya",
          "brahmacharya", "aparigraha", "trasa", "sthavara", "dravya", "ratnatraya", "upayoga", "indriya", "sanjni", "kala"]


def plan_reply(count: int, types: list[str] | None = None, difficulty: list[str] | None = None) -> httpx.Response:
    slots = [
        {"id": i + 1, "type": (types or ["classification"])[i % len(types or ["classification"])],
         "difficulty": (difficulty or ["medium"])[i % len(difficulty or ["medium"])], "point": f"point {i}", "angle": "a"}
        for i in range(count)
    ]
    return reply({"teachable_points": ["x"], "slots": slots})


def write_reply(request: dict, prefix: str = "") -> httpx.Response:
    p = payload(request)
    return reply({"questions": [
        {"slot_id": s["id"], **make_question(f"{prefix}Question on {TOPICS[(s['id'] - 1) % len(TOPICS)]} number {s['id']}")}
        for s in p["slots"]
    ]})


def keep_all(request: dict) -> httpx.Response:
    return reply({"reviews": []})


@pytest.fixture
def env(monkeypatch):
    settings = Settings(database_url="x", supabase_url="http://s", quiz_ai_api_key="k", quiz_ai_base_url="http://x", quiz_ai_batch_size=10, quiz_ai_planner=True)
    monkeypatch.setattr(qg, "get_settings", lambda: settings)
    sleeps.clear()
    monkeypatch.setattr(qg.time, "sleep", lambda s: sleeps.append(s))
    monkeypatch.setattr(qg, "_rng", random.Random(7))
    return settings, []


def install(monkeypatch, env, plan=None, write=None, review=None):
    """Route each call by its agent ('task'). Each handler gets (request_json, call_number_for_that_agent)."""
    calls = env[1]
    counters = {"plan": 0, "write": 0, "review": 0}
    handlers = {
        "plan": plan or (lambda req, n: plan_reply(payload(req)["required_question_count"])),
        "write": write or (lambda req, n: write_reply(req)),
        "review": review or (lambda req, n: keep_all(req)),
    }

    def fake_post(url, headers=None, json=None, timeout=None):
        task = payload(json)["task"]
        with lock:
            counters[task] += 1
            number = counters[task]
            calls.append({"task": task, "json": json, "timeout": timeout})
        return handlers[task](json, number)

    monkeypatch.setattr(qg.httpx, "post", fake_post)


def tasks(env) -> list[str]:
    return [c["task"] for c in env[1]]


def run(count, existing=None):
    return qg.generate_questions(title="t", chapter=None, language="hi", source_text="src", count=count, existing_questions=existing)


# ------------------------------------------------------------ pipeline shape


def test_ten_questions_plan_then_parallel_writers_then_review(monkeypatch, env):
    install(monkeypatch, env)
    result = run(10)
    assert len(result) == 10
    assert tasks(env)[0] == "plan" and tasks(env)[-1] == "review"
    writes = [c for c in env[1] if c["task"] == "write"]
    assert sorted(len(payload(c["json"])["slots"]) for c in writes) == [5, 5]


def test_max_parallel_splits_slots_evenly(monkeypatch, env):
    env[0].quiz_ai_max_parallel = 4
    install(monkeypatch, env)
    run(10)
    writes = [c for c in env[1] if c["task"] == "write"]
    assert sorted(len(payload(c["json"])["slots"]) for c in writes) == [2, 2, 3, 3]


def test_writer_gets_other_points_to_avoid_overlap(monkeypatch, env):
    install(monkeypatch, env)
    run(6)
    for call in (c for c in env[1] if c["task"] == "write"):
        p = payload(call["json"])
        mine = {s["point"] for s in p["slots"]}
        assert mine.isdisjoint(p["points_covered_by_other_questions_do_not_repeat"])


def test_planner_easy_cap_is_enforced(monkeypatch, env):
    install(monkeypatch, env, plan=lambda req, n: plan_reply(10, difficulty=["easy"]))
    result = run(10)
    assert sum(q.difficulty == "easy" for q in result) == 2


def test_difficulty_mix():
    assert qg._difficulty_mix(10) == {"easy": 2, "medium": 5, "hard": 3}
    assert qg._difficulty_mix(5) == {"easy": 1, "medium": 2, "hard": 2}
    assert qg._difficulty_mix(20)["easy"] == 2
    assert qg._difficulty_mix(1)["easy"] == 0


def test_planner_failure_falls_back_to_freeform_writers(monkeypatch, env):
    install(monkeypatch, env, plan=lambda req, n: error(404))
    result = run(5)
    assert len(result) == 5
    write = next(c for c in env[1] if c["task"] == "write")
    assert "note" in payload(write["json"])


def test_short_planner_is_padded(monkeypatch, env):
    install(monkeypatch, env, plan=lambda req, n: plan_reply(3))
    assert len(run(5)) == 5


def test_agentic_off_skips_planner_and_reviewer(monkeypatch, env):
    env[0].quiz_ai_agentic = False
    install(monkeypatch, env)
    assert len(run(5)) == 5
    assert set(tasks(env)) == {"write"}


# ------------------------------------------------------------ reviewer


def test_reviewer_drop_is_replaced_by_topup(monkeypatch, env):
    install(monkeypatch, env, review=lambda req, n: reply({"reviews": [{"id": 2, "verdict": "drop", "reason": "duplicate of 1"}]}))
    result = run(5)
    assert len(result) == 5
    topup = [c for c in env[1] if c["task"] == "write"][-1]
    p = payload(topup["json"])
    assert len(p["slots"]) == 1 and len(p["avoid_repeating_these_questions"]) == 4


def test_reviewer_revision_replaces_question_and_easy_becomes_medium(monkeypatch, env):
    revised = make_question("A harder scenario question about samvara")
    install(
        monkeypatch,
        env,
        plan=lambda req, n: plan_reply(3, difficulty=["easy"]),
        review=lambda req, n: reply({"reviews": [{"id": 1, "verdict": "revise", "reason": "too easy", "revised": revised}]}),
    )
    result = run(3)
    texts = [q.question_text for q in result]
    assert "A harder scenario question about samvara" in texts
    assert next(q for q in result if q.question_text == revised["question_text"]).difficulty == "medium"


def test_invalid_revision_keeps_original(monkeypatch, env):
    bad = make_question("Broken revision", correct_count=2)
    install(monkeypatch, env, review=lambda req, n: reply({"reviews": [{"id": 1, "verdict": "revise", "revised": bad}]}))
    result = run(3)
    assert "Broken revision" not in [q.question_text for q in result]
    assert len(result) == 3


def test_reviewer_failure_keeps_draft(monkeypatch, env):
    install(monkeypatch, env, review=lambda req, n: error(400))
    assert len(run(4)) == 4


def test_review_skipped_when_budget_is_short(monkeypatch, env):
    env[0].quiz_ai_total_budget_seconds = 10
    install(monkeypatch, env)
    assert len(run(3)) == 3
    assert "review" not in tasks(env)


def test_existing_quiz_questions_are_sent_and_not_repeated(monkeypatch, env):
    install(monkeypatch, env)
    existing = ["Question on jiva number 1"]
    result = run(3, existing=existing)
    assert "Question on jiva number 1" not in [q.question_text for q in result]
    assert len(result) == 3
    assert payload(env[1][0]["json"])["questions_already_in_quiz_do_not_plan_these_points"] == existing
    review = next(c for c in env[1] if c["task"] == "review")
    assert payload(review["json"])["questions_already_in_quiz"] == existing


# ------------------------------------------------------------ writers


def test_missing_slots_are_retried_once(monkeypatch, env):
    def write(req, n):
        p = payload(req)
        if n == 1:
            p["slots"] = p["slots"][:1]
            return reply({"questions": [{"slot_id": p["slots"][0]["id"], **make_question("Only one about jiva")}]})
        return write_reply(req, prefix="retry ")

    env[0].quiz_ai_agentic = False
    install(monkeypatch, env, write=write)
    assert len(run(3)) == 3
    assert [len(payload(c["json"])["slots"]) for c in env[1]] == [3, 2]


def test_invalid_question_dropped_and_replaced(monkeypatch, env):
    def write(req, n):
        p = payload(req)
        if n == 1:
            return reply({"questions": [
                {"slot_id": p["slots"][0]["id"], **make_question("good one about jiva")},
                {"slot_id": p["slots"][1]["id"], **make_question("bad one about ajiva", correct_count=2)},
            ]})
        return write_reply(req, prefix="replacement ")

    env[0].quiz_ai_agentic = False
    install(monkeypatch, env, write=write)
    assert len(run(2)) == 2


def test_repeated_option_text_is_invalid():
    q = make_question("Which?")
    q["options"][1]["text"] = q["options"][2]["text"]
    assert qg._parse_question(q) is None


def test_unparseable_writer_is_retried(monkeypatch, env):
    bad = httpx.Response(200, json={"choices": [{"message": {"content": '{"questions": [{"quest'}, "finish_reason": "length"}]}, request=httpx.Request("POST", "http://x"))
    env[0].quiz_ai_agentic = False
    install(monkeypatch, env, write=lambda req, n: bad if n == 1 else write_reply(req))
    assert len(run(2)) == 2


def test_still_short_raises(monkeypatch, env):
    install(monkeypatch, env, write=lambda req, n: reply({"questions": []}))
    with pytest.raises(qg.QuizGenerationError):
        run(5)


def test_duplicate_across_writers_dropped_and_topped_up(monkeypatch, env):
    def write(req, n):
        p = payload(req)
        out = []
        for s in p["slots"]:
            text = f"Question on {TOPICS[s['id'] % len(TOPICS)]} item {s['id']}"
            if s["id"] in (1, 4):
                text = "What is the highest dharma in Jainism?" if s["id"] == 1 else "what is the highest dharma in jainism"
            out.append({"slot_id": s["id"], **make_question(text)})
        return reply({"questions": out})

    install(monkeypatch, env, write=write)
    result = run(6)
    assert len(result) == 6
    assert sum("highest dharma" in q.question_text.lower() for q in result) == 1


# ------------------------------------------------------------ duplicates


def test_contained_question_counts_as_duplicate():
    a = qg.GeneratedQuestion.model_validate(make_question("What is ahimsa?"))
    b = qg.GeneratedQuestion.model_validate(make_question("Q: what is ahimsa? (in Jainism)"))
    assert qg._drop_duplicates([a, b]) == [a]


def test_reworded_hindi_question_counts_as_duplicate():
    a = qg.GeneratedQuestion.model_validate(make_question("स्थावर जीवों के कितने भेद होते हैं?", answer="पाँच"))
    b = qg.GeneratedQuestion.model_validate(make_question("स्थावर जीवों के भेद कितने हैं?", answer="पाँच"))
    assert qg._drop_duplicates([a, b]) == [a]


def test_different_questions_are_kept():
    a = qg.GeneratedQuestion.model_validate(make_question("स्थावर जीवों के कितने भेद होते हैं?", answer="पाँच"))
    b = qg.GeneratedQuestion.model_validate(make_question("कर्मों का आत्मा की ओर आना क्या कहलाता है?", answer="आस्रव"))
    assert len(qg._drop_duplicates([a, b])) == 2


def test_hindi_text_normalization_keeps_matras():
    assert qg._normalize("अहिंसा क्या है?") == "अहिंसा क्या है"


# ------------------------------------------------------------ options


def test_correct_answers_are_spread_over_abcd(monkeypatch, env):
    install(monkeypatch, env)
    result = run(8)
    positions = [next(o.key for o in q.options if o.is_correct) for q in result]
    assert sorted(positions) == list("AABBCCDD")
    for q in result:
        assert [o.key for o in q.options] == list("ABCD")


def test_numeric_options_are_sorted():
    q = qg.GeneratedQuestion.model_validate({
        "question_text": "कितने?", "explanation": "e",
        "options": [{"key": "A", "text": "५", "is_correct": True}, {"key": "B", "text": "2", "is_correct": False},
                    {"key": "C", "text": "7 भेद", "is_correct": False}, {"key": "D", "text": "3", "is_correct": False}],
    })
    qg._arrange_options([q], random.Random(1))
    assert [o.text for o in q.options] == ["2", "3", "५", "7 भेद"]
    assert q.options[2].is_correct and q.options[2].key == "C"


# ------------------------------------------------------------ transport


def test_timeout_setting_is_passed_to_writers(monkeypatch, env):
    env[0].quiz_ai_timeout_seconds = 77.0
    install(monkeypatch, env)
    run(3)
    assert all(c["timeout"] == 77.0 for c in env[1] if c["task"] == "write")
    assert next(c for c in env[1] if c["task"] == "plan")["timeout"] == 60.0


def test_default_timeout_is_120_seconds():
    assert Settings(database_url="x", supabase_url="http://s").quiz_ai_timeout_seconds == 120.0


def test_rate_limit_retries_once_then_succeeds(monkeypatch, env):
    env[0].quiz_ai_agentic = False
    install(monkeypatch, env, write=lambda req, n: error(429, {"retry-after": "7"}) if n == 1 else write_reply(req))
    assert len(run(1)) == 1
    assert sleeps == [7.0]


def test_long_rate_limit_wait_is_a_quota_error(monkeypatch, env):
    env[0].quiz_ai_agentic = False
    install(monkeypatch, env, write=lambda req, n: error(429, {"retry-after": "300"}) if n == 1 else write_reply(req))
    with pytest.raises(qg.QuizQuotaError):
        run(1)
    assert sleeps == []


@pytest.mark.parametrize("status", [500, 502, 503, 504])
def test_server_error_retries_once_after_three_seconds(monkeypatch, env, status):
    env[0].quiz_ai_agentic = False
    install(monkeypatch, env, write=lambda req, n: error(status) if n == 1 else write_reply(req))
    assert len(run(1)) == 1
    assert sleeps == [3.0]
    assert len(env[1]) == 2


def test_persistent_server_error_raises(monkeypatch, env):
    env[0].quiz_ai_agentic = False
    install(monkeypatch, env, write=lambda req, n: error(503))
    with pytest.raises(qg.QuizGenerationError, match="AI question generation failed"):
        run(1)


def test_non_retryable_status_is_not_retried(monkeypatch, env):
    env[0].quiz_ai_agentic = False
    install(monkeypatch, env, write=lambda req, n: error(404))
    with pytest.raises(qg.QuizGenerationError):
        run(1)
    assert len(env[1]) == 1


def gemini_429(message: str, delay: str | None = None) -> httpx.Response:
    details = [{"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": delay}] if delay else []
    body = [{"error": {"code": 429, "message": message, "status": "RESOURCE_EXHAUSTED", "details": details}}]
    return httpx.Response(429, json=body, request=httpx.Request("POST", "http://x"))


def test_daily_quota_is_not_retried_and_raises_quota_error(monkeypatch, env):
    daily = gemini_429("Generate content requests per day limit exceeded on Free Tier.", "9000s")
    install(monkeypatch, env, plan=lambda req, n: daily, write=lambda req, n: daily, review=lambda req, n: daily)
    with pytest.raises(qg.QuizQuotaError):
        run(5)
    assert len(env[1]) == 1 and sleeps == []


def test_quota_on_reviewer_keeps_the_draft(monkeypatch, env):
    install(monkeypatch, env, review=lambda req, n: gemini_429("Requests per day limit exceeded"))
    assert len(run(4)) == 4


def test_short_retry_delay_in_body_is_honoured(monkeypatch, env):
    env[0].quiz_ai_agentic = False
    install(monkeypatch, env, write=lambda req, n: gemini_429("per minute", "12s") if n == 1 else write_reply(req))
    assert len(run(1)) == 1
    assert sleeps == [12.0]



# ------------------------------------------------------------ tokens, caching, report


def test_every_agent_shares_the_same_cacheable_prefix(monkeypatch, env):
    install(monkeypatch, env)
    run(4)
    prefixes = {json.dumps(c["json"]["messages"][:2], ensure_ascii=False) for c in env[1]}
    assert len(prefixes) == 1
    assert all("src" not in c["json"]["messages"][-1]["content"] for c in env[1])
    assert "src" in env[1][0]["json"]["messages"][1]["content"]


def test_report_counts_requests_tokens_and_quality(monkeypatch, env):
    install(monkeypatch, env)
    questions, report = qg.generate_paper(title="t", chapter=None, language="hi", source_text="src", count=6)
    assert len(questions) == 6
    assert report["requests"] == 4 and report["requests_by_agent"] == {"plan": 1, "write": 2, "review": 1}
    assert report["tokens"] == {"prompt": 4000, "cached_prompt": 2400, "output": 800, "thinking": 400, "total": 5200}
    assert report["quality"]["questions"] == 6 and report["quality"]["duplicate_pairs"] == []
    assert sum(report["quality"]["answer_positions"].values()) == 6


def test_report_on_failure_is_logged(monkeypatch, env, caplog):
    install(monkeypatch, env, write=lambda req, n: reply({"questions": []}))
    with caplog.at_level("WARNING"), pytest.raises(qg.QuizGenerationError):
        run(3)
    assert any("AI quiz run failed" in r.message and '"requests"' in r.message for r in caplog.records)


# ------------------------------------------------------------ consistency guards


def slot(i, type_, point="p"):
    return qg.Slot(id=i, type=type_, difficulty="medium", point=point)


def test_rebalance_caps_overused_types():
    slots = [slot(i, "concept") for i in range(10)]
    qg._rebalance_types(slots, 10)
    counts = {t: [s.type for s in slots].count(t) for t in {s.type for s in slots}}
    assert max(counts.values()) <= 3
    assert len(counts) >= 4


def test_rebalance_caps_number_questions():
    slots = [slot(i, "number") for i in range(3)] + [slot(i + 3, "concept") for i in range(2)]
    qg._rebalance_types(slots, 5)
    assert [s.type for s in slots].count("number") == 1


def test_rebalance_adds_classification_when_the_point_is_about_types():
    slots = [slot(1, "concept", "स्थावर जीवों के पाँच भेद"), slot(2, "reason"), slot(3, "statement")]
    qg._rebalance_types(slots, 3)
    assert slots[0].type == "classification"


def test_all_of_the_above_option_is_rejected():
    for text in ["उपरोक्त सभी", "All of the above", "इनमें से कोई नहीं", "A और B"]:
        q = make_question("Which one?")
        q["options"][3]["text"] = text
        assert qg._parse_question(q) is None, text


def test_reviewer_receives_automatic_checks(monkeypatch, env):
    def write(req, n):
        p = payload(req)
        out = []
        for s in p["slots"]:
            q = make_question(f"Question on {TOPICS[s['id']]} number {s['id']}")
            if s["id"] == 1:
                q["question_text"] = "पाठ के अनुसार संवर क्या है?"
            out.append({"slot_id": s["id"], **q})
        return reply({"questions": out})

    install(monkeypatch, env, write=write)
    run(3)
    review = next(c for c in env[1] if c["task"] == "review")
    checks = payload(review["json"])["automatic_checks"]
    assert list(checks) == ["1"] and "according to the text" in checks["1"][0]


# ------------------------------------------------------------ quality report


def q(text, answer, others=("x1", "x2", "x3"), qtype="concept", difficulty="medium"):
    options = [{"key": "A", "text": answer, "is_correct": True}] + [
        {"key": k, "text": t, "is_correct": False} for k, t in zip("BCD", others)
    ]
    return qg.GeneratedQuestion.model_validate(
        {"question_text": text, "explanation": "e", "options": options, "question_type": qtype, "difficulty": difficulty}
    )


def test_lint_answer_in_stem_and_long_correct_option():
    from app.services.quiz_quality import lint

    assert "answer_in_stem" in lint(q("आते हुए कर्मों को रोकना संवर कहलाता है, तो संवर क्या है?", "संवर"))
    assert "longest_correct" in lint(q("Why?", "Because the source explains it at great length here", ("a", "b", "c")))
    assert lint(q("कर्मों का आत्मा की ओर आना क्या है?", "आस्रव", ("बंध", "संवर", "निर्जरा"))) == []


def test_assess_reports_duplicates_types_and_positions():
    from app.services.quiz_quality import assess

    paper = [
        q("स्थावर जीवों के कितने भेद होते हैं?", "पाँच", ("दो", "चार", "छह"), "number", "easy"),
        q("स्थावर जीवों के भेद कितने हैं?", "पाँच", ("दो", "चार", "छह"), "number"),
        q("कर्मों का आत्मा की ओर आना क्या है?", "आस्रव", ("बंध", "संवर", "निर्जरा"), "concept", "hard"),
    ]
    report = assess(paper, 3)
    assert report["duplicate_pairs"] == [(1, 2)]
    assert report["types"] == {"number": 2, "concept": 1} and report["distinct_types"] == 2
    assert report["difficulty"] == {"easy": 1, "medium": 1, "hard": 1}
    assert report["answer_positions"] == {"A": 3, "B": 0, "C": 0, "D": 0}


def test_failed_writer_is_refilled_from_its_slots_before_review(monkeypatch, env):
    def write(req, n):
        if n == 1:
            raise httpx.ReadTimeout("slow")
        return write_reply(req, prefix=f"w{n} ")

    install(monkeypatch, env, write=write)
    result = run(6)
    assert len(result) == 6
    review = next(c for c in env[1] if c["task"] == "review")
    assert len(payload(review["json"])["draft_paper"]) == 6
    refill = [c for c in env[1] if c["task"] == "write"][-1]
    assert all(s["point"].startswith("point") for s in payload(refill["json"])["slots"])
    assert tasks(env)[-1] == "review"



# ------------------------------------------------------------ default flow: code blueprint, no planner call


def test_default_flow_is_one_writer_and_one_reviewer_for_ten(monkeypatch, env):
    env[0].quiz_ai_planner = False
    install(monkeypatch, env)
    result = run(10)
    assert len(result) == 10
    assert tasks(env) == ["write", "review"]
    p = payload(env[1][0]["json"])
    assert len(p["slots"]) == 10 and "choose the points" in p["note"]
    assert all(s["type"] and s["difficulty"] for s in p["slots"])


def test_twenty_questions_use_two_writers_on_different_parts(monkeypatch, env):
    env[0].quiz_ai_planner = False
    install(monkeypatch, env, write=lambda req, n: write_reply(req, prefix=f"w{n} "))
    assert len(run(20)) == 20
    notes = sorted(payload(c["json"])["note"] for c in env[1] if c["task"] == "write")
    assert len(notes) == 2 and "part 1 of 2" in notes[0] and "part 2 of 2" in notes[1]


def test_writer_reported_type_is_kept_with_code_blueprint(monkeypatch, env):
    env[0].quiz_ai_planner = False

    def write(req, n):
        p = payload(req)
        return reply({"questions": [
            {"slot_id": s["id"], "type": "matching", **make_question(f"Question on {TOPICS[s['id']]} number {s['id']}")}
            for s in p["slots"]
        ]})

    install(monkeypatch, env, write=write)
    assert {q.question_type for q in run(3)} == {"matching"}


@pytest.mark.parametrize("count", [1, 3, 5, 10, 15, 20])
def test_code_blueprint_structure(count):
    source = "जीव के दो भेद हैं - त्रस और स्थावर।"
    slots = qg._code_blueprint(count, source)
    types = [s.type for s in slots]
    difficulty = [s.difficulty for s in slots]
    mix = qg._difficulty_mix(count)
    assert len(slots) == count
    assert difficulty.count("easy") == mix["easy"] and difficulty.count("hard") == mix["hard"]
    assert types[0] == "classification"
    assert len(set(types)) >= min(count, 5)
    assert max(types.count(t) for t in set(types)) <= max(2, -(-count // 4))
    assert types.count("number") <= max(0, count // 10)
    hard_type_slots = sum(t in qg._HARD_TYPES for t in types)
    assert sum(t in qg._HARD_TYPES for t, d in zip(types, difficulty) if d == "hard") == min(mix["hard"], hard_type_slots)


def test_code_blueprint_has_no_classification_without_one_in_the_lesson():
    assert "classification" not in [s.type for s in qg._code_blueprint(10, "Ahimsa means non-violence.")]


@pytest.mark.parametrize("stem", ["पाठ के अनुसार संवर क्या है?", "पाठ के आधार पर रोहन किस नियम का पालन करता है?", "According to the passage, what is ahimsa?"])
def test_source_reference_is_flagged(stem):
    from app.services.quiz_quality import lint

    assert "source_reference" in lint(q(stem, "उत्तर", ("क", "ख", "ग")))
