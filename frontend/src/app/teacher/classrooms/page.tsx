import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Classroom = {
  id: string;
  name: string;
  description: string | null;
  academic_session: string | null;
  status: string;
};

export default function TeacherClassroomsPage() {
  return (
    <Suspense fallback={<TeacherClassroomsLoading />}>
      <TeacherClassroomsContent />
    </Suspense>
  );
}

function TeacherClassroomsLoading() {
  return (
    <main className="form-page">
      <header className="form-topbar">
        <Link href="/teacher" className="form-brand"><span className="brand-mark">à¥</span><span><strong>tarnam</strong><small>PATHSHALA</small></span></Link>
        <Link href="/teacher" className="form-back">â† Back to workspace</Link>
      </header>
      <section className="form-panel" aria-busy="true">
        <div className="eyebrow">YOUR TEACHING SPACE</div>
        <h1>Your classrooms</h1>
        <p className="form-intro">Loading your assigned classrooms…</p>
      </section>
    </main>
  );
}

async function TeacherClassroomsContent() {
  // Supabase auth can read the current time while validating token expiry.
  // Opt into request-time rendering before that read so Next.js does not try
  // to prerender an unstable Date.now() value.
  await connection();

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
  let classrooms: Classroom[] = [];
  let error = "";

  try {
    const response = await fetch(`${apiBase}/teacher/classrooms`, {
      headers: { Authorization: `Bearer ${session?.access_token}` },
      cache: "no-store",
    });
    if (response.ok) {
      const payload = await response.json() as { data: Classroom[] };
      classrooms = payload.data;
    } else if (response.status === 401) {
      const payload = await response.json() as { detail?: string };
      error = payload.detail ?? "The API rejected your sign-in token. Verify backend Supabase configuration and account provisioning.";
    } else if (response.status === 403) {
      error = "This account does not have teacher access. Contact your administrator.";
    } else {
      error = "Classrooms could not be loaded. Please refresh or try again later.";
    }
  } catch {
    error = "The API is not connected. Start FastAPI and try again.";
  }

  const teacherName = String(user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "Teacher");
  return (
    <main className="form-page">
      <header className="form-topbar">
        <Link href="/teacher" className="form-brand"><span className="brand-mark">ॐ</span><span><strong>tarnam</strong><small>PATHSHALA</small></span></Link>
        <Link href="/teacher" className="form-back">← Back to workspace</Link>
      </header>
      <section className="form-panel">
        <div className="eyebrow">YOUR TEACHING SPACE</div>
        <h1>Your classrooms</h1>
        <p className="form-intro">Classrooms assigned to {teacherName}.</p>
        {error ? <p className="form-error">{error}</p> : classrooms.length === 0 ? (
          <div className="empty-quizzes"><span>⌂</span><strong>No classrooms assigned yet</strong><p>Ask your administrator to create a classroom and assign you to it.</p></div>
        ) : (
          <div className="grid gap-3">{classrooms.map((classroom) => (
            <article key={classroom.id} className="rounded-xl border border-[#e5ebe4] bg-white p-4">
              <h2 className="font-semibold">{classroom.name}</h2>
              <p className="mt-1 text-xs text-[#838b85]">{classroom.academic_session || "No academic session"}{classroom.description ? ` · ${classroom.description}` : ""}</p>
            </article>
          ))}</div>
        )}
      </section>
    </main>
  );
}
