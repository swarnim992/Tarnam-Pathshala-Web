# Product Requirements Document (PRD)

## 1. Product vision

Tarnam-Pathshala is a mobile-first Jainism learning platform with a public quiz experience and a protected staff workspace. Anyone can browse public quizzes, enter a name and mobile number, take an active quiz, and view public leaderboards. Teachers create source-grounded quizzes; administrators manage teachers and classrooms. Quiz rooms, timers, AI and analytics remain future extensions.

## 2. Goals

-   Make quiz creation fast for teachers.
-   Generate useful, source-grounded MCQs in Hindi or English.
-   Require teacher review and approval before publishing AI-generated questions.
-   Make the default home page a clean public quiz library with active, upcoming, and past filters, search, and pagination.
-   Let participants join with only a name and mobile number; student OTP is off for the current MVP.
-   Show public leaderboards with full names and scores, never mobile numbers.
-   Store student profiles, attempts, answers and results in PostgreSQL.
-   Give students persistent history and progress views.
-   Give teachers classroom-level and quiz-level dashboards.
-   Let admins manage multiple classrooms/levels and assign teachers/students.
-   Let admins and authorized teachers filter how many distinct students attempted each quiz.
-   Provide an excellent mobile-first experience.

## 3. Out of scope for initial release

-   Native Android/iOS apps; first release is a responsive web app/PWA.
-   Public student-to-student messaging.
-   AI grading of long free-text answers.
-   School fees, attendance and timetable management.
-   Multi-organization tenancy unless required later.
-   Microservices, Kubernetes, Kafka or a distributed event platform.

## 4. User roles

### 4.1 Super Admin

A platform-level role with access to:

-   Global dashboard and platform metrics.
-   Create, edit, archive and reactivate classrooms/levels (for example Level 1, Level 2 and Level 3).
-   Assign one or more teachers to classrooms; assign a teacher to multiple classrooms.
-   Enroll, move, remove or deactivate student classroom memberships.
-   Create, view, edit, deactivate and reactivate users.
-   Promote an existing student profile to teacher and revoke teacher access.
-   View and manage all teachers, students, quizzes, rooms, attempts and results.
-   View classroom rosters, enrolled counts, quiz participants and cross-classroom comparisons.
-   Suspend accounts and revoke sessions.
-   View audit logs and manage platform settings.

There must always be at least one protected active super-admin account. Prevent accidental deletion or demotion of the last active super admin.

### 4.2 Teacher

A teacher can:

-   View only classrooms to which they are assigned.
-   Create quizzes for one or more assigned classrooms, subject to permissions.
-   Create a general quiz if the platform setting permits it.
-   View assigned classroom rosters and classroom analytics.
-   Filter results by classroom, quiz, room, student and date.
-   Create, edit, duplicate, archive and manage their own quizzes and drafts.
-   Paste textbook text or upload supported PDFs.
-   Select Hindi or English for each quiz.
-   Generate, review, edit, add, remove and select AI-generated questions.
-   Save and resume drafts.
-   Create and manage rooms for quizzes they own.
-   View participants, attempts, results and analytics for their own rooms/quizzes.
-   Export permitted results.
-   Identify quiz participants who are not enrolled in the relevant classroom; do not automatically enroll them.

Teachers cannot manage other teachers, change roles, or access unrelated teachers' private data.

### 4.3 Public participant

A participant can:

-   Create or resume a profile using name and mobile number.
-   Browse every published quiz; no quiz codes or private listings are used in the current MVP.
-   Enter their name and mobile number without creating a password or verifying OTP.
-   Submit one attempt per browser-held participant profile per quiz.
-   View their result and the quiz's public leaderboard.
-   Switch profiles on a shared device. A new profile may reuse a mobile number with a different name.

A student cannot view another student's private history or unreleased answer keys.

## 5. Identity and access decision

Only teachers and administrators have a sign-in option. Public participants do not have accounts or a login page. A mobile number alone is not proof of ownership.

Future OTP-enabled behaviour:

1.  First-time profile claim uses name and mobile number, followed by mobile OTP verification.
2.  No password or traditional account-registration form is required.
3.  After successful verification, issue a cryptographically random opaque session token in a Secure, HttpOnly, SameSite cookie.
4.  Store only a hash of the session token in the database.
5.  Store a convenience profile hint (participant ID, display name and masked number) in browser storage. Never trust it for authorization.
6.  Returning students with a valid cookie are recognized automatically.
7.  Provide "Switch profile" and "Forget this profile on this device" actions.
8.  Name edits do not change the student identity.
9.  Mobile-number changes require verification of the new number and a secure change flow.
10. Normalize mobile numbers to E.164; default the country selector to India (+91), but support other country codes if required.
11. Enforce uniqueness for verified active mobile numbers.
12. Do not expose full mobile numbers in public room listings, leaderboards or ordinary teacher exports.

Current MVP behavior: OTP is feature-flagged off (`STUDENT_OTP_ENABLED=false`). Profiles are unverified and duplicate mobile numbers are allowed. No private history is revealed by phone number; only the active browser profile session can access its own attempt result. Because identity is unverified, switching to a new name/profile can create another attempt; the one-attempt rule is per profile, not a guarantee of one attempt per real person.

## 6. Classroom management

### 6.1 Classroom entity

A classroom is an admin-managed cohort/level such as Level 1, Level 2 or Level 3. Names are configurable and must not be hardcoded. A classroom has a name, optional description, optional academic/session label, display order and status (`active` or `archived`).

### 6.2 Admin actions

-   Create, rename, edit, archive and reactivate classrooms.
-   Assign multiple teachers to a classroom; a teacher may teach multiple classrooms.
-   Enroll a student in one or more classrooms.
-   Move a student between classrooms or end a membership without deleting history.
-   View enrolled student count, distinct quiz participants, total attempts and completion rate.
-   Filter classroom analytics by date, teacher, quiz and room.

### 6.3 Teacher actions

-   See only assigned classrooms.
-   Create quizzes for assigned classrooms.
-   Create a room for one selected classroom context.
-   See classroom rosters and classroom-scoped quiz analytics.
-   Identify participants who attempted a classroom quiz without being enrolled.
-   Request enrollment or flag a participant for admin follow-up if that workflow is enabled.

### 6.4 Student simplicity rule

Students must never be asked to choose a classroom when joining a quiz. The room link identifies the quiz and its classroom context. The student only resumes/enters their profile, enters a room password if required, and joins.

Classroom membership and quiz participation are separate records. Joining a classroom-targeted quiz does not create classroom membership. If the student is not enrolled, the attempt is still recorded against the room's classroom context and appears in quiz participation analytics as a non-enrolled participant. Admins or authorized teachers can enroll the student later. Historical attempts must remain intact if the student is moved between classrooms.

### 6.5 Quiz/classroom relationship

A reusable quiz may be associated with one or more classrooms. Each published room has at most one classroom context, or no classroom for a general quiz. The same quiz can be reused for Level 1 and Level 2 by creating separate rooms. An attempt snapshots the room's classroom context at the time it starts.

## 7. Core workflows

### 7.1 Teacher onboarding

1.  Super Admin creates/invites a teacher or promotes an existing student profile.
2.  Teacher completes the configured authentication flow.
3.  Teacher sees their dashboard and assigned classrooms.
4.  Teacher can create a quiz draft for an assigned classroom.

### 7.2 Quiz creation

1.  Teacher selects "Create quiz".
2.  Teacher selects an assigned classroom or "General quiz" if permitted. This is a teacher-side choice; students never see it.
3.  Teacher enters quiz title, optional description, chapter/topic and language (Hindi or English).
4.  Teacher pastes text or uploads a PDF.
5.  System extracts text and shows a preview for teacher confirmation.
6.  Teacher configures question count, difficulty mix, question types and priority distribution.
7.  Teacher starts AI generation.
8.  Generation runs asynchronously; UI displays job status.
9.  Teacher reviews generated questions.
10. Teacher edits question text, options, correct answer, explanation, priority, difficulty, topic and source reference.
11. Teacher selects questions and saves the draft.
12. Teacher can leave and resume later.
13. Teacher publishes an immutable quiz version.

### 7.3 Future room-based extension (not in current MVP)

Room visibility: - Public: discoverable in public quiz listing. - Unlisted: not listed; accessible using the link. - Private: requires the room link and a password or equivalent access code.

Room settings: - Classroom context (one classroom or general/no classroom), selected by the teacher from assigned classrooms. - Quiz duration. - Start mode: immediate, scheduled or teacher-controlled. - Join deadline and late-join policy. - Maximum participants (optional). - One attempt per student by default. - Fixed or randomized question order. - Fixed or randomized option order. - Negative marking on/off and configured penalty. - Result visibility: immediately after submission or after teacher releases results. - Leaderboard on/off. - Room open/closed state.

Anyone with a valid link may join unless the room is explicitly configured as restricted. Classroom membership is not automatically granted by joining. Publishing a room binds it to a specific immutable quiz version.

### 7.4 Current public quiz participation

1.  Participant browses the public quiz library, filters/searches and opens an active quiz.
2.  On first participation in that browser profile, they enter only their name and mobile number; OTP is off.
3.  The API issues an opaque participant session in an HttpOnly cookie; changing profile revokes the old session.
4.  The participant submits one attempt per profile per quiz. A new profile can be created using the same mobile number, so this is not a verified-person limit.
5.  The backend scores against the immutable quiz version and the result page links to the public full-name-only leaderboard.

### 7.5 Quiz attempt

-   Show one question at a time on mobile, with question navigation.
-   Display progress and server-derived remaining time.
-   Support mark-for-review.
-   Autosave each answer through an authenticated API.
-   Preserve answers during temporary connectivity loss where possible.
-   Show connection and pending-save indicators.
-   Prevent duplicate active attempts.
-   Auto-submit at the server-side deadline.
-   Make manual submission idempotent.
-   Validate every answer against the attempt's immutable quiz version.
-   Keep correct answers server-side until results are released.

### 7.6 Results and history

Student result view: - Total score and maximum score. - Correct, incorrect and unanswered counts. - Accuracy percentage and time taken. - Question-by-question review when released. - Correct answer and explanation when released. - Previous attempts and historical trend.

Teacher result view: - Participant count, started count, submitted count and completion rate. - Average, median, highest and lowest scores. - Question-wise correctness and topic/difficulty performance. - Individual student results within authorized scope. - CSV/XLSX export. - Filters for classroom, quiz, room and date.

Admin result view: - Global metrics and filters by classroom, teacher, quiz, room, date and student. - Access to all result records with audit logging for sensitive views/exports.

Analytics must clearly distinguish enrolled students, distinct students who attempted, total attempts, submitted attempts and non-enrolled participants. Never label attempt count as student count.

### 7.7 Draft resume

Drafts persist quiz metadata, source content/file references, language, generation settings, generated questions, teacher edits, selected questions, classroom associations, workflow status and last-updated timestamp. Autosave edits with a debounce and visible save state. Use optimistic concurrency/version fields to prevent stale tabs overwriting newer work.

## 8. AI question-generation requirements

Use a controlled multi-step workflow:

1.  Content analyzer identifies facts, concepts, entities, terminology and source spans.
2.  Question generator creates MCQs and distractors in the selected language.
3.  Priority/difficulty evaluator assigns importance 1--10, difficulty and topic tags.
4.  Validator checks schema, source support, answer consistency, ambiguity and duplicates.
5.  Teacher review is mandatory before publication.

Every generated question includes question text, four options for standard MCQ, correct option key, explanation, priority score, difficulty, topic/concept tag, source reference, validation status/warnings and language.

AI must not invent source-specific facts. If the source is insufficient, flag or reject the question. AI validation is not a guarantee of truth.

## 9. Mobile-first UX requirements

All primary workflows must work at 360px viewport width and above, with graceful behaviour on smaller screens.

Student: - Large readable text and touch targets. - One question per screen. - Visible timer and progress. - Easy next/previous navigation. - No horizontal scrolling. - Hindi Unicode font support. - Clear submit confirmation and saved/offline indicators.

Teacher: - Mobile-friendly question cards rather than wide tables. - Touch-friendly source paste/upload and question editing. - Bottom action bar for save/preview/publish where appropriate. - Responsive classroom and quiz dashboards.

Admin: - Responsive cards and stacked tables on narrow screens. - Classroom management, assignment screens and filters usable on phones. - Search, filters and pagination. - Confirmation for destructive actions.

Use accessible semantic HTML, adequate contrast, visible focus states and keyboard support. Consider installable PWA support.

## 10. Non-functional requirements

-   Initial expected concurrency: approximately 50 simultaneous quiz participants.
-   Design for bursty submissions near quiz deadline.
-   Ordinary API reads/writes should generally complete within 500ms under normal load, excluding external AI processing.
-   AI generation runs in background jobs.
-   Database is the source of truth for quiz, room and attempt state.
-   Server is authoritative for time and scoring.
-   Use transactions for attempt creation, final submission and result calculation.
-   Use idempotency for submit operations.
-   Provide automated backups and tested restore procedure.
-   Use centralized error logging and basic performance monitoring.
-   Rate-limit OTP, joins, generation and submissions.
-   Minimize personal data and define retention policy.

## 11. Acceptance criteria

-   Super admin can promote a student to teacher and revoke that role.
-   Admin can create/edit/archive multiple classrooms and assign teachers/students.
-   Teachers can access only assigned classrooms and create classroom-targeted quizzes.
-   A teacher can reuse a quiz across multiple classrooms by creating separate rooms.
-   Students can join a quiz without selecting a classroom.
-   Joining a quiz does not automatically enroll a student in its classroom.
-   Admin/teacher dashboards distinguish enrolled headcount, distinct quiz participants, non-enrolled participants and total attempts.
-   Admin/teacher can filter how many distinct students attempted each quiz by classroom, quiz, room and date.
-   Teachers can create, save, resume, publish and duplicate quizzes.
-   AI-generated questions require teacher approval.
-   Hindi and English quizzes render correctly on mobile.
-   Public, unlisted and password-protected rooms work.
-   Students can resume a verified browser session without re-entering details.
-   Switching profiles does not mix histories.
-   Results persist in PostgreSQL and appear in student history.
-   Teachers see only authorized quiz/classroom/student data.
-   Admin can inspect platform-wide dashboards and records.
-   Server-side timer and scoring cannot be bypassed by changing browser time or client payloads.
-   Correct answers are not leaked before release.
-   A 50-participant load test passes with no lost or duplicated submissions.
