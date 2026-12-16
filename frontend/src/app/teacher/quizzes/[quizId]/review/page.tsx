import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { requireStaff, staffFetch, type StaffQuestion, type StaffQuiz } from "@/lib/staff";
import { getLang, } from "@/lib/i18n";
import { ts } from "@/lib/i18n/staff";
import { TeacherContentLoading } from "@/app/teacher/loading-content";
import { ReviewClient } from "./review-client";

// AI question generation runs in a Server Action used on this page and can take a few minutes.
export const maxDuration = 300;

async function ReviewContent({ params }: { params: Promise<{ quizId: string }> }) {
  await connection();
  const [{ quizId }, staff, lang] = await Promise.all([params, requireStaff(), getLang()]);
  const [quiz, questions] = await Promise.all([
    staffFetch<{ data: StaffQuiz }>(staff.token, `/quizzes/${quizId}`),
    staffFetch<{ data: StaffQuestion[] }>(staff.token, `/quizzes/${quizId}/questions`),
  ]);
  if (!quiz.ok && quiz.status === 404) notFound();
  if (!quiz.ok || !questions.ok) return <p className="err" role="alert">{ts(lang, "apiDown")}</p>;
  if (quiz.data.data.state !== "draft") redirect(`/teacher/quizzes/${quizId}`);
  return <ReviewClient lang={lang} quizId={quizId} initialQuestions={questions.data.data} />;
}

export default function ReviewPage(props: { params: Promise<{ quizId: string }> }) {
  return <Suspense fallback={<TeacherContentLoading label="questions" />}><ReviewContent {...props} /></Suspense>;
}
