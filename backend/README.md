# Tarnam Pathshala API

FastAPI service. API endpoints are versioned under `/api/v1`.

The current endpoint inventory and not-yet-implemented target features are documented in [../IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md). `API_SPEC.md` describes the full planned contract.

Set `SUPABASE_SECRET_KEY` in the backend environment to enable super-admin teacher creation and teacher password resets. This is the current Supabase server-side key; `SUPABASE_SERVICE_ROLE_KEY` remains supported as a legacy fallback. Never expose either key to the frontend. Teacher creation provisions both the Supabase Auth account and the matching active `public.users` teacher profile.

## Local development

1. Copy `backend/.env.example` to `backend/.env` and fill in a Supabase URL and PostgreSQL connection string. Keep this file out of source control.
2. Create/activate a Python 3.12+ virtual environment and install the project in editable mode:

```powershell
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -e .
```

3. Apply the explicit schema migration and start the development server:

```powershell
alembic upgrade head
fastapi dev app/main.py
```

Health endpoint: `GET /api/v1/health`. API docs: `/docs` while the development server is running.

Teacher/admin JWTs are verified against Supabase Auth JWKS using asymmetric project signing keys. For a legacy HS256 project, set `SUPABASE_JWT_SECRET` only in the backend secret environment. The API then looks up the current user role and status in the application `users` table on every request. Provision accounts through the trusted admin process before granting access; a Supabase Auth account by itself does not grant application access.

Quiz drafts are private to their owner. Draft updates and question mutations use optimistic quiz `version` checks. Teachers can add, edit, and remove draft MCQs through the question endpoints. Teacher question reads include answer keys for authoring; student endpoints must use a separate safe response schema and must never serialize `is_correct` before results are released.

Classes are tags on quizzes: super admins create, edit and archive classes and assign teachers at `/admin/classrooms`. A quiz may carry a `classroom_id` (null means public, for everyone). A teacher may tag only classes they are assigned to; a super admin may tag any active class. There is no roster or student enrollment. Apply schema changes with `alembic upgrade head`.

Public quiz participation currently collects a name and mobile number without OTP. The API creates an unverified participant and returns an opaque API session whose hash is stored in `participant_sessions`; the Next.js server keeps the raw token in an HttpOnly cookie and forwards it server-to-server. There are no student OTP/claim endpoints. Never treat an unverified mobile number as proof of identity.

Quiz authors can save private pasted-text sources and must link each question to a source. Publishing snapshots quiz metadata, questions, options and source labels into immutable version tables. The public quiz API serves safe question options, accepts one submission per participant profile per quiz, scores on the server, and exposes full-name-only leaderboards. PDF upload/storage, per-attempt timers and resumable attempts are not implemented yet.

Quiz timing is computed on read (`app/services/quiz_timing.py`): a quiz opens at `starts_at` or publish time and closes at open time + `duration_minutes` if set, or when a teacher ends it. Answer keys and explanations are only returned once a quiz is past.

## Tests

The suite runs against a real PostgreSQL database (it uses `alembic upgrade head` to build the schema, so migrations are exercised too). The test database is wiped on start, so point it at a disposable database:

```bash
pip install -e ".[dev]"
createdb tarnam_test   # or any empty database
export TEST_DATABASE_URL=postgresql+psycopg://USER:PASSWORD@localhost/tarnam_test
pytest
```

If `TEST_DATABASE_URL` is unset it defaults to `postgresql+psycopg://tarnam:tarnam@localhost/tarnam_test`. Authentication is stubbed in tests with an `X-Test-User` header; no Supabase project is needed.

## AI-assisted quiz generation (Gemini)

Question generation uses any OpenAI-compatible Chat Completions API; Google Gemini is the recommended default. Create a key in Google AI Studio (aistudio.google.com, **Get API key**) and configure these variables in `backend/.env` (or the backend deployment's environment settings):

```dotenv
QUIZ_AI_API_KEY=your_gemini_api_key
QUIZ_AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
QUIZ_AI_MODEL=gemini-3.5-flash
QUIZ_AI_REASONING_EFFORT=low   # limits thinking tokens
QUIZ_AI_MAX_TOKENS=8192
QUIZ_AI_BATCH_SIZE=10
QUIZ_AI_TIMEOUT_SECONDS=120
```

`gemini-2.5-flash` is not available to newly created keys (the API returns 404), so use `gemini-3.5-flash`.

Question generation is an agentic pipeline that works like a senior pathshala teacher setting a paper (`app/services/quiz_generation.py`, prompts in `app/services/quiz_prompts.py`):

1. **Blueprint (in code, no request):** every question gets a type (types/kinds with list options, "which is NOT", scenario, correct statement, matching, order, reason, fill in the blank, ...) and a difficulty. Only 1-2 are easy, about 40% of the rest are hard, and a types/kinds question is included whenever the lesson teaches a classification.
2. **Writer** writes the paper from the blueprint, choosing one distinct point of the lesson per question (one call for up to `QUIZ_AI_BATCH_SIZE` questions; 20 questions = 2 parallel calls on different halves of the lesson). Missing or invalid questions are retried once; a failed call is re-written before the review.
3. **Reviewer** checks the whole paper like a second examiner: wrong answers, more than one correct option, duplicates (also against questions already in the draft quiz), extra trivial questions. It rewrites or drops questions.
4. **Top-up** writes replacements for anything dropped. Near-duplicates are also removed in code, and the correct answers are spread evenly over A-D (numeric options in ascending order).

A 10-question quiz normally takes 2 requests (writer, reviewer). `QUIZ_AI_PLANNER=true` adds a planner request that also picks every question's point up front (writers then run in parallel, `QUIZ_AI_MAX_PARALLEL`); it is off because on Gemini it was the slowest and least reliable step (45-60 s, often timing out) without a measurable quality gain. The Gemini free tier allows only 20 requests a day per model (about 10 quizzes); enable billing on the key for real use.

Cost and consistency: every request starts with the same system prompt (role, question types, difficulty levels) and the same lesson message, so the provider can cache that prefix across the planner, writer and reviewer calls; only the short task message differs. The structure of the paper is also checked in code, not left to the model: the easy-question cap, a maximum per question type, at most one "how many" question per ten, a types/kinds question when the lesson teaches a classification, and no "all/none of the above" options. A deterministic quality check (`app/services/quiz_quality.py`) flags answers given away in the question, a correct option much longer than the others, and "according to the text"; its findings go to the reviewer. Every run logs one `AI quiz report` line with timings, request count, tokens (prompt, cached, output, thinking) and the paper's quality numbers.

To measure the generator on the sample lessons in `tests/fixtures/lessons/` (uses real API quota): `.venv/Scripts/python scripts/eval_quiz_generator.py --count 10`. `--assess <file>` re-checks a saved run without calling the API. Unit tests for the generator need no database: `pytest tests/test_quiz_generation_batching.py --noconftest`.

If the planner (when enabled) fails, the code blueprint is used; if the reviewer fails or `QUIZ_AI_TOTAL_BUDGET_SECONDS` (default 240) is nearly used up, the review or top-up is skipped. `QUIZ_AI_AGENTIC=false` turns off the reviewer (and planner). A short rate limit (429) or transient server error (500/502/503/504) is retried once, after the provider's retry delay or 3 seconds; an exhausted quota (e.g. the daily limit) is not retried and the teacher sees "usage limit reached, try again later" (HTTP 429). Alternative (free Groq tier has low token limits): `QUIZ_AI_BASE_URL=https://api.groq.com/openai/v1`, `QUIZ_AI_MODEL=qwen/qwen3.8-27b`, and leave `QUIZ_AI_REASONING_EFFORT` empty. The API key is required. Never put it in frontend environment variables or commit `.env`.

Textbook photo transcription uses an OpenAI-compatible vision endpoint. You may set `OCR_AI_API_KEY`, `OCR_AI_BASE_URL`, and `OCR_AI_MODEL` separately. If these are omitted, the quiz AI key, base URL and model are reused (Gemini reads images, so no separate OCR settings are needed). Use a vision-capable model for OCR; photo contents are sent to that provider only after the teacher selects **Extract selected text**. Images are cropped in the browser and are not stored by this application.

In the teacher quiz editor, save pasted source material first, then use **Generate questions** to choose that saved source and request 1–20 MCQs. The backend sends the selected source as reference material, asks the model to ignore instructions embedded in the source, and validates the response structure, four A–D choices, and exactly one marked answer. Generated questions are linked to the source and added as **unpublished drafts**; teachers must review and may edit them before publishing. Structural validation cannot guarantee factual correctness, so source-grounded teacher review is required.

The endpoint is `POST /api/v1/quizzes/{quiz_id}/generate-questions` with `{ "quiz_version": 1, "source_id": "<saved-source-uuid>", "count": 5 }`. It runs synchronously in the API request (each provider call has a 90-second timeout; large requests make several calls), not through a background job. The optimistic quiz version is checked after generation to avoid writing against a draft changed while the model request was running.

