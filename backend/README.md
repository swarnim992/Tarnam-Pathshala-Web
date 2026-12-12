# Tarnam Pathshala API

FastAPI service. API endpoints are versioned under `/api/v1`.

The current endpoint inventory and not-yet-implemented target features are documented in [../IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md). `API_SPEC.md` describes the full planned contract.

Set `SUPABASE_SERVICE_ROLE_KEY` in the backend environment to enable super-admin teacher creation and teacher password resets. Never expose this key to the frontend. Teacher creation provisions both the Supabase Auth account and the matching active `public.users` teacher profile.

## Local development

1. Copy `.env.example` to `.env` and fill in a Supabase URL and PostgreSQL connection string.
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

Classroom administration is implemented at `/admin/classrooms`: super admins can create, update, archive and assign teachers; they can also enroll name-only student roster records and end memberships. These roster records are explicitly unverified and do not authenticate students or grant result access. Teacher classroom lists are scoped to active assignments. Apply schema changes with `alembic upgrade head` before using these endpoints.

Public quiz participation currently collects a name and mobile number without OTP. The API creates an unverified participant and returns an opaque API session whose hash is stored in `participant_sessions`; the Next.js server keeps the raw token in an HttpOnly cookie and forwards it server-to-server. `STUDENT_OTP_ENABLED` defaults to `false`; OTP claim/login endpoints return 503 while it is off. Never treat an unverified mobile number as proof of identity.

Quiz authors can save private pasted-text sources and must link each question to a source. Publishing snapshots quiz metadata, questions, options and source labels into immutable version tables. The public quiz API serves safe question options, accepts one submission per participant profile per quiz, scores on the server, and exposes full-name-only leaderboards. PDF upload/storage, timers and resumable attempts are not implemented yet.

