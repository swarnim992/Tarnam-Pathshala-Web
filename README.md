# Tarnam Pathshala

"तारणम् पाठशाला, शिरपुर": a Hindi-first, large-type, mobile-first quiz app (installable PWA) for the daily classes of a Taranpanth Digambar Jain pathshala.

## How it works

- **Participants** open the home page or a link shared on WhatsApp, enter a name and mobile number (no account, no OTP), answer one question per screen, and see correct answers and explanations only after the quiz closes. Help: `/help`.
- **Teachers** sign in at `/login` and create a quiz in three steps: paste text or photograph a book page, review the AI-generated questions, choose timing (start now or later, optional duration) and share on WhatsApp. They can end a quiz early or copy a past quiz. Help: `/teacher/help`.
- **Admins** manage teachers and class tags at `/admin`. Classes are optional tags on a quiz; there are no rosters.

## Repository layout

- `frontend/` — Next.js App Router, TypeScript and Tailwind CSS web app.
- `backend/` — FastAPI application. API routes are versioned under `/api/v1`.
- `PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API_SPEC.md`, `SECURITY_AND_PRIVACY.md` — product and engineering source of truth.

## Local development

### Supabase setup

Create a Supabase project and enable teacher/admin email sign-in. Public participation uses an unverified name/mobile profile (no student login or OTP). For local development, copy the example environment files and fill in the project URL, publishable key, and PostgreSQL connection string:

```powershell
Copy-Item frontend/.env.example frontend/.env.local
Copy-Item backend/.env.example backend/.env
```

The API verifies Supabase JWTs and requires an active teacher/admin row in `public.users`. Create the teacher/admin Auth account in Supabase, then provision its Auth UUID and current role in `public.users` using a trusted admin process. Auth sign-in alone does not grant app permissions. Keep production JWT/database secrets out of source control.

### Web app

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`. Branding assets:

- `frontend/public/logo.png`: the school logo shown in the header (a text badge shows until it exists).
- `frontend/public/icons/`: generated placeholder PWA icons (a gold "त" on a maroon tile): `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (also used by `app/manifest.ts`) and `apple-touch-icon.png` (180x180). To use the real logo, replace these files with PNGs of the same names and sizes (keep key artwork inside the central 80% for the maskable one). No code change is needed.
 The public quiz library is the home page; teacher/admin sign-in is available at `/login`. Public quizzes, leaderboards, classroom, and authoring features require the FastAPI service and configured database.

### Environment variables

Frontend (`frontend/.env.local`, see `frontend/.env.example`):

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Teacher/admin sign-in |
| `BACKEND_API_URL` | FastAPI base URL including `/api/v1` (server-side) |
| `NEXT_PUBLIC_SITE_URL` | Optional. Public site URL used in share links; falls back to the address the page was opened from |

Backend (`backend/.env`, see `backend/.env.example` and `backend/app/core/config.py`): `DATABASE_URL`, Supabase keys, `CORS_ORIGINS` and the AI/OCR provider settings.

### API

In a second terminal:

```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -e .
alembic upgrade head
fastapi dev app/main.py
```

Tests: see [backend/README.md](./backend/README.md#tests) (pytest against a local PostgreSQL).

Health check: `http://localhost:8000/api/v1/health`. Interactive API docs: `http://localhost:8000/docs`.

## Implementation status

Phases 1 to 5 are implemented: teacher/admin sign-in, teacher-owned quiz drafts/questions, private pasted-text and textbook-photo OCR sources, source-linked immutable quiz publishing, public quiz discovery with status filtering/search/pagination, name/mobile participant profiles without OTP, one server-scored attempt per participant profile per quiz, public name-and-score leaderboards, and super-admin class/teacher management. Quizzes can be tagged with a class (or left public), scheduled, given a duration so they close automatically, started early, or ended by hand; correct answers and explanations are revealed only after a quiz closes. PDF ingestion, background jobs, resumable attempts, a participant history page and analytics exports are not implemented. AI question generation and cropped-photo text extraction are synchronous backend calls and require provider configuration.

See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) for the live feature/API inventory, database revision, external Supabase setup, and remaining work. [PRD.md](./PRD.md), [ARCHITECTURE.md](./ARCHITECTURE.md), [DATABASE.md](./DATABASE.md), and [API_SPEC.md](./API_SPEC.md) remain the broader product target. The backend is intended to own authorization, room state, timers, scoring, and answer-key release when those features are implemented.



