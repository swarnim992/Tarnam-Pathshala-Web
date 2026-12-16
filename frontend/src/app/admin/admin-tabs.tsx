"use client";

import { useState } from "react";
import Link from "next/link";
import { ActionForm } from "@/app/admin/action-form";
import { addClass, addTeacher, archiveClass, assignTeacher, renameClass, resetPassword, revokeTeacher, setUserStatus } from "@/app/admin/actions";
import { QuizActionButton } from "@/app/teacher/quiz-controls";
import { stateKey, ts } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";
import type { StaffQuiz } from "@/lib/staff";

export type AdminUser = { id: string; full_name: string; email: string | null; role: string; status: string };
export type AdminClass = { id: string; name: string; teachers: { id: string; name: string }[] };

const SUGGESTED = ["बाल वर्ग", "युवा वर्ग", "प्रौढ़ वर्ग", "साप्ताहिक"];

function TeachersTab({ lang, users }: { lang: Lang; users: AdminUser[] }) {
  const [resetFor, setResetFor] = useState<string | null>(null);
  return <>
    <ActionForm action={addTeacher} lang={lang} label={ts(lang, "add")} className="card">
      <h2 className="sh">{ts(lang, "addTeacher")}</h2>
      <label className="field-label">{ts(lang, "name")}<input className="field field-sm" name="full_name" required maxLength={200} autoComplete="off" /></label>
      <label className="field-label">{ts(lang, "email")}<input className="field field-sm" name="email" type="email" required autoComplete="off" /></label>
      <label className="field-label">{ts(lang, "initialPassword")}<input className="field field-sm" name="password" type="text" minLength={8} maxLength={128} required autoComplete="off" /></label>
    </ActionForm>
    {users.length === 0 && <p className="card">{ts(lang, "noTeachers")}</p>}
    {users.map((user) => <article key={user.id} className="row-col">
      <div><span className="block text-lg font-bold">{user.full_name}</span>
        <span className="muted block break-all">{user.email}</span>
        <span className="mt-1 flex flex-wrap gap-1.5">{user.role === "super_admin" && <span className="tag">{ts(lang, "superAdmin")}</span>}{user.status !== "active" && <span className="tag !bg-jred">{ts(lang, "inactive")}</span>}</span></div>
      <div className="actions">
        <button type="button" className="btn btn-sm btn-outline" aria-expanded={resetFor === user.id} onClick={() => setResetFor(resetFor === user.id ? null : user.id)}>{ts(lang, "resetPassword")}</button>
        <ActionForm action={setUserStatus} lang={lang} label={ts(lang, user.status === "active" ? "deactivate" : "reactivate")} buttonClass={user.status === "active" ? "btn-danger" : ""} confirm={user.status === "active"}>
          <input type="hidden" name="user_id" value={user.id} /><input type="hidden" name="status" value={user.status === "active" ? "inactive" : "active"} />
        </ActionForm>
      </div>
      {resetFor === user.id && user.role === "teacher" && <ActionForm action={resetPassword} lang={lang} label={ts(lang, "resetPassword")}>
        <input type="hidden" name="user_id" value={user.id} />
        <label className="field-label">{ts(lang, "newPasswordShort")}<input className="field field-sm" name="password" type="text" minLength={8} maxLength={128} required autoComplete="off" /></label>
      </ActionForm>}
      {resetFor === user.id && user.role !== "teacher" && <p className="muted">{ts(lang, "navSettings")}</p>}
    </article>)}
  </>;
}

function ClassesTab({ lang, classes, users }: { lang: Lang; classes: AdminClass[]; users: AdminUser[] }) {
  const active = users.filter((user) => user.status === "active");
  const missing = SUGGESTED.filter((name) => !classes.some((item) => item.name === name));
  return <>
    <ActionForm action={addClass} lang={lang} label={ts(lang, "add")} className="card">
      <label className="field-label">{ts(lang, "className")}<input className="field field-sm" name="name" required maxLength={200} /></label>
    </ActionForm>
    {classes.length === 0 && <div className="card flex flex-col gap-2"><p className="font-semibold">{ts(lang, "noClasses")}</p><h2 className="sh">{ts(lang, "quickAdd")}</h2>
      <div className="flex flex-wrap gap-2">{missing.map((name) => <ActionForm key={name} action={addClass} lang={lang} label={name} buttonClass="btn-outline"><input type="hidden" name="name" value={name} /></ActionForm>)}</div></div>}
    {classes.map((item) => <article key={item.id} className="row-col">
      <ActionForm action={renameClass} lang={lang} label={ts(lang, "rename")} buttonClass="btn-outline">
        <input type="hidden" name="classroom_id" value={item.id} />
        <input className="field field-sm" name="name" defaultValue={item.name} required maxLength={200} aria-label={ts(lang, "className")} />
      </ActionForm>
      <h3 className="font-bold">{ts(lang, "assignedTeachers")}</h3>
      {item.teachers.length === 0 && <p className="muted">{ts(lang, "noneAssigned")}</p>}
      {item.teachers.map((teacher) => <div key={teacher.id} className="flex flex-wrap items-center gap-2"><span className="flex-1 font-semibold">{teacher.name}</span>
        <ActionForm action={revokeTeacher} lang={lang} label={ts(lang, "revoke")} buttonClass="btn-danger" confirm><input type="hidden" name="classroom_id" value={item.id} /><input type="hidden" name="teacher_id" value={teacher.id} /></ActionForm></div>)}
      <ActionForm action={assignTeacher} lang={lang} label={ts(lang, "assign")}>
        <input type="hidden" name="classroom_id" value={item.id} />
        <select className="field field-sm" name="teacher_id" required defaultValue="" aria-label={ts(lang, "chooseTeacher")}><option value="" disabled>{ts(lang, "chooseTeacher")}</option>{active.filter((user) => !item.teachers.some((teacher) => teacher.id === user.id)).map((user) => <option key={user.id} value={user.id}>{user.full_name}</option>)}</select>
      </ActionForm>
      <ActionForm action={archiveClass} lang={lang} label={ts(lang, "archive")} buttonClass="btn-danger" confirm><input type="hidden" name="classroom_id" value={item.id} /></ActionForm>
    </article>)}
  </>;
}

function QuizzesTab({ lang, quizzes }: { lang: Lang; quizzes: StaffQuiz[] }) {
  if (quizzes.length === 0) return <p className="card">{ts(lang, "noQuizzes")}</p>;
  return <>{quizzes.map((quiz) => <article key={quiz.id} className="row-col">
    <Link href={quiz.state === "draft" ? `/teacher/quizzes/${quiz.id}/review` : `/teacher/quizzes/${quiz.id}`} className="block text-lg font-bold leading-snug">{quiz.title}</Link>
    <span className="muted block">{quiz.classroom_name ?? ts(lang, "public")} · {ts(lang, "owner")}: {quiz.owner_name ?? "-"} · <span className="tag">{ts(lang, stateKey(quiz.state))}</span> · {quiz.participant_count} {ts(lang, "participated")}</span>
    <div className="actions">
      {quiz.state === "active" && <QuizActionButton lang={lang} quizId={quiz.id} kind="end" label={ts(lang, "end")} confirmKey="confirmEnd" variant="danger" returnTo="/admin" />}
      <QuizActionButton lang={lang} quizId={quiz.id} kind="delete" label={ts(lang, "del")} confirmKey="confirmDelete" variant="danger" returnTo="/admin" />
    </div>
  </article>)}</>;
}

export function AdminTabs({ lang, users, classes, quizzes }: { lang: Lang; selfId: string; users: AdminUser[]; classes: AdminClass[]; quizzes: StaffQuiz[] }) {
  const [tab, setTab] = useState<"teachers" | "classes" | "quizzes">("teachers");
  const tabs = [{ id: "teachers", label: ts(lang, "tabTeachers") }, { id: "classes", label: ts(lang, "tabClasses") }, { id: "quizzes", label: ts(lang, "tabQuizzes") }] as const;
  return <>
    <div className="tabs" role="tablist">{tabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className="chip" aria-current={tab === item.id ? "true" : undefined} onClick={() => setTab(item.id)}>{item.label}</button>)}</div>
    <div className="flex flex-col gap-3" role="tabpanel">
      {tab === "teachers" && <TeachersTab lang={lang} users={users} />}
      {tab === "classes" && <ClassesTab lang={lang} classes={classes} users={users} />}
      {tab === "quizzes" && <QuizzesTab lang={lang} quizzes={quizzes} />}
    </div>
  </>;
}
