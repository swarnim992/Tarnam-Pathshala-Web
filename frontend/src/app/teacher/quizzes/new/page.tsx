import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default function NewQuizPage() {
  return <Suspense fallback={<main className="form-page"><section className="form-panel" aria-busy="true"><h1>Loading quiz creator...</h1></section></main>}><NewQuizContent /></Suspense>;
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
  return <QuizDraftForm />;
}
