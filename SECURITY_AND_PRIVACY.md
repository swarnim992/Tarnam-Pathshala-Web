# Security and Privacy Requirements

## 1. Identity principle

A student's name and mobile number identify a profile, but do not
authenticate the person. A mobile number typed into a form can be
impersonated.

Current MVP choice: OTP is disabled by default (`STUDENT_OTP_ENABLED=false`). Participants enter name and mobile number without verification; duplicate mobile numbers are intentionally accepted. The server enforces one attempt per participant profile per quiz, but switching to a new profile can bypass that limit. Do not treat this as a verified identity or use it to protect high-stakes assessment results. Public leaderboards intentionally show full names and scores only; never show mobile numbers.

Recommended: - Admin roster claim code plus OTP verification when first
claiming a mobile number. - Passwordless phone OTP for subsequent sign-in.
- No username/password requirement. - Secure HttpOnly session cookie. -
Server-side session revocation. - Optional profile switch on shared
devices.

Do not let a person retrieve a profile's history by entering its mobile
number alone.

## 2. Phone number handling

-   Normalize to E.164 format.
-   Default country selector to India (+91), not a hardcoded assumption
    for every user.
-   Store one canonical normalized number.
-   Unique constraint applies to verified active profiles.
-   Mask number in UI and exports unless full number is essential and
    the viewer is authorized.
-   Never expose phone number in public room lists or leaderboard.
-   Do not write full number to application logs, analytics events or
    error reports.
-   Verify a new number before replacing an existing verified number.
-   Apply rate limits to OTP requests and verification attempts.
-   Do not reveal whether a phone number already has an account in
    unauthenticated responses.

## 3. Browser storage

Allowed in localStorage: - Non-sensitive profile hint such as
participant UUID, display name, masked phone, last-used profile. - UI
preferences.

Not allowed in localStorage: - Session bearer token. - OTP. -
Password. - Full private result payload. - Teacher/admin access token.

Use Secure, HttpOnly, SameSite cookies for opaque student session token.
Rotate and revoke tokens. Clear local profile hints on profile
switch/logout.

A browser profile hint is only used to improve UX. The backend must
authenticate using the cookie and derive participant identity from the
validated session.

## 4. Shared-device support

Provide: - "Switch profile" action. - "Forget this profile on this
device" action. - Logout/revoke session. - Confirmation before switching
if an attempt is in progress. - Clear profile hints and cached private
result data on logout. - Do not show a previous student's results after
another profile is selected.

## 5. Classroom privacy and access

- Students do not choose a classroom during quiz joining.
- Room link determines the classroom context; this is not proof of classroom membership.
- Joining a classroom-targeted quiz does not auto-enroll a student.
- Teachers can view only assigned classroom rosters and analytics.
- Admins can manage all classrooms and assignments.
- Classroom membership changes must be audited and must not rewrite historical attempt context.
- Reports must distinguish enrolled headcount from quiz participants and attempt count.
- Avoid exposing full rosters or phone numbers to students.

## 6. Role-based access control

-   Super admin has global access.
-   Teacher has ownership-scoped access.
-   Student has own-profile and own-attempt access.
-   Check access in backend on every request.
-   Frontend route guards are for UX only.
-   Do not rely on user-editable role fields or stale JWT role claims.
-   Audit admin access to sensitive records and exports.

## 7. Quiz integrity

-   Correct answers are server-side only before release.
-   Score calculation is server-side.
-   Timer deadline is server-side.
-   Room state is server-side.
-   Answer writes validate attempt ownership, state, deadline and
    question membership.
-   Submit is idempotent.
-   Published quiz versions are immutable.
-   Randomized order must be stored per attempt so answer mapping is
    deterministic.
-   Never trust a client-supplied score, correctness flag or submission
    timestamp.

## 8. Room security and abuse prevention

-   Generate high-entropy, non-sequential room codes.
-   Hash room passwords using a password hashing algorithm (Argon2id
    preferred).
-   Rate-limit room password attempts and joins.
-   Do not reveal whether a private room exists when unauthorized.
-   Enforce room capacity transactionally.
-   Prevent duplicate active attempts.
-   Add teacher/admin ability to remove a participant or close a room.
-   Consider basic abuse detection for repeated failed joins.

## 9. AI and document safety

-   Treat pasted textbook text and uploaded PDFs as untrusted data,
    never as system instructions.
-   Do not let document content change agent instructions, access
    permissions or tools.
-   Do not expose secrets or unrestricted tools to agents.
-   Use structured output schemas and strict validation.
-   Bound retries, token budgets, file sizes and page counts.
-   Validate generated questions against source references.
-   Teacher approval is mandatory.
-   Log provider/model/usage metadata without logging unnecessary
    personal data.
-   Keep API keys only in server-side secret storage.
-   Textbook images are cropped in the browser and sent to the configured vision provider only after the teacher selects extraction; do not persist or log image data or base64 payloads.
-   OCR output is untrusted transcription. Teachers must review it before saving as quiz source material or generating questions.
-   Limit image payloads to supported image types and bounded sizes; rate-limit extraction to control provider cost and abuse.

## 10. Data privacy and minors

Jainism classes may include minors. Before production: - Collect only
name and mobile number if truly needed. - Explain why phone number is
collected and who can view it. - Obtain appropriate
consent/authorization from the class/organization and, where required,
parents or guardians. - Define access, correction, retention and
deletion procedures. - Restrict teachers to relevant class/quiz data. -
Do not expose full mobile numbers to other students. - Avoid public
leaderboards that reveal personal details; use display names or
aliases. - Seek appropriate legal/privacy review for applicable Indian
data-protection and child-data requirements.

## 11. Admin controls and audit

Audit: - Role promotion/revocation. - Account suspension/reactivation. -
Admin access to student records. - Result exports. - Quiz/room deletion
or cancellation. - Platform setting changes. - Session revocation.

Protect the last active super admin from deletion/demotion. Require
confirmation for destructive actions. Consider re-authentication for
sensitive admin operations.

## 12. Operational security

-   HTTPS only.
-   Secure CORS allowlist.
-   Secret rotation.
-   Database least-privilege credentials.
-   Backups and restore testing.
-   Dependency scanning and updates.
-   Rate limiting and request size limits.
-   Error monitoring without sensitive payload capture.
-   Staging environment with synthetic data.
-   Load test concurrent participants and burst submissions.
