# Database Design

PostgreSQL is the system of record. Use UUID primary keys, UTC
timestamps (`timestamptz`), foreign keys, explicit indexes and Alembic
migrations.

The schema below is a logical baseline. Refine types and constraints
during implementation, but preserve the security and lifecycle rules.
For the current implemented tables and migration head, see [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md); some logical entities below are planned but do not exist in the database yet.

**Current MVP schema delta:** migration `0008_public_quiz_attempts` adds `quizzes.starts_at` and `quizzes.ended_at`, plus `quiz_attempts` and `student_answers`. An attempt references its participant and quiz (unique `(participant_id, quiz_id)`) as well as the immutable `quiz_version_id`; this enforces one attempt per profile per quiz even if a later quiz version is created. The participant session is unverified because OTP is off; duplicate phone values are expected and allowed. The room-based tables described later in this logical target are not present yet.

## 1. users

Application profile for teachers and administrators. Students have a
separate participant profile.

  Column       Type            Notes
  ------------ --------------- --------------------------------------
  id           uuid PK         Matches Supabase Auth user ID
  full_name    text            Required
  email        text nullable   From teacher/admin auth
  role         enum/text       `super_admin`, `teacher`
  status       enum/text       `active`, `suspended`, `deactivated`
  created_at   timestamptz     
  updated_at   timestamptz     

Students must not be promoted by editing a client-side field. Admin role
changes occur through audited backend operations.

## 2. participants

  Column               Type                   Notes
  -------------------- ---------------------- --------------------------------------
  id                   uuid PK                Internal student ID
  full_name            text                   Required
  mobile_e164          text nullable          Normalized phone, added only through the verified identity flow
  mobile_verified_at   timestamptz nullable   Null if not verified
  auth_user_id         uuid nullable          Supabase Auth ID linked after verified phone OTP
  claim_code_hash      text nullable          One-time admin enrollment code hash
  claim_code_expires_at timestamptz nullable  Enrollment code expiry
  claimed_at           timestamptz nullable   When a roster profile was claimed
  status               text                   `active`, `suspended`, `deactivated`
  created_at           timestamptz            
  updated_at           timestamptz            
  last_seen_at         timestamptz nullable   

Constraint: the partial unique index applies only to active verified profiles. Current public MVP participants are unverified, so duplicate mobile values are allowed. Never store mobile numbers in logs or expose them in public responses.

Admin-created classroom roster-only entries may have no phone number and
are not authenticated student profiles. They cannot access sessions or
results until a verified identity flow links them.

## 3. participant_sessions

  Column               Type                   Notes
  -------------------- ---------------------- -----------------------------
  id                   uuid PK                
  participant_id       uuid FK                
  token_hash           text unique            Hash of opaque random token
  expires_at           timestamptz            
  revoked_at           timestamptz nullable   
  created_at           timestamptz            
  last_used_at         timestamptz nullable   
  user_agent_summary   text nullable          Minimize fingerprinting

Index `(participant_id, expires_at)` and unique `token_hash`. Store only a
SHA-256 hash of the opaque random session token; the raw value is kept only
in a Secure, HttpOnly, SameSite cookie by the Next.js server.


## 4. classrooms

Admin-managed cohort/level. Names are configurable (e.g. Level 1, Level 2).

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text | Required, e.g. Level 1 |
| description | text nullable | |
| academic_session | text nullable | Optional grouping/year |
| display_order | integer | For UI sorting |
| status | text | `active`, `archived` |
| created_by | uuid FK users.id | Admin creator |
| created_at | timestamptz | |
| updated_at | timestamptz | |

Unique active classroom name within an academic session (implement as a suitable partial/composite unique index).

## 5. classroom_teachers

Many-to-many teacher assignment.

| Column | Type | Notes |
|---|---|---|
| classroom_id | uuid FK classrooms.id | |
| teacher_id | uuid FK users.id | Must have teacher role |
| assigned_by | uuid FK users.id | Admin |
| assigned_at | timestamptz | |
| status | text | `active`, `revoked` |

Composite PK `(classroom_id, teacher_id)` or surrogate ID with unique constraint. A teacher may be assigned to multiple classrooms.

## 6. classroom_memberships

Many-to-many student enrollment. Membership is independent of quiz participation.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| classroom_id | uuid FK classrooms.id | |
| participant_id | uuid FK participants.id | |
| status | text | `active`, `ended`, `transferred` |
| assigned_by | uuid FK users.id | Admin/authorized teacher |
| joined_at | timestamptz | |
| ended_at | timestamptz nullable | |

Use a partial unique index to prevent more than one active membership for the same `(classroom_id, participant_id)`. Do not delete old membership rows when moving students; end the old membership and create a new one.

## 7. quiz_classrooms

Allows a reusable quiz to be targeted to multiple classrooms.

| Column | Type | Notes |
|---|---|---|
| quiz_id | uuid FK quizzes.id | |
| classroom_id | uuid FK classrooms.id | |
| assigned_by | uuid FK users.id | |
| assigned_at | timestamptz | |

Unique `(quiz_id, classroom_id)`. A general quiz may have no rows. Teachers may assign only to classrooms where they have active assignment; admins may assign globally.

## 8. teacher_profiles

  Column                Type                        Notes
  --------------------- --------------------------- -------
  user_id               uuid PK/FK users.id         
  display_name          text                        
  created_by_admin_id   uuid FK users.id nullable   
  created_at            timestamptz                 

## 9. quizzes

Represents a reusable quiz container.

  -----------------------------------------------------------------------
  Column                  Type                    Notes
  ----------------------- ----------------------- -----------------------
  id                      uuid PK                 

  owner_teacher_id        uuid FK users.id        

  title                   text                    

  description             text nullable           

  language                text                    `hi` or `en`

  chapter                 text nullable           

  status                  text                    `draft`, `ready`,
                                                  `published`, `archived`

  current_version_id      uuid nullable           Points to latest
                                                  published/current
                                                  version

  created_at              timestamptz             

  updated_at              timestamptz             

  archived_at             timestamptz nullable    
  -----------------------------------------------------------------------

Index `(owner_teacher_id, status, updated_at desc)`.

## 10. quiz_sources

  Column              Type                 Notes
  ------------------- -------------------- -------------------------
  id                  uuid PK              
  quiz_id             uuid FK quizzes.id   
  source_type         text                 `pasted_text`, `pdf`
  original_filename   text nullable        
  storage_path        text nullable        Private bucket path
  extracted_text      text nullable        Consider size limits
  source_metadata     jsonb                Page/paragraph metadata
  created_at          timestamptz          

Do not make source documents publicly readable by default.

## 11. quiz_versions

Immutable published snapshot.

  Column              Type                 Notes
  ------------------- -------------------- ---------------------------
  id                  uuid PK              
  quiz_id             uuid FK quizzes.id   
  version_number      integer              Unique per quiz
  title_snapshot      text                 
  language_snapshot   text                 
  settings_snapshot   jsonb                Duration/scoring defaults
  published_by        uuid FK users.id     
  published_at        timestamptz          

Unique `(quiz_id, version_number)`.

## 12. questions

Question bank record, potentially reusable.

  -----------------------------------------------------------------------
  Column                  Type                    Notes
  ----------------------- ----------------------- -----------------------
  id                      uuid PK                 

  quiz_id                 uuid FK quizzes.id      

  question_text           text                    

  explanation             text nullable           

  language                text                    `hi` or `en`

  priority_score          smallint                1--10

  difficulty              text                    `easy`, `medium`,
                                                  `hard`

  topic_tag               text nullable           

  source_reference        jsonb nullable          Page/paragraph/span

  validation_status       text                    `pending`, `warning`,
                                                  `verified`, `rejected`

  created_by              text                    `ai`, `teacher`

  created_at              timestamptz             

  updated_at              timestamptz             
  -----------------------------------------------------------------------

Check `priority_score between 1 and 10`.

## 13. question_options

  Column          Type                   Notes
  --------------- ---------------------- -------------------
  id              uuid PK                
  question_id     uuid FK questions.id   
  option_key      text                   A/B/C/D
  option_text     text                   
  is_correct      boolean                Server-only field
  display_order   smallint               

Unique `(question_id, option_key)` and `(question_id, display_order)`.

Correct-answer fields must never be included in student-facing question
APIs before release.

## 14. quiz_version_questions

Immutable relation between a published quiz version and questions.

  -----------------------------------------------------------------------
  Column                  Type                    Notes
  ----------------------- ----------------------- -----------------------
  id                      uuid PK                 

  quiz_version_id         uuid FK                 
                          quiz_versions.id        

  question_id             uuid FK questions.id    

  position                integer                 

  points                  numeric                 

  question_snapshot       jsonb                   Full immutable
                                                  question/options
                                                  snapshot, including
                                                  answer key

  created_at              timestamptz             
  -----------------------------------------------------------------------

Unique `(quiz_version_id, position)`.

The snapshot ensures edits to the question bank cannot change historical
attempts.

## 15. ai_generation_jobs

  ------------------------------------------------------------------------------------
  Column                  Type                    Notes
  ----------------------- ----------------------- ------------------------------------
  id                      uuid PK                 

  quiz_id                 uuid FK quizzes.id      

  requested_by            uuid FK users.id        

  status                  text                    `queued`, `processing`, `succeeded`,
                                                  `failed`, `cancelled`

  input_config            jsonb                   Language/count/difficulty/priority

  output_metadata         jsonb nullable          Provider/model/usage

  error_code              text nullable           Do not store secrets

  error_message           text nullable           Sanitized

  attempts                integer                 Retry count

  created_at              timestamptz             

  started_at              timestamptz nullable    

  completed_at            timestamptz nullable    
  ------------------------------------------------------------------------------------

Index `(status, created_at)` for worker polling.

## Current MVP: public quiz attempts (migration 0008)

The active implementation does not use the room-based attempt model below yet.

- `quizzes.starts_at` (nullable) schedules public availability; `quizzes.ended_at` records manual closure. A published quiz is active after its scheduled start until ended; completed quizzes remain public as past quizzes.
- `quiz_attempts`: `id`, `participant_id`, `quiz_id`, `quiz_version_id`, `score`, `correct_count`, `question_count`, `submitted_at`. Unique `(participant_id, quiz_id)` enforces one submission per participant profile per quiz across versions.
- `student_answers`: `id`, `attempt_id`, immutable `quiz_version_questions.id`, optional immutable `quiz_version_options.id`, `is_correct`. Unique `(attempt_id, question_id)`.
- Public leaderboards select participant full name and score only. Mobile values are never returned.

## 16. quiz_rooms

  Column             Type                       Notes
  ------------------ -------------------------- ------------------------------------------------------
  id                 uuid PK                    
  quiz_version_id    uuid FK quiz_versions.id
  classroom_id       uuid FK classrooms.id nullable (null for general room)   
  teacher_id         uuid FK users.id           
  room_code          text unique                Random, non-sequential
  visibility         text                       `public`, `unlisted`, `private`
  password_hash      text nullable              Never store plaintext
  status             text                       `scheduled`, `waiting`, `live`, `ended`, `cancelled`
  starts_at          timestamptz nullable       
  join_deadline_at   timestamptz nullable       
  ends_at            timestamptz nullable       
  duration_seconds   integer                    
  max_participants   integer nullable           
  settings           jsonb                      Late join, attempts, randomization, results
  created_at         timestamptz                

Index `(visibility, status, starts_at)` and
`(teacher_id, created_at desc)`.

## 17. room_participants

Tracks joining independent of whether an attempt starts.

  Column           Type                      Notes
  ---------------- ------------------------- ---------------------------------------------
  id               uuid PK                   
  room_id          uuid FK quiz_rooms.id     
  participant_id   uuid FK participants.id   
  joined_at        timestamptz               
  status           text                      `joined`, `started`, `completed`, `removed`

Unique `(room_id, participant_id)` for one participation per room unless
room settings explicitly allow multiple attempts.

## 18. quiz_attempts

  -----------------------------------------------------------------------
  Column                  Type                    Notes
  ----------------------- ----------------------- -----------------------
  id                      uuid PK                 

  room_id                 uuid FK quiz_rooms.id   

  participant_id          uuid FK participants.id 

  quiz_version_id         uuid FK                 
                          quiz_versions.id        

  status                  text                    `in_progress`,
                                                  `submitted`,
                                                  `auto_submitted`,
                                                  `expired`, `voided`

  started_at              timestamptz             Server timestamp

  deadline_at             timestamptz             Server-calculated

  submitted_at            timestamptz nullable    

  score                   numeric nullable        

  max_score               numeric                 

  correct_count           integer nullable        

  incorrect_count         integer nullable        

  unanswered_count        integer nullable        

  duration_seconds        integer nullable        

  result_released_at      timestamptz nullable    

  result_snapshot         jsonb nullable          
  -----------------------------------------------------------------------

Unique `(room_id, participant_id)` for one attempt by default. Add
attempt number only if multiple attempts are supported.

## 19. student_answers

  Column               Type                                   Notes
  -------------------- -------------------------------------- -------
  id                   uuid PK                                
  attempt_id           uuid FK quiz_attempts.id               
  question_id          uuid FK questions.id                   
  selected_option_id   uuid FK question_options.id nullable   
  marked_for_review    boolean                                
  answered_at          timestamptz nullable                   
  updated_at           timestamptz                            

Unique `(attempt_id, question_id)`. Validate selected option belongs to
the relevant question and quiz version in backend logic or a suitable
database constraint/trigger.

## 20. audit_logs

  Column                 Type            Notes
  ---------------------- --------------- ------------------------------------------
  id                     uuid PK         
  actor_user_id          uuid nullable   Admin/teacher actor
  actor_participant_id   uuid nullable   Student actor if needed
  action                 text            
  target_type            text            
  target_id              uuid nullable   
  metadata               jsonb           Avoid personal data/secrets
  ip_hash                text nullable   Optional privacy-preserving abuse signal
  created_at             timestamptz     

Log role changes, account suspension, exports, admin access to sensitive
results, room cancellation and destructive actions.

## 21. Relationships summary

-   One teacher owns many quizzes.
-   One quiz has many source documents and questions.
-   One quiz has many immutable published versions.
-   One version contains many question snapshots.
-   One version can be used by many rooms.
-   One room has many participants and attempts.
-   One participant has many attempts and sessions.
-   One attempt has many answers.
-   One teacher can view results only within their authorized scope.
-   Super admins can access platform-wide records, with sensitive access
    audited.

## 22. Indexing and performance

At minimum: - `participants(mobile_e164)` unique for verified active
profiles. - `participant_sessions(token_hash)` unique. -
`quizzes(owner_teacher_id, status, updated_at)`. -
`quiz_rooms(room_code)` unique. -
`quiz_rooms(visibility, status, starts_at)`. -
`quiz_attempts(room_id, status)`. -
`quiz_attempts(participant_id, submitted_at desc)`. -
`student_answers(attempt_id, question_id)` unique. -
`ai_generation_jobs(status, created_at)`.

Use pagination for all lists. Avoid loading all historical attempts for
dashboards; use indexed aggregate queries and add cached aggregates only
when measured performance requires them.

## 23. Privacy and retention

-   Store only necessary personal information.
-   Mask phone numbers in UI by default.
-   Never log OTPs, session tokens or full phone numbers.
-   Restrict access to source documents.
-   Define a retention/deletion policy before production.
-   Support account deactivation and data correction.
-   Consider legal/privacy obligations for minors and obtain appropriate
    organizational guidance before collecting student phone numbers.

## 24. Classroom reporting semantics

Every classroom dashboard must clearly distinguish:
- Enrolled students: distinct participants with active membership at the selected reporting date.
- Quiz participants: distinct participants with at least one attempt in a room assigned to that classroom.
- Attempts: total attempt records (normally one per student per room).
- Completed attempts: attempts submitted or auto-submitted.
- Non-enrolled participants: quiz participants without an active classroom membership at attempt time.

Use `classroom_id_at_attempt` and membership effective dates to calculate historical enrollment accurately. Do not infer membership from a quiz attempt. Moving a student between classrooms must not rewrite old attempts.
