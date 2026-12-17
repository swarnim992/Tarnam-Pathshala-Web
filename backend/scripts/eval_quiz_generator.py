"""Live evaluation of the AI quiz generator against sample lessons.

Runs the real pipeline (uses QUIZ_AI_* from backend/.env, so it spends API quota: about
4 requests per run with the defaults) and prints timing, request, token and quality numbers.

    cd backend
    .venv/Scripts/python scripts/eval_quiz_generator.py --count 10
    .venv/Scripts/python scripts/eval_quiz_generator.py --lessons tests/fixtures/lessons/hi_*.txt --repeat 2
    .venv/Scripts/python scripts/eval_quiz_generator.py --assess eval-out/hi_jiva_tattva-1.json   # no API calls

Each run's questions and report are saved to --out (default eval-out/, git-ignored).
"""

import argparse
import glob
import json
import logging
import os
import sys
import time
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
os.chdir(BACKEND)
os.environ.setdefault("DATABASE_URL", "postgresql://unused")
os.environ.setdefault("SUPABASE_URL", "http://unused")

from app.services.quiz_generation import GeneratedQuestion, QuizGenerationError, generate_paper  # noqa: E402
from app.services.quiz_quality import assess  # noqa: E402


def print_paper(questions: list[dict]) -> None:
    for n, q in enumerate(questions, 1):
        print(f"\n{n}. [{q.get('question_type')}/{q.get('difficulty')}] {q['question_text']}")
        for o in q["options"]:
            print(f"   {o['key']}{' *' if o['is_correct'] else '  '} {o['text']}")


def summarize(report: dict) -> str:
    quality = report["quality"]
    tokens = report["tokens"]
    return (
        f"{quality['questions']}/{quality.get('requested')} q in {report['seconds']}s "
        f"(plan {report['stages']['plan']}s, write {report['stages']['write']}s, review {report['stages']['review']}s, "
        f"top-up {report['stages']['top_up']}s) | {report['requests']} requests | tokens in {tokens['prompt']} "
        f"(cached {tokens['cached_prompt']}), out {tokens['output']}, thinking {tokens['thinking']} | "
        f"difficulty {quality['difficulty']} | {quality['distinct_types']} types {quality['types']} | "
        f"answers {quality['answer_positions']} | duplicates {quality['duplicate_pairs']} | lint {quality['lint']}"
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--lessons", nargs="*", default=["tests/fixtures/lessons/*.txt"])
    parser.add_argument("--count", type=int, default=10)
    parser.add_argument("--repeat", type=int, default=1)
    parser.add_argument("--pause", type=float, default=5.0, help="seconds between runs (rate limits)")
    parser.add_argument("--out", default="eval-out")
    parser.add_argument("--assess", help="only assess a saved run JSON, no API calls")
    parser.add_argument("--quiet", action="store_true", help="do not print the questions")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    if args.assess:
        data = json.loads(Path(args.assess).read_text(encoding="utf-8"))
        questions = [GeneratedQuestion.model_validate(q) for q in data["questions"]]
        print(json.dumps(assess(questions), ensure_ascii=False, indent=1))
        print_paper(data["questions"])
        return 0

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    out = Path(args.out)
    out.mkdir(exist_ok=True)
    lessons = sorted({path for pattern in args.lessons for path in glob.glob(pattern)})
    results = []
    for path in lessons:
        text = Path(path).read_text(encoding="utf-8")
        language = "en" if Path(path).name.startswith("en_") else "hi"
        for attempt in range(1, args.repeat + 1):
            name = f"{Path(path).stem}-{attempt}"
            if results:
                time.sleep(args.pause)
            try:
                questions, report = generate_paper(
                    title=Path(path).stem, chapter=None, language=language, source_text=text, count=args.count
                )
            except QuizGenerationError as exc:
                print(f"\n=== {name}: FAILED: {exc}")
                results.append({"name": name, "error": str(exc)})
                continue
            dumped = [q.model_dump() for q in questions]
            (out / f"{name}.json").write_text(
                json.dumps({"report": report, "questions": dumped}, ensure_ascii=False, indent=1), encoding="utf-8"
            )
            print(f"\n=== {name}: {summarize(report)}")
            if not args.quiet:
                print_paper(dumped)
            results.append({"name": name, "report": report})

    ok = [r["report"] for r in results if "report" in r]
    print("\n=== SUMMARY")
    for r in results:
        print(f"{r['name']}: " + (summarize(r["report"]) if "report" in r else f"FAILED {r['error']}"))
    if ok:
        avg = sum(r["seconds"] for r in ok) / len(ok)
        print(
            f"{len(ok)}/{len(results)} succeeded | avg {avg:.1f}s | max {max(r['seconds'] for r in ok)}s | "
            f"avg requests {sum(r['requests'] for r in ok) / len(ok):.1f} | "
            f"avg total tokens {sum(r['tokens']['total'] for r in ok) / len(ok):.0f} | "
            f"duplicates {sum(len(r['quality']['duplicate_pairs']) for r in ok)} | "
            f"max easy {max(r['quality']['difficulty'].get('easy', 0) for r in ok)}"
        )
    return 0 if len(ok) == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
