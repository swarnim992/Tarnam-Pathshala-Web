# Tarnam Pathshala Web

Next.js App Router frontend for Tarnam Pathshala. The current UI includes a public quiz library and leaderboards, a name/mobile quiz participation flow, teacher/admin sign-in and quiz authoring, and super-admin classroom/roster management.

For the exact implemented feature set and gaps, see [IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md). For project setup and the full product target, see the [root README](../README.md), [PRD](../PRD.md), and [API specification](../API_SPEC.md).

## Local development

1. Create `frontend/.env.local` from `.env.example` and set the Supabase project URL and publishable key. See the root setup instructions.
2. Install packages and start the web server:

```powershell
npm install
npm run dev
```

3. Open `http://localhost:3000`.

Most authenticated screens also require the FastAPI server and migrated Supabase database. Start them using [backend/README.md](../backend/README.md).

## Routes

- `/login` — teacher/admin email and password sign-in.
- `/teacher` — teacher quiz workspace.
- `/teacher/quizzes/new` — create a quiz draft.
- `/teacher/quizzes/[quizId]` — edit a quiz, save pasted-text sources and questions, publish an immutable version, and end an active quiz.
- `/admin/classrooms` — super-admin classroom, teacher assignment, and student roster management.
- `/` — public active/upcoming/past quiz library with search, filters, pagination, and public leaderboards.
- `/quizzes/[quizId]` — public quiz details, participant name/mobile entry, and leaderboard.
- `/quizzes/[quizId]/take` — take an active quiz as an unverified participant profile.
- `/quizzes/[quizId]/result/[attemptId]` — view your submitted score.

Supabase Auth credentials and student session tokens are handled by server components/actions. Do not move them into browser storage or client-side API calls.
