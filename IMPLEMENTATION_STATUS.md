# Implementation Status

This file records what is implemented in the repository today. The product and architecture documents describe the broader target; an endpoint listed in [API_SPEC.md](./API_SPEC.md) is not necessarily live unless it is listed below or has a matching route in `backend/app/api/v1/routes/`.

## Current public participation flow

- The public home is `/`: a Hindi-first, large-type page (ivory/saffron/maroon design, Jain-flag strip, A+ text-size toggle, हिंदी/English switch) with today's active quiz cards, class chips (`?classroom_id=`), Upcoming and Past sections and a "show older" link (`?older=1`). There is no search box.
- Participant flow: join page ("क्या आप <name> जी हैं?" / "कोई और?" or name + 10-digit Indian mobile with Hindi validation errors) -> `/quizzes/{id}/take` (one question per screen, progress bar, Back/Next, countdown to `ends_at` with aria-live warnings, review and confirm steps; answers kept in `sessionStorage` and sent in one request) -> result page (score, rank, answer review with explanations once released, otherwise the close time, WhatsApp share link, "someone else", top-10 leaderboard). Past quiz pages list questions with correct answers and explanations.
- `/leaderboard` is the monthly class leaderboard (class chips, month navigation). All participant strings live in `frontend/src/lib/i18n`.
- Published quizzes are public; there are no room codes, passwords, or hidden quiz listings.
- Participants start with a name and mobile number. There is no login, OTP or roster: profiles and sessions are unverified, duplicate mobile numbers are allowed and the number is never shown publicly.
- A random opaque session token is held in an HttpOnly cookie. The API stores its hash in `participant_sessions`.
- Each participant profile can submit one attempt per quiz. Because identity is not verified, a person can intentionally switch to another profile/name and submit another attempt; this is an acknowledged MVP limitation, not identity verification.
- Scores are calculated by the API from immutable published answer keys. Public leaderboards show full names and scores only (top 100).
- Quizzes can carry a **class tag** (e.g. बाल वर्ग, युवा वर्ग, प्रौढ़ वर्ग, साप्ताहिक) or none ("सभी के लिए / Public"). A class is only a label on the quiz; there are no rosters or per-class membership.
- **Timing** (status is computed on read, no background job): a quiz opens at `starts_at` (upcoming before it) or at publish time; if `duration_minutes` is set it closes automatically at open time + duration; otherwise a teacher ends it with `POST /quizzes/{id}/end`. A scheduled quiz can be opened early with `POST /quizzes/{id}/start` (duration then counts from that moment). Attempts are rejected once the quiz is past. Past quizzes keep their leaderboards.
- **Answers only after close**: while a quiz is upcoming or active, question, option and attempt-result responses omit `is_correct` and `explanation`. Once it is past, the result and past-question endpoints include correctness and explanations. The score itself is shown immediately.

Implemented public API routes are registered in `backend/app/api/v1/routes/public_quizzes.py` and `students.py`:

- `GET /api/v1/public/quizzes` (`status`, `search`, `classroom_id` = a class id or `public`, `page`, `page_size`)
- `GET /api/v1/public/classrooms` (active classes for filter chips)
- `GET /api/v1/public/leaderboard/monthly` (`classroom_id` = id or `public`, `month` = `YYYY-MM` in Asia/Kolkata; sums scores per participant over past quizzes opened in that month, names only, top 50)
- `GET /api/v1/public/quizzes/{quiz_id}`
- `GET /api/v1/public/quizzes/{quiz_id}/questions` (active quiz and participant session required)
- `GET /api/v1/public/quizzes/{quiz_id}/leaderboard`
- `GET /api/v1/public/quizzes/{quiz_id}/my-attempt`
- `POST /api/v1/students/guest-session`
- `POST /api/v1/public/quizzes/{quiz_id}/attempts`
- `GET /api/v1/public/attempts/{attempt_id}` (own session only; attempt responses include `rank` on the quiz leaderboard)
- `POST /api/v1/quizzes/{quiz_id}/end` and `POST /api/v1/quizzes/{quiz_id}/start` (quiz owner or super-admin)

## Implemented

### Teacher and administrator access

- Teacher/admin email and password sign-in uses Supabase Auth.
- The Next.js server stores the Supabase session in server-managed cookies.
- FastAPI verifies the Supabase JWT and checks the active profile and current role in `public.users` on protected requests.
- `GET /api/v1/auth/me` returns the current teacher/admin profile.
- Super admins land on `/admin/classrooms`; teachers land on `/teacher`.
- Admins can create teacher accounts with an initial password and reset teacher passwords from the classroom administration panel. Teachers and admins can change their own passwords at `/teacher/settings`.
- Super admins can also use the teacher workspace, create quizzes, and be assigned to classrooms as teaching accounts.
- Admin teacher provisioning requires backend-only `SUPABASE_SERVICE_ROLE_KEY`; the key is never sent to the frontend.

### Quiz drafts, sources, and publishing

- Teachers can create, list, read, and update their own quiz drafts, including `classroom_id` (class tag; a teacher may only use a class they are assigned to, a super admin any active class) and `duration_minutes`. Teacher quiz responses include `classroom_id`, `classroom_name`, computed `state` and `ends_at`. Super admins have global quiz visibility.
- Draft updates and question/source mutations use the quiz `version` to reject stale writes.
- Teachers can add, edit, and remove four-option multiple-choice questions. A question must reference a saved source in the same quiz and has exactly one correct option.
- Teachers can save, list, and remove pasted-text sources. Text is stored in PostgreSQL, limited to 100,000 characters per source, and is only accessible through owner-scoped teacher APIs.
- Teachers can scan or upload a textbook photo in the quiz editor, crop the relevant region in the browser, and extract Hindi/English text through `POST /api/v1/quizzes/extract-text`. The returned text is appended to the editable source field; images are not stored by this application. Configure the OCR provider through `OCR_AI_*`, or reuse the configured `QUIZ_AI_*` provider/model. Teacher review remains mandatory.
- Teachers can generate 1–20 source-grounded MCQ drafts from a saved source in the quiz editor using Groq. The backend validates the four-option/one-correct-answer structure, links questions to the source, and keeps them unpublished for teacher review. Configure `QUIZ_AI_API_KEY`; see [backend/README.md](./backend/README.md#ai-assisted-quiz-generation-groq) for Groq settings. Generation currently runs synchronously and schema validation does not guarantee factual correctness.
- Publishing requires at least one saved source and at least one valid question whose source reference is present. Publishing snapshots quiz metadata, questions, options, and source labels into immutable version tables and marks the quiz published.
- Published quiz metadata/questions/sources cannot be edited through the current API. Creating a new draft from a published quiz is not implemented yet.

Implemented quiz routes:

- `POST /api/v1/quizzes`
- `GET /api/v1/quizzes`
- `GET`, `PATCH /api/v1/quizzes/{quiz_id}`
- `GET`, `POST /api/v1/quizzes/{quiz_id}/questions`
- `POST /api/v1/quizzes/{quiz_id}/generate-questions` (Groq-backed source-grounded draft generation)
- `PATCH`, `DELETE /api/v1/questions/{question_id}`
- `POST /api/v1/quizzes/{quiz_id}/sources/text`; `GET /api/v1/quizzes/{quiz_id}/sources`
- `POST /api/v1/quizzes/extract-text` (authenticated, transient cropped-image transcription)
- `DELETE /api/v1/sources/{source_id}?version={quiz_version}`
- `POST /api/v1/quizzes/{quiz_id}/publish`; `GET /api/v1/quizzes/{quiz_id}/versions`

Teacher question responses include answer keys for authoring. No student quiz-question endpoint exists yet; student-facing question responses must omit correctness until result release.

### Classes (tags) and teacher assignment

- `/admin/classrooms` lets super admins create, edit, archive and search classes, and assign/revoke teachers.
- Teachers can list their active assigned classes through `GET /api/v1/teacher/classrooms`; the quiz forms use this (or all active classes for a super admin) to populate the class select.
- Roster enrollment, claim codes and membership endpoints were removed in migration `0010`.

Implemented classroom routes are under `/api/v1/admin/classrooms` and `/api/v1/teacher/classrooms`; see `backend/app/api/v1/routes/classrooms.py` for the exact methods.

### Student identity and sessions

- There is no student login page; the old `/student` and `/student/login` routes were removed.
- `POST /api/v1/students/guest-session` creates an unverified profile from a name and mobile number. Duplicate numbers are intentionally allowed.
- The backend issues a random 30-day opaque session token and stores only its hash in `participant_sessions`.
- The Next.js server stores the raw participant token in an HttpOnly cookie and forwards it to FastAPI server-to-server. The token is not exposed to client JavaScript or local storage.
- `GET /api/v1/students/me` returns the minimal participant profile. `POST /api/v1/students/logout` revokes the current API session; the quiz page offers an explicit profile switch.
- No mobile number is included in public quiz or leaderboard responses.

### Health and database

- `GET /api/v1/health` is implemented.
- Alembic migrations `0001` through `0010` exist; current head: `0010_class_tags_timing`. `0008` adds scheduling/attempts/answers, `0009` quiz soft delete, `0010` adds `quizzes.classroom_id` and `quizzes.duration_minutes` and drops roster/claim/verified-phone structures (see [DATABASE.md](./DATABASE.md)). Run `alembic upgrade head` before deploying.
- Backend dependencies run in `backend/.venv` (Python 3.12).

## Supabase setup still required

- Teacher/admin accounts must exist in Supabase Auth and have an active `public.users` profile with role `teacher` or `super_admin`.
- Supabase Phone Auth and an SMS provider are not used.

## Not implemented yet

- PDF upload, private object storage, and background processing. Textbook photo OCR is implemented synchronously; PDF ingestion remains unimplemented.
- Background AI job queue/worker, multi-stage generation/evaluation workflow, and explicit approve/reject review states. Current AI generation is synchronous; teachers review/edit ordinary unpublished draft questions.
- Quiz duplication, archive/delete lifecycle, and post-publication draft/version creation.
- Quiz rooms, passwords, realtime notifications, and per-attempt timers/resumable answer autosave.
- Student private history/dashboard and teacher/admin quiz, classroom, participation analytics/exports.
- Student profile rename, phone-change, and device/session management beyond current logout.
- Per-class analytics and exports.
- Visual redesign, logo asset (`frontend/public/logo.png` is a placeholder slot) and full Hindi/English coverage (strings module is in `frontend/src/lib/i18n`; only the home header/filters and the join form use it so far).

## Local startup

From the repository root, run the API and web app in separate terminals:

```powershell
cd backend
.venv\Scripts\Activate.ps1
alembic upgrade head
fastapi dev app/main.py
```

```powershell
cd frontend
npm run dev
```

The public quiz library is at `/`; teacher/admin sign-in is at `/login`; super-admin classroom management is at `/admin/classrooms`.

## Validation snapshot

- VS Code/editor diagnostics on the changed application files reported no errors at the time of the last implementation pass.
- Automated tests and production builds have not been run for this snapshot.
