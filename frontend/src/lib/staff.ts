import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const staffApiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";

export type StaffProfile = { token: string; id: string; name: string; role: string };

export type StaffQuiz = {
  id: string;
  title: string;
  language: string;
  status: "draft" | "published" | "completed";
  state: "draft" | "upcoming" | "active" | "past";
  version: number;
  classroom_id: string | null;
  classroom_name: string | null;
  starts_at: string | null;
  duration_minutes: number | null;
  closes_end_of_day: boolean;
  opens_at: string | null;
  ends_at: string | null;
  participant_count: number;
  owner_id: string | null;
  owner_name: string | null;
  released_from_quiz_id: string | null;
  released_from_title: string | null;
  release_number: number;
  updated_at: string;
};
export type StaffOption = { id: string; key: string; text: string; is_correct: boolean };
export type StaffQuestion = { id: string; position: number; source_id: string | null; question_text: string; explanation: string | null; options: StaffOption[] };

/** The signed-in teacher/admin (server-side). Redirects to /login when there is no session. */
export async function requireStaff(): Promise<StaffProfile> {
  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    redirect("/login?setup=1");
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) redirect("/login");
  const fallbackName = String(user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "");
  let name = fallbackName;
  let role = "teacher";
  let id = user.id;
  try {
    const response = await fetch(`${staffApiBase}/auth/me`, { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" });
    if (response.ok) {
      const profile = (await response.json() as { data: { id: string; full_name: string; role: string } }).data;
      name = profile.full_name || fallbackName;
      role = profile.role;
      id = profile.id;
    } else if (response.status === 401) {
      redirect("/login");
    }
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
  }
  return { token: session.access_token, id, name, role };
}

export type ApiResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; detail: string };

/** Authenticated JSON call to the FastAPI backend. Never throws; status 0 means the API is unreachable. */
export async function staffFetch<T = unknown>(token: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<ApiResult<T>> {
  try {
    const response = await fetch(`${staffApiBase}${path}`, {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${token}`, ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
    if (response.status === 204) return { ok: true, status: 204, data: undefined as T };
    const json = await response.json().catch(() => ({})) as { detail?: unknown } & T;
    if (!response.ok) return { ok: false, status: response.status, detail: typeof json.detail === "string" ? json.detail : "" };
    return { ok: true, status: response.status, data: json };
  } catch {
    return { ok: false, status: 0, detail: "" };
  }
}

const DAY_MS = 86_400_000;

/** An open quiz with no closing time that opened over a day ago: the teacher has probably forgotten it. */
export function isForgotten(quiz: StaffQuiz, now: Date): boolean {
  return quiz.state === "active" && quiz.ends_at === null && quiz.opens_at !== null && now.getTime() - new Date(quiz.opens_at).getTime() > DAY_MS;
}
