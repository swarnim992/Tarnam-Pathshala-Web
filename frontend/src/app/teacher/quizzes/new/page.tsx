import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function NewQuizPage() {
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
