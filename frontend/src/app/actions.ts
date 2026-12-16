"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LANG_COOKIE, getLang, normalizeLang } from "@/lib/i18n";
import { ts } from "@/lib/i18n/staff";
import { normalizeIndianMobile } from "@/lib/format";

export type ActionState = { error?: string };
export type TextExtractionState = { error?: string; text?: string };
export type FeedbackState = { error?: string; success?: string };

async function revokeAndClearStudentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get("student_session")?.value;
  if (token) {
    try {
      await fetch(`${getApiBase()}/students/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
    } catch {
      // Clearing the local cookie still prevents this browser from reusing the session.
    }
  }
  cookieStore.delete("student_session");
}

async function getAccessToken() {
  const supabase = await createSupabaseServerClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) redirect("/login");
  return session.access_token;
}

export async function changeOwnPassword(_previous: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("confirm_password") ?? "");
  const lang = await getLang();
  if (password.length < 8) return { error: ts(lang, "pwShort") };
  if (password !== confirmation) return { error: ts(lang, "pwMismatch") };
  const supabase = await createSupabaseServerClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) redirect("/login");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { success: ts(lang, "pwDone") };
}

function getApiBase() {
  return process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";
}

export async function extractSourceText(_previous: TextExtractionState, formData: FormData): Promise<TextExtractionState> {
  const lang = await getLang();
  const imageDataUrl = String(formData.get("image_data_url") ?? "");
  if (!imageDataUrl.startsWith("data:image/")) return { error: ts(lang, "choosePhoto") };
  const token = await getAccessToken();
  try {
    const response = await fetch(`${getApiBase()}/quizzes/extract-text`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ image_data_url: imageDataUrl }),
      cache: "no-store",
    });
    if (!response.ok) return { error: response.status === 503 ? ts(lang, "ocrNotConfigured") : ts(lang, "ocrFailed") };
    const result = await response.json() as { text?: string };
    return result.text?.trim() ? { text: result.text.trim() } : { error: ts(lang, "ocrEmpty") };
  } catch {
    return { error: ts(lang, "apiDown") };
  }
}

export async function signIn(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  let destination = "/teacher";
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) return { error: "Sign-in failed. Check your details or contact your administrator." };
    await revokeAndClearStudentSession();
    try {
      const profileResponse = await fetch(`${getApiBase()}/auth/me`, {
        headers: { Authorization: `Bearer ${data.session.access_token}` },
        cache: "no-store",
      });
      if (profileResponse.ok) {
        const profile = await profileResponse.json() as { data?: { role?: string } };
        if (profile.data?.role === "super_admin") destination = "/admin";
      }
    } catch {
      // Supabase sign-in can still succeed while the API is being started.
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unable to sign in right now." };
  }
  redirect(destination);
}

export async function signOut() {
  await revokeAndClearStudentSession();
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function setLanguage(formData: FormData): Promise<void> {
  const lang = normalizeLang(String(formData.get("lang") ?? ""));
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}

export async function createGuestSession(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quiz_id") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();
  if (!quizId) redirect("/");
  if (!fullName) redirect(`/quizzes/${quizId}?error=name`);
  const mobileNumber = normalizeIndianMobile(String(formData.get("mobile_number") ?? ""));
  if (!mobileNumber) redirect(`/quizzes/${quizId}?error=mobile`);
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/students/guest-session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ full_name: fullName, mobile_number: mobileNumber }),
      cache: "no-store",
    });
  } catch {
    redirect(`/quizzes/${quizId}?error=api`);
  }
  if (!response.ok) redirect(`/quizzes/${quizId}?error=api`);
  const result = await response.json() as { session_token: string; data: { expires_at: string } };
  await revokeAndClearStudentSession();
  const cookieStore = await cookies();
  cookieStore.set("student_session", result.session_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(result.data.expires_at),
  });
  redirect(`/quizzes/${quizId}/take`);
}

/** "Someone else?": log the participant session out; `to` is the page to return to. */
export async function switchParticipant(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quiz_id") ?? "");
  await revokeAndClearStudentSession();
  redirect(quizId ? `/quizzes/${quizId}` : "/");
}

export type SubmitAnswersResult = { ok: true; attemptId: string } | { ok: false; reason: "closed" | "done" | "session" | "failed" };

/** Submits all answers of a quiz attempt in one request. Called from the quiz runner. */
export async function submitAnswers(quizId: string, answers: { question_id: string; option_id: string | null }[]): Promise<SubmitAnswersResult> {
  const token = (await cookies()).get("student_session")?.value;
  if (!token) return { ok: false, reason: "session" };
  try {
    const response = await fetch(`${getApiBase()}/public/quizzes/${encodeURIComponent(quizId)}/attempts`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ answers }),
      cache: "no-store",
    });
    if (response.status === 401) return { ok: false, reason: "session" };
    if (response.status === 409) {
      const detail = String(((await response.json().catch(() => ({}))) as { detail?: string }).detail ?? "");
      return { ok: false, reason: detail.includes("already attempted") ? "done" : "closed" };
    }
    if (!response.ok) return { ok: false, reason: "failed" };
    const result = await response.json() as { id: string };
    revalidatePath(`/quizzes/${quizId}`);
    return { ok: true, attemptId: result.id };
  } catch {
    return { ok: false, reason: "failed" };
  }
}
