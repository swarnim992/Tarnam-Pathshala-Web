import { Suspense } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AdminWorkspaceShell } from "./admin-workspace-shell";
import { LoadingScreen } from "@/app/loading-screen";

async function AdminWorkspace({ children }: { children: React.ReactNode }) {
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
  const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";
  const profileResponse = await fetch(`${apiBase}/auth/me`, {
    headers: { Authorization: `Bearer ${session?.access_token}` },
    cache: "no-store",
  }).catch(() => null);
  if (!profileResponse?.ok) redirect("/teacher?access=denied");
  const profile = await profileResponse.json() as { data?: { role?: string } };
  if (profile.data?.role !== "super_admin") redirect("/teacher?access=denied");
  const adminName = String(user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "Administrator");
  return <Suspense fallback={<LoadingScreen title="Opening your admin workspace" description="Preparing your admin tools." />}><AdminWorkspaceShell adminName={adminName}>{children}</AdminWorkspaceShell></Suspense>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingScreen title="Opening your admin workspace" description="Preparing your admin tools." />}><AdminWorkspace>{children}</AdminWorkspace></Suspense>;
}
