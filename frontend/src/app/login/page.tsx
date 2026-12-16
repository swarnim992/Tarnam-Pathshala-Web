import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signIn } from "@/app/actions";
import { LoginForm } from "./login-form";
import { LoadingScreen } from "@/app/loading-screen";
import { ParticipantShell } from "@/components/participant-shell";
import { getLang } from "@/lib/i18n";
import { ts } from "@/lib/i18n/staff";

async function LoginPageContent() {
  await io();
  const lang = await getLang();
  let isConfigured = true;
  let isSignedIn = false;
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    isSignedIn = Boolean(user);
  } catch {
    isConfigured = false;
  }

  return <ParticipantShell lang={lang}>
    <h1 className="text-[2rem] leading-tight">{lang === "hi" ? <>{ts(lang, "loginTitle")}<span className="bi-en">Teacher login</span></> : ts(lang, "loginTitle")}</h1>
    {!isConfigured ? <div className="card" role="alert"><h2 className="text-2xl">{ts(lang, "loginSetup")}</h2><p className="muted mt-1.5">{ts(lang, "loginSetupHint")}</p></div>
      : isSignedIn ? <div className="card flex flex-col gap-3"><p className="m-0 font-semibold">{ts(lang, "loginAlready")}</p><Link className="btn btn-maroon" href="/teacher">{ts(lang, "loginGo")}</Link></div>
      : <><p className="muted m-0">{ts(lang, "loginHint")}</p><LoginForm lang={lang} action={signIn} /></>}
    <Link href="/" className="btn btn-outline !min-h-14">{ts(lang, "backHome")}</Link>
  </ParticipantShell>;
}

export default function LoginPage() {
  return <Suspense fallback={<LoadingScreen title="लोड हो रहा है…" description="कृपया प्रतीक्षा करें।" />}><LoginPageContent /></Suspense>;
}
