import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTaggableClassrooms } from "@/lib/classrooms";
import { TeacherContentLoading } from "@/app/teacher/loading-content";

export default function NewQuizPage() {
  return <Suspense fallback={<TeacherContentLoading label="the quiz creator" />}><NewQuizContent /></Suspense>;
}

async function NewQuizContent() {
  await connection();
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/login");
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    redirect("/login?setup=1");
  }
  const { QuizDraftForm } = await import("./quiz-draft-form");
  const classrooms = await getTaggableClassrooms();
  return <QuizDraftForm classrooms={classrooms} />;
}
