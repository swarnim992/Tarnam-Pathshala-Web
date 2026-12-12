"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { signOut, createClassroom, createTeacher, resetTeacherPassword, updateClassroom, assignClassroomTeacher, revokeClassroomTeacher, archiveClassroom, enrollStudent, endStudentMembership, type FeedbackState, type StudentEnrollmentState } from "@/app/actions";

export type Teacher = { id: string; full_name: string; email: string | null; role: "teacher" | "super_admin" };
export type Classroom = {
  id: string;
  name: string;
  description: string | null;
  academic_session: string | null;
  display_order: number;
  status: string;
  created_at: string;
  updated_at: string;
  teachers: { teacher: Teacher; assigned_at: string; status: string }[];
  students: { participant_id: string; full_name: string; joined_at: string; status: string; identity_verified: boolean }[];
};

const inputClass = "w-full rounded-lg border border-[#dfe6df] bg-white px-3 py-2.5 text-sm text-[#26342e] outline-none transition focus:border-[#66836c] focus:ring-2 focus:ring-[#66836c]/15";

function StudentEnrollmentForm({ classroomId }: { classroomId: string }) {
  const [state, action, pending] = useActionState<StudentEnrollmentState, FormData>(enrollStudent, {});
  return <>
    <form action={action} className="flex flex-col gap-2 sm:flex-row">
      <input type="hidden" name="classroom_id" value={classroomId} />
      <label className="sr-only" htmlFor={`student-name-${classroomId}`}>Student full name</label>
      <input id={`student-name-${classroomId}`} className={inputClass} name="full_name" placeholder="Student full name" required maxLength={200} />
      <button disabled={pending} className="shrink-0 rounded-lg border border-[#d8e2d8] bg-[#f5f8f3] px-4 py-2.5 text-xs font-semibold text-[#45684f] hover:bg-[#edf4eb] disabled:opacity-60">{pending ? "Enrolling…" : "Enroll student"}</button>
    </form>
    {state.error && <p role="alert" className="mt-2 text-xs text-[#8f4d39]">{state.error}</p>}
    {state.claimCode && <div role="status" className="mt-3 rounded-lg border border-[#eadfc9] bg-[#fffaf0] p-3">
      <strong className="block text-xs text-[#654f2f]">Give {state.fullName} this one-time claim code</strong>
      <code className="mt-2 block select-all rounded bg-white px-3 py-2 text-center font-mono text-lg font-bold tracking-[.16em] text-[#355d49]">{state.claimCode}</code>
      <p className="mt-2 text-[10px] leading-relaxed text-[#806c4d]">This code is shown only now and expires in 30 days. The student must also verify their own phone by SMS. Don’t post the code publicly.</p>
    </div>}
  </>;
}

function TeacherCreateForm() {
  const [state, action, pending] = useActionState<FeedbackState, FormData>(createTeacher, {});
  return <form action={action} className="mt-4 grid gap-3">
    <label className="grid gap-1 text-xs font-semibold text-[#59655d]">Teacher name<input className={inputClass} name="full_name" autoComplete="name" required maxLength={200} /></label>
    <label className="grid gap-1 text-xs font-semibold text-[#59655d]">Email<input className={inputClass} name="email" type="email" autoComplete="email" required maxLength={320} /></label>
    <label className="grid gap-1 text-xs font-semibold text-[#59655d]">Initial password<input className={inputClass} name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} /></label>
    <p className="text-[10px] leading-relaxed text-[#838b85]">The teacher can change this password after signing in. Share it privately.</p>
    {state.error && <p role="alert" className="text-xs text-[#8f4d39]">{state.error}</p>}
    {state.success && <p role="status" className="text-xs text-[#426349]">{state.success}</p>}
    <button disabled={pending} className="rounded-lg bg-[#355d49] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-60">{pending ? "Creating..." : "Create teacher account"}</button>
  </form>;
}

function TeacherPasswordForm({ teacher }: { teacher: Teacher }) {
  const [state, action, pending] = useActionState<FeedbackState, FormData>(resetTeacherPassword, {});
  return <details className="mt-2">
    <summary className="cursor-pointer text-[10px] font-semibold text-[#52705a]">Reset password</summary>
    <form action={action} className="mt-2 grid gap-2">
      <input type="hidden" name="teacher_id" value={teacher.id} />
      <label className="sr-only" htmlFor={`teacher-password-${teacher.id}`}>New password for {teacher.full_name}</label>
      <input id={`teacher-password-${teacher.id}`} className={inputClass} name="password" type="password" autoComplete="new-password" placeholder="New password (8+ characters)" required minLength={8} maxLength={128} />
      {state.error && <p role="alert" className="text-[10px] text-[#8f4d39]">{state.error}</p>}
      {state.success && <p role="status" className="text-[10px] text-[#426349]">{state.success}</p>}
      <button disabled={pending} className="justify-self-start rounded-lg border border-[#d8e2d8] px-3 py-2 text-[10px] font-semibold text-[#45684f] disabled:opacity-60">{pending ? "Saving..." : "Save new password"}</button>
    </form>
  </details>;
}

export function ClassroomManager({
  classrooms,
  teachers,
  errorMessage,
  actionError,
  saved,
}: {
  classrooms: Classroom[];
  teachers: Teacher[];
  errorMessage: string;
  actionError?: string;
  saved: boolean;
}) {
  const [query, setQuery] = useState("");
  const visibleClassrooms = classrooms.filter((classroom) =>
    `${classroom.name} ${classroom.academic_session ?? ""}`.toLowerCase().includes(query.toLowerCase()),
  );
  const actionMessages: Record<string, string> = {
    create: "Could not create the classroom. Check the name and try again.",
    assign: "Could not assign that teacher. Refresh and try again.",
    revoke: "Could not remove the teacher assignment. Refresh and try again.",
    archive: "Could not archive this classroom. Refresh and try again.",
    update: "Could not save the classroom details. Check the fields and try again.",
    enroll: "Could not add this student. Check the name and try again.",
    "end-membership": "Could not end this membership. Refresh and try again.",
  };

  return (
    <main className="landing-page min-h-screen text-[#202a3c]">
      <aside className="sidebar admin-sidebar">
        <a href="/teacher" className="brand" aria-label="Tarnam Pathshala home">
          <span className="brand-mark">T</span>
          <span><strong>tarnam</strong><small>PATHSHALA</small></span>
        </a>
        <div className="workspace-label">ADMIN WORKSPACE</div>
        <nav className="main-nav" aria-label="Admin navigation">
          <a href="/teacher" className="nav-item"><span className="nav-icon">&#9635;</span>Teaching space</a>
          <a href="/admin/classrooms" className="nav-item active"><span className="nav-icon">&#8962;</span>Classrooms</a>
          <Link href="/teacher/settings" className="nav-item"><span className="nav-icon">&#9881;</span>Settings</Link>
        </nav>
        <div className="sidebar-bottom">
          <form action={signOut} className="profile-row"><span className="avatar">A</span><span className="profile-info"><strong>Administrator</strong><small>Super admin</small></span><button className="sign-out" type="submit">Sign out</button></form>
        </div>
      </aside>

      <section className="main-content admin-main">
        <header className="topbar admin-topbar">
          <div className="breadcrumb">Admin <span>/</span> <strong>Classrooms</strong></div>
          <div className="topbar-actions"><span className="topbar-date">Super admin workspace</span><form action={signOut}><button className="sign-out top-sign-out" type="submit">Sign out</button></form></div>
        </header>

        <div className="content-wrap admin-content">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <div className="text-[10px] font-bold tracking-[.17em] text-[#718077]">LEARNING STRUCTURE</div>
              <h1 className="mt-3 text-[clamp(31px,3vw,38px)] font-semibold tracking-tight">Classrooms</h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#838b85]">Create cohorts and assign teaching teams.</p>
            </div>
            <span className="rounded-full bg-[#edeeff] px-3 py-1.5 text-xs font-semibold text-[#5262b8]">{classrooms.length} active</span>
          </div>

          {errorMessage && <div role="alert" className="mt-6 rounded-lg border border-[#efd8cf] bg-[#fff8f5] px-4 py-3 text-sm text-[#8f4d39]">{errorMessage}</div>}
          {actionError && <div role="alert" className="mt-6 rounded-lg border border-[#efd8cf] bg-[#fff8f5] px-4 py-3 text-sm text-[#8f4d39]">{actionMessages[actionError] ?? "The requested action could not be completed."}</div>}
          {saved && <div role="status" className="mt-6 rounded-lg border border-[#d9e7d9] bg-[#f2f8f1] px-4 py-3 text-sm text-[#426349]">Changes saved.</div>}

          <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,.8fr)]">
            <section>
              <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-semibold">Active classrooms</h2>
                <label className="relative block sm:w-64"><span className="sr-only">Search classrooms</span><span className="absolute left-3 top-2.5 text-[#929990]">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search classrooms" className={`${inputClass} pl-9`} /></label>
              </div>
              <div className="grid gap-3">
                {visibleClassrooms.length === 0 ? <div className="rounded-xl border border-dashed border-[#dfe6df] bg-white px-5 py-12 text-center"><div className="text-2xl text-[#9bad9c]">⌂</div><strong className="mt-3 block text-sm">{classrooms.length ? "No matching classrooms" : "No classrooms yet"}</strong><p className="mt-1 text-xs text-[#838b85]">Create a classroom to begin assigning teachers.</p></div> : visibleClassrooms.map((classroom) => {
                  const assignedIds = new Set(classroom.teachers.map((assignment) => assignment.teacher.id));
                  const available = teachers.filter((teacher) => !assignedIds.has(teacher.id));
                  return <article key={classroom.id} className="rounded-xl border border-[#e5ebe4] bg-white p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eef5ee] text-lg text-[#66876d]">⌂</span><div className="min-w-0"><h3 className="font-semibold">{classroom.name}</h3><p className="mt-1 text-xs text-[#838b85]">{classroom.academic_session || "No academic session"}{classroom.description ? ` · ${classroom.description}` : ""}</p></div></div>
                      <form action={archiveClassroom} onSubmit={(event) => { if (!window.confirm(`Archive ${classroom.name}? It will no longer appear in active classroom lists.`)) event.preventDefault(); }}><input type="hidden" name="classroom_id" value={classroom.id} /><button className="rounded-lg px-3 py-2 text-xs font-semibold text-[#8a5a47] hover:bg-[#fff6f2]">Archive</button></form>
                    </div>
                    <details className="mt-4 border-t border-[#eef1ed] pt-3">
                      <summary className="cursor-pointer list-none text-xs font-semibold text-[#59655d]">Edit classroom details</summary>
                      <form action={updateClassroom} className="mt-3 grid gap-3 sm:grid-cols-2">
                        <input type="hidden" name="classroom_id" value={classroom.id} />
                        <label className="grid gap-1 text-[11px] font-semibold text-[#59655d]">Name<input className={inputClass} name="name" defaultValue={classroom.name} required maxLength={200} /></label>
                        <label className="grid gap-1 text-[11px] font-semibold text-[#59655d]">Academic session<input className={inputClass} name="academic_session" defaultValue={classroom.academic_session ?? ""} maxLength={100} /></label>
                        <label className="grid gap-1 text-[11px] font-semibold text-[#59655d] sm:col-span-2">Description<textarea className={`${inputClass} resize-y`} name="description" defaultValue={classroom.description ?? ""} rows={2} maxLength={4000} /></label>
                        <label className="grid gap-1 text-[11px] font-semibold text-[#59655d]">Display order<input className={inputClass} name="display_order" type="number" min="0" defaultValue={classroom.display_order} /></label>
                        <div className="flex items-end"><button className="rounded-lg border border-[#d8e2d8] bg-[#f5f8f3] px-4 py-2.5 text-xs font-semibold text-[#45684f] hover:bg-[#edf4eb]">Save details</button></div>
                      </form>
                    </details>
                    <div className="mt-5 border-t border-[#eef1ed] pt-4">
                      <div className="mb-3 flex items-center justify-between"><span className="text-[10px] font-bold tracking-[.13em] text-[#89928b]">TEACHING TEAM</span><span className="rounded-full bg-[#f3f6f2] px-2.5 py-1 text-[10px] text-[#647169]">{classroom.teachers.length}</span></div>
                      {classroom.teachers.length ? <ul className="mb-4 grid gap-2 sm:grid-cols-2">{classroom.teachers.map((assignment) => <li key={assignment.teacher.id} className="flex min-w-0 items-center gap-2 rounded-lg bg-[#f8faf7] px-3 py-2"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#e4ede5] text-[10px] font-bold text-[#46644f]">{assignment.teacher.full_name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span><span className="min-w-0 flex-1 truncate text-xs font-medium">{assignment.teacher.full_name}</span><form action={revokeClassroomTeacher}><input type="hidden" name="classroom_id" value={classroom.id} /><input type="hidden" name="teacher_id" value={assignment.teacher.id} /><button className="rounded px-1.5 py-1 text-[10px] text-[#879188] hover:bg-white hover:text-[#8a5a47]" aria-label={`Remove ${assignment.teacher.full_name}`}>Remove</button></form></li>)}</ul> : <p className="mb-3 text-xs text-[#929990]">No teachers assigned yet.</p>}
                      {available.length > 0 ? <form action={assignClassroomTeacher} className="flex flex-col gap-2 sm:flex-row"><input type="hidden" name="classroom_id" value={classroom.id} /><select name="teacher_id" className={inputClass} defaultValue="" required><option value="" disabled>Select a teacher or admin</option>{available.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name}{teacher.role === "super_admin" ? " (admin)" : ""}{teacher.email ? ` · ${teacher.email}` : ""}</option>)}</select><button className="shrink-0 rounded-lg bg-[#355d49] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#294b39]">Assign teacher</button></form> : teachers.length === 0 ? <p className="text-xs text-[#929990]">No active teaching accounts are available to assign.</p> : <p className="text-xs text-[#929990]">All active teaching accounts are assigned.</p>}
                    </div>
                    <div className="mt-5 border-t border-[#eef1ed] pt-4">
                      <details>
                        <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-[#59655d]"><span>Student roster</span><span className="rounded-full bg-[#f3f6f2] px-2.5 py-1 text-[10px] font-normal text-[#647169]">{classroom.students.length}</span></summary>
                        <div className="mt-3">
                          {classroom.students.length ? <ul className="mb-3 divide-y divide-[#eef1ed] rounded-lg border border-[#edf0ec]">{classroom.students.map((student) => <li key={student.participant_id} className="flex items-center gap-3 px-3 py-2.5"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#f3f0e8] text-[10px] font-bold text-[#9d7849]">{student.full_name.slice(0, 1).toUpperCase()}</span><span className="min-w-0 flex-1"><strong className="block truncate text-xs font-medium">{student.full_name}</strong><small className="text-[10px] text-[#929990]">{student.identity_verified ? "Verified" : "Roster only · not verified"}</small></span><form action={endStudentMembership} onSubmit={(event) => { if (!window.confirm(`End ${student.full_name}’s membership in ${classroom.name}?`)) event.preventDefault(); }}><input type="hidden" name="classroom_id" value={classroom.id} /><input type="hidden" name="participant_id" value={student.participant_id} /><button className="rounded px-2 py-1 text-[10px] text-[#879188] hover:bg-[#fff6f2] hover:text-[#8a5a47]">End</button></form></li>)}</ul> : <p className="mb-3 text-xs text-[#929990]">No students enrolled yet.</p>}
                          <StudentEnrollmentForm classroomId={classroom.id} />
                          <p className="mt-2 text-[10px] leading-relaxed text-[#929990]">Until the student claims this record by phone verification and one-time code, it remains an unverified roster record with no result access.</p>
                        </div>
                      </details>
                    </div>
                  </article>;
                })}
              </div>
            </section>

            <aside className="grid h-fit gap-5">
              <section className="rounded-xl border border-[#e5ebe4] bg-white p-5 sm:p-6">
                <div className="text-[10px] font-bold tracking-[.15em] text-[#718077]">TEACHING TEAM</div>
                <h2 className="mt-2 text-lg font-semibold">Add a teacher</h2>
                <p className="mt-1 text-xs leading-relaxed text-[#838b85]">Create a teacher sign-in account and set its initial password.</p>
                <TeacherCreateForm />
                {teachers.length > 0 && <div className="mt-5 border-t border-[#eef1ed] pt-4">
                  <h3 className="text-xs font-semibold text-[#59655d]">Eligible teaching accounts</h3>
                  <ul className="mt-2 divide-y divide-[#eef1ed]">{teachers.map((teacher) => <li key={teacher.id} className="py-2.5">
                    <strong className="block truncate text-xs font-medium">{teacher.full_name}</strong>
                    {teacher.email && <span className="block truncate text-[10px] text-[#929990]">{teacher.email}</span>}
                    {teacher.role === "teacher" && <TeacherPasswordForm teacher={teacher} />}
                  </li>)}</ul>
                </div>}
              </section>
              <section className="h-fit rounded-xl border border-[#e5ebe4] bg-white p-5 sm:p-6">
              <div className="text-[10px] font-bold tracking-[.15em] text-[#718077]">NEW CLASSROOM</div>
              <h2 className="mt-2 text-lg font-semibold">Create a cohort</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#838b85]">Names are configurable—for example, Level 1 or a study group.</p>
              <form action={createClassroom} className="mt-5 grid gap-4">
                <label className="grid gap-1.5 text-xs font-semibold text-[#59655d]">Classroom name<input className={inputClass} name="name" placeholder="e.g. Level 1" required maxLength={200} /></label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#59655d]">Academic session <span className="font-normal text-[#929990]">Optional</span><input className={inputClass} name="academic_session" placeholder="e.g. 2026–27" maxLength={100} /></label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#59655d]">Description <span className="font-normal text-[#929990]">Optional</span><textarea className={`${inputClass} resize-y`} name="description" rows={3} placeholder="A short note about this cohort" maxLength={4000} /></label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#59655d]">Display order<input className={inputClass} name="display_order" type="number" min="0" defaultValue="0" /></label>
                <button className="mt-1 rounded-lg bg-[#355d49] px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#294b39]">Create classroom <span className="ml-1 font-normal">＋</span></button>
              </form>
              <div className="mt-5 rounded-lg bg-[#f5f7f2] p-3 text-[11px] leading-relaxed text-[#737e75]">Students enrolled here are roster records only. Identity verification and student sign-in will be implemented separately.</div>
              </section>
            </aside>
          </div>
          <footer className="mt-9 border-t border-[#e7ece6] pt-4 text-[10px] text-[#929990]">Tarnam Pathshala <span className="mx-1">·</span> Admin workspace</footer>
        </div>
      </section>
    </main>
  );
}
