# System Architecture

This document describes the intended system architecture, including modules that are still on the roadmap. For the implemented subset, see [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md).

## Current MVP decisions

- The home page is a public quiz library. All published quizzes are discoverable; active, upcoming, and past filters, search, and pagination are supported.
- Only teachers and admins sign in. Participants enter a name and mobile number, with no OTP in the current MVP (`STUDENT_OTP_ENABLED=false`). Phone values are unverified and may repeat.
- The API issues an opaque HttpOnly participant session, scores submissions server-side, and enforces one attempt per participant profile per quiz. Switching profiles is allowed, so this is not an identity-proofing control.
- Public leaderboards show full names and scores, never mobile numbers. No quiz codes, passwords, or hidden listings are used.
- The room-oriented architecture below remains a future expansion; the current public quiz attempt model is documented in [DATABASE.md](./DATABASE.md) and [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md).

## 1. Architecture decision

Use a modular monolith with separate deployable processes: - Next.js web
frontend. - FastAPI API server. - Background worker for AI/document
jobs. - Supabase-managed PostgreSQL, Auth and Storage. - Optional
Supabase Realtime for non-authoritative live notifications.

Do not create one microservice per module or agent for the initial
release.

## 2. Technology stack

### Frontend

-   Next.js App Router
-   TypeScript
-   Tailwind CSS
-   shadcn/ui
-   React Hook Form
-   Zod
-   TanStack Query
-   Supabase client only for explicitly permitted client features;
    privileged data access must go through backend APIs.

### Backend

-   Python 3.12+
-   FastAPI
-   Pydantic v2
-   SQLAlchemy 2
-   Alembic
-   PostgreSQL
-   httpx
-   Pytest

### AI and document processing

-   Current implementation: teacher-triggered, synchronous quiz-draft
    generation through Groq's OpenAI-compatible Chat Completions API;
    configure `QUIZ_AI_API_KEY`, `QUIZ_AI_BASE_URL`, and `QUIZ_AI_MODEL`.
    The local model setting is `qwen/qwen3.8-27b`.
-   Current generation validates response structure and MCQ answer
    shape, stores questions as unpublished drafts, and requires teacher
    review; it is not yet an asynchronous multi-agent workflow and
    schema checks do not prove factual correctness.
-   Future direction: provider abstraction and explicit orchestration
    (for example LangGraph) if/when generation needs multi-stage analysis,
    evaluation, retries, or background processing.
-   Pydantic structured output validation.
-   PyMuPDF for PDF text extraction; pdfplumber as a fallback where
    layout extraction is needed.
-   Background worker for long-running generation and extraction.

### Hosting

-   Vercel for Next.js.
-   Render or equivalent container hosting for FastAPI and worker.
-   Supabase for PostgreSQL, Auth (teacher/admin) and Storage.
-   Use paid/production resources for real classroom sessions; free
    services may sleep or impose quotas.

## 3. Logical architecture

``` text
Mobile / Desktop Browser
        |
        v
Next.js Responsive Web App / PWA
        |
        | HTTPS REST API
        v
FastAPI Modular Monolith
  |       |        |         |
  |       |        |         +-- Identity / RBAC
  |       |        +------------ Room / Quiz Engine
  |       +--------------------- Quiz / Question Management
  +----------------------------- AI Orchestrator
        |
        +------ PostgreSQL (Supabase)
        +------ Supabase Storage
        +------ LLM Provider APIs
        +------ Background Worker
        +------ Realtime notifications (optional)
```

## 4. Backend module boundaries

Suggested Python package modules:

-   `auth`: teacher/admin authentication integration, student sessions,
    token lifecycle.
-   `users`: profiles, roles, status and profile updates.
-   `quizzes`: quiz metadata, drafts, versions and lifecycle.
-   `questions`: question bank, options, source references and review.
-   `ai`: generation orchestration, provider adapters, validators and
    jobs.
-   `documents`: upload metadata, extraction and source processing.
-   `rooms`: visibility, passwords, scheduling and room lifecycle.
-   `attempts`: joining, attempt lifecycle, answer persistence and
    submission.
-   `scoring`: server-side scoring and result snapshots.
-   `analytics`: teacher/admin aggregate queries and exports.
-   `notifications`: optional realtime event publishing.
-   `audit`: sensitive action logs.
-   `core`: settings, database, security, exceptions and observability.

Use service and repository layers where they add clarity. Avoid needless
abstraction.

## 5. Identity architecture (staff current; verified student auth is future)

### Teachers and admins

Use Supabase Auth for authentication. Store application role and profile
in the application's `users` / `teacher_profiles` tables. Backend
verifies the Supabase JWT and reads current role/status from the
database. Never rely only on role claims that may be stale.

### Public participants (current MVP)

Participants do not have a login page. They enter a name and mobile number to create an unverified participant profile; OTP is off by default. Duplicate mobile numbers are accepted. The Next.js server stores an opaque API session in an HttpOnly cookie, while PostgreSQL stores only its SHA-256 hash in `participant_sessions`. Browser localStorage never contains the session secret. A participant profile can submit once per quiz; switching profiles is allowed and can bypass this identity-level limit. Public results and leaderboards must never expose mobile numbers.

### Verified student identity (future)

If OTP is re-enabled, verify number ownership before linking/reopening an identity. Do not let a typed mobile number retrieve another person's private history. Student OTP endpoints are feature-flagged by `STUDENT_OTP_ENABLED` and disabled by default.

## 6. Classroom architecture

Classrooms are configurable cohorts/levels created and managed by super admins. Do not hardcode Level 1/Level 2 names. Use many-to-many assignment tables because a teacher may teach multiple classrooms and a student may belong to multiple classrooms.

- `classrooms`: name, description, status, display order and optional academic/session label.
- `classroom_teachers`: teacher-to-classroom assignment.
- `classroom_memberships`: student-to-classroom membership with active dates/status and who assigned it.
- A quiz may target one or more classrooms through `quiz_classrooms`.
- Each room has zero or one `classroom_id`; this is the context for that room.
- Each attempt snapshots the room's classroom ID as `classroom_id_at_attempt` so moving a student later does not rewrite historical reporting.

Students never select a classroom in the join flow. The room link determines its classroom context. A student may join a classroom-targeted room even if not enrolled, unless the room is explicitly restricted. Such participation is recorded as an attempt in that room's classroom context but does not create membership. Reports must distinguish enrolled roster count from distinct non-enrolled/enrolled participants and total attempts.

A reusable quiz can be used across multiple classrooms by creating separate rooms for each classroom. General rooms may have no classroom context.

## 7. Authorization model

Use backend-enforced role and ownership checks: - `super_admin`: global
scope. - `teacher`: own quizzes, rooms and authorized participant
performance. - `student`: own profile, own attempts and released
results.

Every endpoint must declare required role and resource scope. Teacher
ownership checks must be enforced in service/repository queries, not
only in frontend routing.

For admin "view as" or support access, prefer explicit audited support
actions over silently impersonating a user.

## 8. AI workflow

Run AI generation asynchronously.

``` text
Teacher request
    |
    v
Create generation job (queued)
    |
    v
Extract/normalize source
    |
    v
Content analyzer
    |
    v
Question generator
    |
    v
Priority + difficulty evaluator
    |
    v
Quality/source validator
    |
    v
Pydantic schema validation
    |
    v
Persist draft questions + warnings
    |
    v
Teacher review and approval
```

Use a provider adapter so models can be switched without rewriting
agents. Store model/provider identifiers and usage metadata, but never
store API keys in the database or frontend.

Each agent should be a deterministic node with a defined input/output
schema. Use bounded retries. If validation fails, return a job error or
mark questions for review; do not loop indefinitely.

## 9. Background jobs

For the initial system, use a PostgreSQL-backed job table and worker
with row locking / `FOR UPDATE SKIP LOCKED`, or a maintained
database-backed queue library. This avoids adding Redis solely for a
small number of daily generation jobs.

Jobs: - PDF text extraction. - AI question generation. - Export
generation. - Optional analytics aggregation.

Job states: `queued`, `processing`, `succeeded`, `failed`, `cancelled`.
Include attempt count, error code, timestamps and retry policy.

Do not run long LLM calls inside a request/response cycle.

## 10. Quiz and room lifecycle

Quiz: - `draft` - `ready` - `published` - `archived`

Published quiz versions are immutable. Edits after publication create a
new version.

Room: - `scheduled` - `waiting` - `live` - `ended` - `cancelled`

Attempt: - `in_progress` - `submitted` - `auto_submitted` - `expired` -
`voided`

The database is authoritative. Realtime events only notify clients that
state changed.

## 11. Attempt and timer design

At attempt start, store: - `started_at` using UTC. - `deadline_at`
calculated by server. - `quiz_version_id`. - Student ID and room ID. -
Randomized question/option order if enabled.

The client displays time remaining based on server timestamps. It cannot
extend the deadline by changing the device clock.

Answer writes: - Authenticated by student session. - Validate attempt
belongs to student. - Validate attempt remains active and before
deadline. - Validate question belongs to the attempt's quiz version. -
Upsert one answer per attempt/question. - Use server timestamps.

Submission: - Transactionally lock attempt. - If already submitted,
return existing result (idempotent). - If deadline passed, mark
auto-submitted. - Score only on server. - Persist immutable result
snapshot. - Do not send correct answers until result-release policy
permits.

## 12. Realtime

Use Supabase Realtime or a backend WebSocket channel for: - Participant
count. - Participant joined. - Teacher starts/ends room. - Submission
count. - Leaderboard updates where enabled.

Do not broadcast names/mobile numbers unnecessarily. Do not broadcast
answer keys or individual answers. Realtime messages are hints; clients
must refresh authoritative state through APIs.

## 13. Mobile-first frontend structure

Suggested route groups: - `/` public landing and public quiz listing. -
`/room/[code]` room join/waiting/quiz flow. - `/student` student
dashboard/history. - `/teacher` teacher dashboard. -
`/teacher/quizzes/new` quiz authoring. - `/teacher/quizzes/[id]` quiz
editor. - `/teacher/rooms/[id]` live room and results.
- `/teacher/classrooms` assigned classroom list and classroom dashboard.
- `/admin/classrooms` classroom management, assignments and analytics. - `/admin` admin
dashboard. - `/admin/users`, `/admin/teachers`, `/admin/quizzes`,
`/admin/rooms`, `/admin/results`.

Use responsive card layouts. Avoid desktop-only data grids. Provide
bottom navigation for student screens and compact drawer navigation for
teacher/admin screens.

## 14. Deployment

-   Frontend: Vercel.
-   API: Render web service or equivalent.
-   Worker: separate Render background worker using same backend image.
-   Database/storage: Supabase.
-   Secrets: platform secret manager/environment variables.
-   CI: lint, typecheck, tests, migrations check and build.
-   Environments: local, staging, production.

Dockerize API and worker. Keep database migrations explicit and run them
as a release step, not concurrently from every web instance.

## 15. Observability and reliability

-   Structured JSON logs with request/job IDs.
-   Error tracking for frontend and backend.
-   Health and readiness endpoints.
-   Track AI latency, token/cost usage, job failures, API latency, DB
    pool usage and submission failures.
-   Database backups and a documented restore drill.
-   Graceful worker shutdown and retry of transient provider errors.
-   Load test at least 50 concurrent students, including a submission
    burst.
