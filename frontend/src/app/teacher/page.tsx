import { redirect } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { Dashboard } from "@/app/dashboard-client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type DraftQuiz = { id: string; title: string; description: string | null; language: string; chapter: string | null; status: string; updated_at: string };

function TeacherLoading() {
  return <main className="login-page"><div className="login-card"><span className="brand-mark">&#2384;</span><p>Loading your workspace…</p></div></main>;
}

async function TeacherHomeContent() {
  await io();
  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    redirect("/login?setup=1");
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: { session } } = await supabase.auth.getSession();
  const teacherName = String(user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "Teacher");
  const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";
  let drafts: DraftQuiz[] = [];
  let apiMessage = "";
  let isAdmin = false;
  try {
    const headers = { Authorization: `Bearer ${session?.access_token}` };
    const [response, profileResponse] = await Promise.all([
      fetch(`${apiBase}/quizzes`, { headers, cache: "no-store" }),
      fetch(`${apiBase}/auth/me`, { headers, cache: "no-store" }),
    ]);
    if (profileResponse.ok) {
      const profile = await profileResponse.json() as { data?: { role?: string } };
      isAdmin = profile.data?.role === "super_admin";
    }
    if (response.ok) { const payload = await response.json() as { data: DraftQuiz[] }; drafts = payload.data; }
    else if (response.status === 401 || response.status === 403) {
      const payload = await response.json() as { detail?: string };
      apiMessage = payload.detail ?? "Your account could not be authenticated by the Pathshala API.";
    }
    else apiMessage = "Drafts could not be loaded from the API.";
  } catch {
    apiMessage = "The API is not connected. Start FastAPI and configure its database to load saved drafts.";
  }
  const adminShortcut = isAdmin ? <Link href="/admin/classrooms" className="nav-item"><span className="nav-icon">Admin</span>Admin workspace</Link> : null;
  return <Dashboard drafts={drafts} teacherName={teacherName} apiMessage={apiMessage} adminShortcut={adminShortcut} />;
}



export default function TeacherHome() {
  return <Suspense fallback={<TeacherLoading />}><TeacherHomeContent /></Suspense>;
}
