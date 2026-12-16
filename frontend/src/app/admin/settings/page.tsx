import { Suspense } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PasswordForm } from "@/app/teacher/settings/password-form";
import { TeacherContentLoading } from "@/app/teacher/loading-content";

async function AdminSettingsContent() {
  await io();
  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    redirect("/login?setup=1");
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const name = String(user.user_metadata?.full_name ?? user.email ?? "Administrator");

  return <>
    <div className="text-[10px] font-bold tracking-[.17em] text-[#718077]">ADMIN WORKSPACE</div>
    <h1 className="mt-3 text-[clamp(31px,3vw,38px)] font-semibold tracking-tight">Account settings</h1>
    <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#838b85]">Manage your administrator sign-in credentials.</p>
    <section className="admin-card mt-8 rounded-2xl border border-[#E6D3AE] bg-white p-5 sm:p-7">
      <h2 className="text-lg font-semibold">Change your password</h2>
      <p className="mt-1 text-xs text-[#838b85]">Signed in as {name}. Choose a password with at least 8 characters.</p>
      <PasswordForm returnHref="/admin/classrooms" />
    </section>
  </>;
}

export default function AdminSettingsPage() {
  return <Suspense fallback={<TeacherContentLoading label="admin settings" />}><AdminSettingsContent /></Suspense>;
}
