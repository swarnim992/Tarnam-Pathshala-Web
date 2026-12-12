import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PasswordForm } from "./password-form";

function SettingsLoading() {
  return <main className="form-page"><section className="form-panel" aria-busy="true"><h1>Account settings</h1><p className="form-intro">Loading account settings...</p></section></main>;
}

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

  return <main className="form-page">
    <header className="form-topbar">
      <Link href="/teacher" className="form-brand"><span className="brand-mark">&#2384;</span><span><strong>tarnam</strong><small>PATHSHALA</small></span></Link>
      <Link href="/teacher" className="form-back">Back to workspace</Link>
    </header>
    <section className="form-panel">
      <div className="eyebrow">ACCOUNT SETTINGS</div>
      <h1>Change your password</h1>
      <p className="form-intro">Signed in as {name}. Choose a password with at least 8 characters.</p>
      <PasswordForm />
    </section>
  </main>;
}

export default function TeacherSettingsPage() {
  return <Suspense fallback={<SettingsLoading />}><SettingsContent /></Suspense>;
}
