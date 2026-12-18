"""Deterministic quality checks for generated MCQ papers.

Used in three places: to reject unusable questions, to give the reviewer agent hints,
and to log a quality report for every generated paper (and in the offline evaluation).
"""

from __future__ import annotations

import re
import unicodedata
from collections import Counter
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.services.quiz_generation import GeneratedQuestion


def normalize(text: str) -> str:
    kept = (" " if ch.isspace() else ch for ch in text if ch.isspace() or unicodedata.category(ch)[0] not in "PS")
    return " ".join("".join(kept).casefold().split())


_STOPWORDS = set(
    "का के की को में से है हैं था थे क्या कौन कौनसा कौनसी कौन-सा कौन-से किस किसे किसको कितने कितनी "
    "निम्न निम्नलिखित इनमें एक और या भी पर तो यह वह ने लिए होता होती होते जाता जाती जाते "
    "the a an of in on to is are was were what which who whom how many following among for and or by with "
    "from as be it this that does do".split()
)


def tokens(text: str) -> set[str]:
    return {token for token in normalize(text).split() if token not in _STOPWORDS and len(token) > 1}


def correct_text(question: GeneratedQuestion) -> str:
    return next(option.text for option in question.options if option.is_correct)


def similar(question: GeneratedQuestion, other_text: str, other_answer: str | None) -> bool:
    """True when `question` asks the same thing as another question (text, and its answer if known)."""
    norm_a, norm_b = normalize(question.question_text), normalize(other_text)
    if not norm_a or not norm_b:
        return False
    if norm_a == norm_b or norm_a in norm_b or norm_b in norm_a:
        return True
    ta, tb = tokens(question.question_text), tokens(other_text)
    if not ta or not tb:
        return False
    overlap = len(ta & tb) / len(ta | tb)
    if overlap >= 0.8:
        return True
    # Same answer and a largely shared stem: the same fact asked twice.
    return other_answer is not None and overlap >= 0.5 and normalize(correct_text(question)) == normalize(other_answer)


# Options that refer to other options break when options are shuffled, and are weak MCQ practice.
_BANNED_OPTION = re.compile(
    r"^(all|none)\b.*\b(above|these|of them)\b|^(both )?(a|b|c|d) (and|और|तथा|व) (a|b|c|d)$|"
    r"उपरोक्त|उपर्युक्त|इनमें से कोई नहीं|इनमें से सभी|^सभी$|^उक्त सभी|^दोनों$|^कोई नहीं$",
    re.IGNORECASE,
)
_SOURCE_REFERENCE = re.compile(
    r"पाठ के (अनुसार|आधार पर)|पाठ में (बताए|दिए)|स्रोत के अनुसार|गद्यांश|according to the (text|passage|lesson|source)|as per the (text|passage|lesson)|in the passage",
    re.IGNORECASE,
)

LINT_MEANINGS = {
    "banned_option": "an option such as 'all/none of the above' that refers to other options",
    "answer_in_stem": "the correct answer's words appear in the question, giving it away",
    "longest_correct": "the correct option is much longer than the distractors, giving it away",
    "source_reference": "the question says 'according to the text', it should stand on its own",
}


def has_banned_option(question: GeneratedQuestion) -> bool:
    return any(_BANNED_OPTION.search(normalize(option.text)) for option in question.options)


def lint(question: GeneratedQuestion) -> list[str]:
    """Issue codes (keys of LINT_MEANINGS) for one question."""
    issues: list[str] = []
    if has_banned_option(question):
        issues.append("banned_option")
    stem = normalize(question.question_text)
    answer = normalize(correct_text(question))
    distractors = [normalize(o.text) for o in question.options if not o.is_correct]
    if len(answer) >= 4 and answer in stem and not any(d and d in stem for d in distractors):
        issues.append("answer_in_stem")
    others = [len(o.text) for o in question.options if not o.is_correct]
    longest_other = max(others)
    if len(correct_text(question)) > 1.6 * longest_other and len(correct_text(question)) - longest_other >= 15:
        issues.append("longest_correct")
    if _SOURCE_REFERENCE.search(question.question_text):
        issues.append("source_reference")
    return issues


def duplicate_pairs(questions: list[GeneratedQuestion]) -> list[tuple[int, int]]:
    pairs = []
    for i, a in enumerate(questions):
        for j in range(i):
            if similar(a, questions[j].question_text, correct_text(questions[j])):
                pairs.append((j + 1, i + 1))
    return pairs


def assess(questions: list[GeneratedQuestion], requested: int | None = None) -> dict:
    """A quality report for a paper; cheap, deterministic, safe to log."""
    issues = {i + 1: lint(q) for i, q in enumerate(questions)}
    positions = Counter(next(o.key for o in q.options if o.is_correct) for q in questions)
    types = Counter(q.question_type or "unknown" for q in questions)
    report = {
        "questions": len(questions),
        "difficulty": dict(Counter(q.difficulty or "unknown" for q in questions)),
        "types": dict(types),
        "distinct_types": len([t for t in types if t != "unknown"]),
        "answer_positions": {key: positions.get(key, 0) for key in "ABCD"},
        "duplicate_pairs": duplicate_pairs(questions),
        "lint": {code: sum(code in found for found in issues.values()) for code in LINT_MEANINGS},
        "lint_by_question": {n: found for n, found in issues.items() if found},
    }
    if requested is not None:
        report["requested"] = requested
    return report
