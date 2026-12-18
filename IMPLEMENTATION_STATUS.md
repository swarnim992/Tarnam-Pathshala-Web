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
- **Timing** (status is computed on read, no background job): a quiz opens at `starts_at` (upcoming before it) or at publish time; if `duration_minutes` is set it closes automatically at open time + duration; otherwise a teacher ends it with `POST /quizzes/{id}/end`. A scheduled quiz can be opened early with `POST /quizzes/{id}/start` (duration then counts from that moment; whole day still ends at 23:59). `POST /quizzes/{id}/timing` changes the timing of a scheduled or open quiz. Teachers can save step 3 as a draft ("Save, publish later") and publish a draft in one tap ("Publish now"). "Release again" copies a published quiz into a new draft linked to the first quiz of its family; the monthly leaderboard counts a participant's best score once per family. Open quizzes with no closing time that opened over a day ago show a reminder to end them. Attempts are rejected once the quiz is past. Past quizzes keep their leaderboards.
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

## Phase 5 (launch polish)

- Installable PWA: `frontend/src/app/manifest.ts` (name, ivory background, maroon theme, standalone, lang `hi`), generated placeholder icons in `frontend/public/icons/`, theme-color and apple-touch-icon metadata. No service worker (no offline mode).
- `/login` restyled in the design system and bilingual ("अध्यापक लॉगिन / Teacher login"); about 37 KB of unused old dashboard CSS removed from `globals.css`.
- Help pages: `/help` (participants) and `/teacher/help` (teachers), content in `frontend/src/lib/i18n/help.ts`, linked from the footer and the teacher nav.
- Home: "Show more upcoming" link when more than 5 upcoming quizzes (`?more=1`).
- `NEXT_PUBLIC_SITE_URL` (optional) is used for share links when set, otherwise the request origin.
- Not done: the participant's own score on Past rows on the home page. It needs a new "my attempts" API endpoint (no existing call returns it), so it was skipped.
- No migration; the head is still `0010_class_tags_timing`.

## Implemented

### Teacher and administrator access

- Teacher/admin email and password sign-in uses Supabase Auth.
- The Next.js server stores the Supabase session in server-managed cookies.
- FastAPI verifies the Supabase JWT and checks the active profile and current role in `public.users` on protected requests.
- `GET /api/v1/auth/me` returns the current teacher/admin profile.
- Super admins land on `/admin`; teachers land on `/teacher`.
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

### Teacher experience (Phase 3)

- `/teacher`: greeting, big "नई प्रश्नोत्तरी" button, sections आज (live: participants, Share with WhatsApp link + copy, End), निर्धारित (Start now), पिछली (View results) and drafts. Every row has Copy and Delete (inline "Sure? Yes/No", no browser dialogs); drafts have Edit. The nav is Home, Settings and Admin (super admins only), as a top bar that works on phones.
- Three-step create flow: `/teacher/quizzes/new` (class chips, paste text or photo OCR, 1-20 question stepper; creates the draft, saves the text as an automatically labelled source and generates synchronously with a loading state) -> `/teacher/quizzes/{id}/review` (keep/edit/delete, generate one more, add own) -> `/teacher/quizzes/{id}/publish` (AI-suggested title, class, now or picked time in IST, duration 10/15/30 min, whole day = until 23:59 IST, or end manually; then a share screen with copy and WhatsApp).
- `/teacher/quizzes/{id}` shows a published quiz's status, participant count, leaderboard and End / Start now / Copy.
- New API: `POST /api/v1/quizzes/{id}/duplicate` (owner or super admin; copies metadata, sources, questions and options into a new draft without timing), `POST /api/v1/quizzes/{id}/suggest-title` (AI title with a first-words fallback), `GET /api/v1/quizzes?scope=mine|all` (`all` is super admin only), and `participant_count`, `owner_id`, `owner_name` on quiz responses.
- Admin API additions: `GET /api/v1/admin/teachers` and `PATCH /api/v1/admin/users/{id}` (`status` active/inactive). Deactivation is enforced by the API (inactive users are rejected on every request); it does not ban the Supabase Auth account.
- Phase 3/4 added no migration; the head is still `0010_class_tags_timing`.

### Classes (tags) and teacher assignment

- `/admin` (one page, three tabs: Teachers, Classes, All quizzes; Hindi-first) lets super admins add teachers, reset passwords, deactivate/reactivate accounts (the last active super admin cannot be deactivated), add/rename/archive classes (with quick-add buttons for बाल वर्ग, युवा वर्ग, प्रौढ़ वर्ग, साप्ताहिक when empty), assign/revoke teachers, and end/delete any quiz.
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
- Alembic migrations `0001` through `0011` exist; current head: `0011_quiz_release_lineage` (whole-day flag and re-release link). `0008` adds scheduling/attempts/answers, `0009` quiz soft delete, `0010` adds `quizzes.classroom_id` and `quizzes.duration_minutes` and drops roster/claim/verified-phone structures (see [DATABASE.md](./DATABASE.md)). Run `alembic upgrade head` before deploying.
- Backend dependencies run in `backend/.venv` (Python 3.12).

## Supabase setup still required

- Teacher/admin accounts must exist in Supabase Auth and have an active `public.users` profile with role `teacher` or `super_admin`.
- Supabase Phone Auth and an SMS provider are not used.

## Not implemented yet

- PDF upload, private object storage, and background processing. Textbook photo OCR is implemented synchronously; PDF ingestion remains unimplemented.
- Background AI job queue/worker, multi-stage generation/evaluation workflow, and explicit approve/reject review states. Current AI generation is synchronous; teachers review/edit ordinary unpublished draft questions.
- Post-publication editing (published quizzes are immutable; teachers copy them into a new draft instead) and a hard-delete lifecycle (delete is a soft delete).
- Quiz rooms, passwords, realtime notifications, and per-attempt timers/resumable answer autosave.
- Student private history/dashboard and teacher/admin quiz, classroom, participation analytics/exports.
- Student profile rename, phone-change, and device/session management beyond current logout.
- Per-class analytics and exports.
- The real logo (`frontend/public/logo.png` and the PWA icons in `frontend/public/icons/` are placeholders). A "my attempts" API for showing own scores on the home page.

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
- Backend `pytest` (see the latest run in the release notes), frontend `npm run lint` and `npm run build` pass. Teacher/admin screens could not be exercised with a real Supabase session in the build environment.
