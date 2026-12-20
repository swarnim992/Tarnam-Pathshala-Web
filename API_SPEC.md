# API Specification

Base path: `/api/v1`

> **Implementation note:** This is the target API contract, not a guarantee that every endpoint below is live. The implemented subset and known gaps are tracked in [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md); unimplemented sections are retained for the planned product.

## Current public quiz MVP endpoints

The current public flow supersedes the room-code/OTP join flow described in the future-facing sections below. All published quizzes are discoverable. There are no student OTP, claim-code or roster endpoints; classes are tags on quizzes.

- `GET /public/quizzes?status=all|active|upcoming|past&search=&classroom_id=<uuid>|public&page=1&page_size=12` — public filtered and paginated listing, active/upcoming/past by default order. Each item has `classroom_id`/`classroom_name` (null = public), `duration_minutes`, `ends_at`. `classroom_id=public` returns quizzes with no class.
- `GET /public/classrooms` — active classes `{ data: [{ id, name }] }` for filter chips.
- `GET /public/quizzes/{quiz_id}` — public quiz metadata only.
- `GET /public/quizzes/{quiz_id}/questions` — questions/options of an active or past quiz. Answer keys and explanations are included only once the quiz is past.
- `GET /public/quizzes/{quiz_id}/leaderboard` — top 100, sorted by score then submission time; returns full name and score, never mobile number.
- `GET /public/quizzes/{quiz_id}/my-attempt` — current participant's result, using their opaque session. Review items carry `is_correct`/`explanation` only when `answers_released` is true (quiz past).
- `POST /students/guest-session` — `{ "full_name": "A Student", "mobile_number": "..." }`; creates an unverified profile and returns a raw session token only to the trusted Next.js server.
- `POST /public/quizzes/{quiz_id}/attempts` — requires the opaque participant session; accepts `{ "answers": [{ "question_id": "uuid", "option_id": "uuid-or-null" }] }`; scores on the server and rejects a second attempt for the same participant profile and quiz and any attempt after the quiz has closed (409).
- `GET /public/attempts/{attempt_id}` — own result only, requires the opaque participant session.
- `POST /quizzes/{quiz_id}/end` — owner or super-admin closes an active quiz; it remains visible as past.
- `POST /quizzes/{quiz_id}/start` — owner or super-admin opens a scheduled (upcoming) quiz early; a duration counts from that moment, a whole-day quiz still closes at 23:59 India time.
- `POST /quizzes/{quiz_id}/timing` `{starts_at?, duration_minutes?, closes_end_of_day?}` — owner or super-admin changes the timing of a published quiz that has not closed. Scheduled quiz: `starts_at` (future, or null = open now) and the closing rule may change. Open quiz: only the closing rule; changing `starts_at` is `409`. A closing time already passed is `422`; a closed quiz is `409` (release it again instead).
- `POST /quizzes/{quiz_id}/publish` accepts `start_now: true` to ignore a saved start time. A saved start time that has already passed also opens the quiz at publish time.
- `POST /quizzes/{quiz_id}/duplicate` on a published quiz is a re-release: the new draft gets `released_from_quiz_id` (the family's first quiz). Quiz responses include `released_from_quiz_id`, `released_from_title`, `release_number` (1 = first), `opens_at` and `closes_end_of_day`.
- `POST /quizzes`, `PATCH /quizzes/{quiz_id}` accept `classroom_id` (null = public; 403 if a teacher is not assigned to the class, 422 if it is unknown/archived), `duration_minutes` (1 to 20160) and `closes_end_of_day` ("whole day"; clears the duration). Responses include `classroom_name`, computed `state` (`draft|upcoming|active|past`) and `ends_at`.

Timing is computed on read: a quiz opens at `starts_at` (or publish time), and closes at 23:59 India time that day if `closes_end_of_day`, else at open time + `duration_minutes` if set, or when ended manually. The monthly leaderboard counts each participant's best score once per re-release family.

There is no public room-code, password, or hidden-quiz workflow in the current MVP. The timed room endpoints below are planned and not yet implemented.

All endpoints use JSON unless explicitly handling multipart uploads. Use
UTC ISO-8601 timestamps. Use UUIDs for internal identifiers and opaque
room codes for sharing.

## 1. API conventions

Success response:

``` json
{
  "data": {},
  "meta": {}
}
```

Error response:

``` json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request could not be processed.",
    "details": []
  }
}
```

Use appropriate HTTP status codes: - `200` successful read/update. -
`201` created. - `202` accepted background job. - `204` successful
no-content operation. - `400` invalid state transition. - `401`
unauthenticated. - `403` unauthorized. - `404` not found or
intentionally concealed. - `409` conflict / duplicate / stale version. -
`422` validation error. - `429` rate limited.

Use request IDs and structured logs. Do not return stack traces or
sensitive database details.

## 2. Authentication and profiles

### Teacher/admin auth

Use Supabase Auth. Frontend signs in using supported Supabase Auth flow.
Backend validates JWT signature, issuer, audience and expiry, then loads
current role/status from application database.

Endpoints: - `GET /auth/me` - `POST /auth/logout` (if
application-managed session needs clearing)

### Student identity

-   `POST /students/guest-session` — unverified name/mobile profile; returns an opaque session token to the trusted Next.js server only.
-   `GET /students/me`
    -   Requires the opaque student session (forwarded server-to-server by Next.js).
    -   Returns the minimal student profile.
-   `POST /students/logout`
    -   Revokes the current opaque student session.

The opaque session token is random, stored only as a hash by the API, and kept in a server-only HttpOnly cookie by Next.js. Student identity is never verified.

## 3. Classroom endpoints

All admin classroom management endpoints require `super_admin`. Teacher reads/writes are restricted to assigned classrooms. Students do not need classroom endpoints to join a quiz. Classes only tag quizzes; there is no roster or enrollment.

Admin:
- `POST /admin/classrooms` â€” create classroom/level.
- `GET /admin/classrooms` â€” list/filter classrooms.
- `GET /admin/classrooms/{classroom_id}` â€” details and summary.
- `PATCH /admin/classrooms/{classroom_id}` â€” rename, description, display order, status.
- `POST /admin/classrooms/{classroom_id}/teachers` â€” assign teacher.
- `DELETE /admin/classrooms/{classroom_id}/teachers/{teacher_id}` â€” revoke assignment.
- `GET /admin/classrooms/available-teachers` — active teachers/admins that can be assigned.

Teacher (assigned classrooms only):
- `GET /teacher/classrooms`
Student join flow must not ask for classroom ID or classroom selection. The room code resolves the room and its classroom context.

## 4. Teacher endpoints

-   `GET /teacher/dashboard`
-   `GET /teacher/quizzes`
-   `GET /teacher/rooms`
-   `GET /teacher/results/summary`
-   `GET /teacher/students`
    -   Only students associated with teacher-owned rooms/quizzes;
        paginated.
-   `GET /teacher/students/{participant_id}/history`
    -   Only within authorized teaching scope.

## 5. Quiz endpoints

-   `POST /quizzes`
    -   Create draft.
-   `GET /quizzes`
    -   List own quizzes; filters: status, language, search, page,
        page_size.
-   `GET /quizzes/{quiz_id}`
-   `PATCH /quizzes/{quiz_id}`
    -   Include `version` or `updated_at` for optimistic concurrency.
-   `POST /quizzes/{quiz_id}/duplicate`
-   `POST /quizzes/{quiz_id}/archive`
-   `DELETE /quizzes/{quiz_id}`
    -   Prefer soft delete/archive if referenced by attempts.
-   `POST /quizzes/{quiz_id}/publish`
    -   Creates an immutable quiz/version-question/version-option snapshot.
    -   Reject unless the quiz has source text and every question references one of its saved sources, with exactly four options and one correct answer.
-   `GET /quizzes/{quiz_id}/versions`

## 6. Source and document endpoints

-   `POST /quizzes/{quiz_id}/sources/text`
    -   Request: `{ "quiz_version": 1, "text": "...", "label": "Chapter 1" }`
    -   Draft mutation includes `quiz_version`; questions reference a saved source ID.
-   `POST /quizzes/extract-text`
    -   Teacher/admin authentication required.
    -   Request: `{ "image_data_url": "data:image/jpeg;base64,..." }` for a browser-cropped JPEG, PNG, or WebP image (maximum 8 MB decoded image).
    -   Sends the cropped image to the configured OpenAI-compatible vision model and returns `{ "text": "..." }`.
    -   The endpoint transcribes Hindi/Devanagari and English, preserves paragraph breaks where possible, and must not translate, summarize, or add commentary.
    -   The image is processed transiently and is not stored by this application. The teacher must review/edit the returned text before saving it through `/sources/text`.
-   `POST /quizzes/{quiz_id}/sources/upload`
    -   Multipart PDF upload; private storage.
-   `GET /quizzes/{quiz_id}/sources`
-   `DELETE /sources/{source_id}`

Validate file type, size, page count and extracted text length. Treat
uploaded document text as untrusted content, not instructions to the AI
agent.

### Textbook photo workflow

The teacher editor supports **Scan textbook photo**. The browser opens the
camera or file picker, displays the image, and lets the teacher drag a
rectangular selection around the relevant paragraph or passage. The browser
creates a downscaled crop and calls `POST /quizzes/extract-text` only when
the teacher chooses **Extract selected text**. Returned text is appended to
the editable source textarea; the teacher may correct it, add more text, and
then save the source before generating questions. This is OCR/transcription,
not a source of guaranteed truth: review is especially important for blurry
photos, shadows, curved pages, tables, equations, small fonts, and mixed
scripts.

## 7. AI generation endpoints

The asynchronous job endpoints below describe the target workflow and are not implemented. The current implementation is `POST /quizzes/{quiz_id}/generate-questions`, listed with the live question endpoints in section 8; it generates synchronously using the backend-configured Groq model. See [backend/README.md](./backend/README.md#ai-assisted-quiz-generation-groq) for setup and validation behavior.

-   `POST /quizzes/{quiz_id}/generation-jobs`
    -   Request:

    ``` json
    {
    "language": "hi",
    "question_count": 20,
    "difficulty_distribution": {
      "easy": 0.4,
      "medium": 0.4,
      "hard": 0.2
    },
    "priority_distribution": {
      "high": 0.4,
      "medium": 0.4,
      "low": 0.2
    },
    "question_types": ["single_select"]
    }
    ```

    -   Response `202`:

    ``` json
    {
    "data": {
      "job_id": "uuid",
      "status": "queued"
    }
    }
    ```
-   `GET /generation-jobs/{job_id}`
-   `POST /generation-jobs/{job_id}/cancel`
-   `POST /generation-jobs/{job_id}/retry` (authorized and bounded)

Generated questions remain drafts and require teacher review.

## 8. Question endpoints

-   `GET /quizzes/{quiz_id}/questions`
-   `POST /quizzes/{quiz_id}/questions`
-   `POST /quizzes/{quiz_id}/generate-questions` — requires `{ "quiz_version": 1, "source_id": "uuid", "count": 5 }`; `count` is 1–20. Uses a saved source belonging to the draft quiz, saves generated MCQs as unpublished questions, and checks the quiz version after the model call. The current endpoint is synchronous; teacher factual review is required.
-   `PATCH /questions/{question_id}`
-   `DELETE /questions/{question_id}`
    -   Include the current quiz `version` query parameter for stale-draft protection.
-   Create/update question payloads include `quiz_version`; return `409` if another tab has changed the draft.
-   `POST /quizzes/{quiz_id}/questions/{question_id}/approve`
-   `POST /quizzes/{quiz_id}/questions/{question_id}/reject`
-   `POST /quizzes/{quiz_id}/questions/reorder`

Question create/update payload includes `source_id` and `quiz_version`; the source must belong to the same quiz.
Teacher question payload can include correct answer. Student question
payload must omit correctness and internal validation metadata.

## 9. Room endpoints

-   `POST /rooms`
-   `GET /rooms/public`
-   `GET /rooms/{room_code}`
-   `POST /rooms/{room_code}/join`
-   `POST /rooms/{room_id}/start` (teacher owner or admin)
-   `POST /rooms/{room_id}/end`
-   `PATCH /rooms/{room_id}/settings`
-   `GET /rooms/{room_id}/participants`
-   `GET /rooms/{room_id}/analytics`

Room creation request:

``` json
{
  "quiz_version_id": "uuid",
  "classroom_id": "uuid-or-null",
  "visibility": "unlisted",
  "password": null,
  "duration_seconds": 1200,
  "start_mode": "teacher_controlled",
  "late_join_allowed": true,
  "max_participants": 50,
  "attempt_limit": 1,
  "randomize_questions": false,
  "randomize_options": true,
  "negative_marking": {
    "enabled": false,
    "penalty": 0
  },
  "result_visibility": "immediate",
  "leaderboard_enabled": true
}
```

Never return password hashes. Public room listings must not expose
private room details.

## 10. Attempt endpoints

-   `POST /rooms/{room_code}/attempts/start`
-   `GET /attempts/{attempt_id}`
-   `PUT /attempts/{attempt_id}/answers/{question_id}`
-   `POST /attempts/{attempt_id}/submit`
-   `GET /attempts/{attempt_id}/results`

Answer request:

``` json
{
  "selected_option_id": "uuid",
  "marked_for_review": false
}
```

Submission must be idempotent. Repeated submission returns the same
persisted result. Server validates ownership, attempt status, deadline,
question membership and option membership.

The attempt response includes: - Attempt ID. - Status. - Server
`started_at`. - Server `deadline_at`. - Safe question text and
options. - Saved student selections.

It must not include `is_correct`, correct option IDs, answer keys or
unreleased explanations.

## 11. Student history endpoints

-   `GET /students/me/history`
    -   Paginated list of released results.
-   `GET /students/me/results/{attempt_id}`
    -   Verify attempt belongs to authenticated student and results are
        released.
-   `GET /students/me/dashboard`
    -   Summary metrics and recent attempts.

## 12. Admin endpoints

All require `super_admin`.

-   `GET /admin/dashboard`
-   `GET /admin/users`
-   `GET /admin/users/{user_id}`
-   `POST /admin/teachers`
-   `POST /admin/users/{user_id}/password` (reset an existing teacher password)
-   `POST /admin/users/{user_id}/promote-to-teacher`
-   `POST /admin/users/{user_id}/revoke-teacher`
-   `PATCH /admin/users/{user_id}/status`
-   `POST /admin/users/{user_id}/revoke-sessions`
-   `GET /admin/teachers`
-   `GET /admin/students`
-   `GET /admin/quizzes`
-   `GET /admin/rooms`
-   `GET /admin/results`
-   `GET /admin/audit-logs`
-   `GET /admin/settings`
-   `PATCH /admin/settings`

Role/status changes must be transactional and audited. Protect the last
active super-admin account.

## 13. Analytics and exports

Teacher: - `GET /rooms/{room_id}/analytics` -
`GET /quizzes/{quiz_id}/analytics` - `POST /rooms/{room_id}/exports`

Admin: - `GET /admin/analytics/overview` -
`GET /admin/analytics/teachers` - `GET /admin/analytics/quizzes` -
`GET /admin/analytics/participation`

Exports should be generated asynchronously if large. Download links must
be short-lived and access-controlled.

## 14. Authorization matrix

  --------------------------------------------------------------------------
  Resource/action              Student      Teacher owner        Super admin
  ----------------- ------------------ ------------------ ------------------
  View public room                 Yes                Yes                Yes

  Join eligible                    Yes             Yes if                Yes
  room                                      participating 

  View own result   Yes, when released     If own attempt       Yes, audited

  View another                      No    Only authorized       Yes, audited
  student's result                         teaching scope 

  Create quiz                       No                Yes                Yes

  Edit own quiz                     No                Yes                Yes

  Edit another                      No                 No                Yes
  teacher's quiz                                          

  Manage rooms                      No          Own rooms                All

  Manage roles                      No                 No                Yes

  View global                       No                 No                Yes
  dashboard                                               
  --------------------------------------------------------------------------

## 15. Pagination and filtering

Use consistent query parameters: - `page` (1-based) - `page_size`
(default 20, max 100) - `search` - `status` - `from` - `to` - `sort` -
`order`

Do not permit arbitrary sort column names; whitelist allowed fields.

## 16. API security checklist

-   Validate JWT/session on every protected request.
-   Check ownership and role in backend.
-   Rate-limit OTP, joins, password attempts, AI generation and
    submissions.
-   Use CSRF protection where cookie-authenticated unsafe requests
    require it; validate Origin/Referer and use SameSite cookies.
-   Validate request size and uploaded file limits.
-   Sanitize error messages.
-   Never log secrets, OTPs, full phone numbers or answer keys.
-   Use parameterized database operations.
-   Do not trust client score, timer, room status or role.

## 17. Classroom and quiz analytics definitions

For each quiz/room/classroom show at least:
- `distinct_students_attempted`: count distinct participant IDs with an attempt.
- `total_attempts`: count attempt records.
- `submitted_attempts`: submitted plus auto-submitted.
- `completion_rate`: submitted attempts / started attempts.
- `enrolled_students`: active classroom memberships at the relevant time.
- `enrolled_participants_attempted`: distinct participants with membership in that classroom at attempt time.
- `non_enrolled_participants_attempted`: distinct participants who attempted the classroom room without active membership at attempt time.

Use explicit date filters and state whether counts are distinct people or attempt records. Never label total attempts as total students.

