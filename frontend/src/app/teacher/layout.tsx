import { redirect } from "next/navigation";
import { Suspense } from "react";
import { io } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { TeacherWorkspaceShell } from "@/app/teacher-workspace-shell";
import { LoadingScreen } from "@/app/loading-screen";

async function TeacherWorkspace({ children }: { children: React.ReactNode }) {
  await io();
  let supabase;
  try { supabase = await createSupabaseServerClient(); } catch { redirect("/login?setup=1"); }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: { session } } = await supabase.auth.getSession();
  const teacherName = String(user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "Teacher");
  const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";
  let quizCount = 0;
  let isAdmin = false;
  try {
    const headers = { Authorization: `Bearer ${session?.access_token}` };
    const [quizzesResponse, profileResponse] = await Promise.all([
      fetch(`${apiBase}/quizzes`, { headers, cache: "no-store" }),
      fetch(`${apiBase}/auth/me`, { headers, cache: "no-store" }),
    ]);
    if (quizzesResponse.ok) quizCount = ((await quizzesResponse.json()) as { data: unknown[] }).data.length;
    if (profileResponse.ok) isAdmin = ((await profileResponse.json()) as { data?: { role?: string } }).data?.role === "super_admin";
  } catch { /* Page content provides its own API status when relevant. */ }
  return <TeacherWorkspaceShell teacherName={teacherName} quizCount={quizCount} isAdmin={isAdmin}>{children}</TeacherWorkspaceShell>;
}

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingScreen title="Opening your workspace" description="Getting your teaching tools ready." />}><TeacherWorkspace>{children}</TeacherWorkspace></Suspense>;
}
