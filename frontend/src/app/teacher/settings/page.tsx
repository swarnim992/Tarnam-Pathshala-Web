import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PasswordForm } from "./password-form";
import { TeacherContentLoading } from "@/app/teacher/loading-content";

async function SettingsContent() {
  await io();
  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    redirect("/login?setup=1");
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const name = String(user.user_metadata?.full_name ?? user.email ?? "Your account");

  return <>
    <section className="section-heading"><div><div className="section-kicker">ACCOUNT SETTINGS</div><h2>Change your password</h2></div></section>
    <p className="form-intro">Signed in as {name}. Choose a password with at least 8 characters.</p>
    <PasswordForm />
  </>;
}

export default function TeacherSettingsPage() {
  return <Suspense fallback={<TeacherContentLoading label="account settings" />}><SettingsContent /></Suspense>;
}
