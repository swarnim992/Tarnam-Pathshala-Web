import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signIn } from "@/app/actions";
import { LoginForm } from "./login-form";
import { LoadingScreen } from "@/app/loading-screen";

async function LoginPageContent() {
  await io();
  let isConfigured = true;
  let isSignedIn = false;
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    isSignedIn = Boolean(user);
  } catch {
    isConfigured = false;
  }

  if (!isConfigured) {
    return <main className="login-page"><div className="login-card"><span className="brand-mark">T</span><div className="eyebrow">SETUP REQUIRED</div><h1>Connect your workspace</h1><p>Add your Supabase project URL and publishable key to <code>frontend/.env.local</code>, then restart the web server.</p><Link className="secondary-button" href="/">Back</Link></div></main>;
  }
  if (isSignedIn) {
    return <main className="login-page"><div className="login-card"><span className="brand-mark">T</span><h1>Welcome back</h1><p>You’re already signed in to Tarnam Pathshala.</p><Link className="primary-button login-link" href="/teacher">Go to your workspace →</Link></div></main>;
  }
  return <LoginForm action={signIn} />;
}

function LoginLoading() {
  return <LoadingScreen title="Checking your sign-in" description="Getting your secure workspace ready." />;
}

export default function LoginPage() {
  return <Suspense fallback={<LoginLoading />}><LoginPageContent /></Suspense>;
}
