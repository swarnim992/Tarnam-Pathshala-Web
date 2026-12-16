# Tarnam Pathshala

A mobile-first Jainism learning platform. Anyone can browse public quizzes, join with a name and mobile number, take one attempt per participant profile, and view public leaderboards. Teachers and administrators sign in to create quizzes and manage classrooms.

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

Open `http://localhost:3000`. Drop the school logo at `frontend/public/logo.png` (a text badge shows until it exists). The public quiz library is the home page; teacher/admin sign-in is available at `/login`. Public quizzes, leaderboards, classroom, and authoring features require the FastAPI service and configured database.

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

The repository currently implements teacher/admin sign-in, teacher-owned quiz drafts/questions, private pasted-text and textbook-photo OCR sources, source-linked immutable quiz publishing, public quiz discovery with status filtering/search/pagination, name/mobile participant profiles without OTP, one server-scored attempt per participant profile per quiz, public name-and-score leaderboards, and super-admin class/teacher management. Quizzes can be tagged with a class (or left public), scheduled, given a duration so they close automatically, started early, or ended by hand; correct answers and explanations are revealed only after a quiz closes. PDF ingestion, background jobs, per-attempt timers/resumable attempts, and analytics exports are not implemented yet. AI question generation and cropped-photo text extraction are synchronous backend calls and require provider configuration.

See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) for the live feature/API inventory, database revision, external Supabase setup, and remaining work. [PRD.md](./PRD.md), [ARCHITECTURE.md](./ARCHITECTURE.md), [DATABASE.md](./DATABASE.md), and [API_SPEC.md](./API_SPEC.md) remain the broader product target. The backend is intended to own authorization, room state, timers, scoring, and answer-key release when those features are implemented.



