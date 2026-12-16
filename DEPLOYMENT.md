# Production deployment

Production deployment is intentionally performed only by
`.github/workflows/deploy-main.yml`. It is currently triggered manually
(`workflow_dispatch`); the push-to-`main` trigger is disabled until enabled again.
Pull requests and other branches do not deploy.

## One-time provider setup

### Cloud Run

1. Create a Google Cloud project, enable Cloud Run and Cloud Build, and create a regional Cloud Run service.
2. Configure the service environment variables from `backend/app/core/config.py`:
   `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
   `SUPABASE_JWT_SECRET` (if used), `SUPABASE_JWT_ISSUER` (if used),
   `CORS_ORIGINS`, and the quiz/OCR AI settings.
3. Prefer Google Secret Manager for the database URL, service-role key, JWT secret,
   and AI keys. Never commit these values.
4. Create GitHub Actions Workload Identity Federation and a deployer service account.
   Grant it permission to deploy Cloud Run services and run Cloud Build.

Set these GitHub repository secrets:

- `GCP_PROJECT_ID`
- `GCP_REGION`
- `CLOUD_RUN_SERVICE`
- `GCP_WORKLOAD_IDENTITY_PROVIDER`
- `GCP_SERVICE_ACCOUNT`

Choose the Cloud Run region close to the Supabase project. Set minimum instances to
`0` normally; temporarily use `1` before a scheduled live quiz if avoiding a cold
start is important. Keep the maximum instances and SQLAlchemy connection pool
small enough for the Supabase connection limits.

### Vercel

1. Create a Vercel project for the `frontend` directory.
2. Set its production environment variables:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and
   `BACKEND_API_URL` pointing to the Cloud Run URL plus `/api/v1`, and optionally
   `NEXT_PUBLIC_SITE_URL` (the public site address, used in share links).
3. Create a Vercel token and record the team/project IDs.

Set these additional GitHub repository secrets:

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

If the Vercel project is connected to GitHub, disable its automatic Git
deployments; otherwise it may create preview/production deployments outside the
main-only workflow. The workflow above is the single production deployment path.

## Database migrations

Run `alembic upgrade head` against the production Supabase database before the
first release, and repeat it as a controlled release step when migrations change.
The application container does not run migrations automatically on startup.

## Release checklist

1. Run `alembic upgrade head` against the production database (from `backend/` with production `DATABASE_URL`). Back up first if possible. The container does not migrate on start.
2. Set or confirm environment variables: backend (`DATABASE_URL`, Supabase keys, `CORS_ORIGINS` including the site URL, AI/OCR keys) and frontend (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `BACKEND_API_URL`, optional `NEXT_PUBLIC_SITE_URL`).
3. Deploy the backend first, then the frontend (run the workflow with `workflow_dispatch`).
4. Check `/api/v1/health`, then open the site, `/manifest.webmanifest`, `/help` and `/login`.
5. Optionally replace `frontend/public/logo.png` and the icons in `frontend/public/icons/` with the real artwork before the frontend deploy.
