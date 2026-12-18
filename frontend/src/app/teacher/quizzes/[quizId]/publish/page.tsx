import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { requireStaff, staffFetch, type StaffQuiz } from "@/lib/staff";
import { getTaggableClassrooms } from "@/lib/classrooms";
import { getLang } from "@/lib/i18n";
import { ts } from "@/lib/i18n/staff";
import { TeacherContentLoading } from "@/app/teacher/loading-content";
import { PublishClient } from "./publish-client";

async function PublishContent({ params }: { params: Promise<{ quizId: string }> }) {
  await connection();
  const [{ quizId }, staff, lang, classrooms] = await Promise.all([params, requireStaff(), getLang(), getTaggableClassrooms()]);
  const quiz = await staffFetch<{ data: StaffQuiz }>(staff.token, `/quizzes/${quizId}`);
  if (!quiz.ok && quiz.status === 404) notFound();
  if (!quiz.ok) return <p className="err" role="alert">{ts(lang, "apiDown")}</p>;
  if (quiz.data.data.state !== "draft") redirect(`/teacher/quizzes/${quizId}`);
  const q = quiz.data.data;
  const savedTiming = { starts_at: q.starts_at, duration_minutes: q.duration_minutes, closes_end_of_day: q.closes_end_of_day };
  return <PublishClient lang={lang} quizId={quizId} initialTitle={q.title} initialClassId={q.classroom_id} savedTiming={savedTiming} classrooms={classrooms} />;
}

export default function PublishPage(props: { params: Promise<{ quizId: string }> }) {
  return <Suspense fallback={<TeacherContentLoading label="publish" />}><PublishContent {...props} /></Suspense>;
}
