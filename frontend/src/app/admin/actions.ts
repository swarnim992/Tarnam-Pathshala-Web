"use server";

import { revalidatePath } from "next/cache";
import { requireStaff, staffFetch } from "@/lib/staff";
import { getLang, type Lang } from "@/lib/i18n";
import { ts, type StaffKey } from "@/lib/i18n/staff";

export type Feedback = { error?: string; success?: string };

async function adminCall<T = unknown>(path: string, method: string, body?: unknown) {
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  if (staff.role !== "super_admin") return { lang, result: null };
  return { lang, result: await staffFetch<T>(staff.token, path, { method, body }) };
}

function outcome(lang: Lang, result: Awaited<ReturnType<typeof staffFetch>> | null, success: StaffKey, overrides: Record<number, StaffKey> = {}): Feedback {
  if (!result) return { error: ts(lang, "actionFailed") };
  if (result.ok) { revalidatePath("/admin"); return { success: ts(lang, success) }; }
  if (result.status === 0) return { error: ts(lang, "apiDown") };
  if (result.status === 409 && result.detail.includes("last active")) return { error: ts(lang, "lastAdmin") };
  const key = overrides[result.status];
  return { error: ts(lang, key ?? "actionFailed") };
}

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();

export async function addTeacher(_prev: Feedback, formData: FormData): Promise<Feedback> {
  const lang = await getLang();
  const full_name = text(formData, "full_name");
  const email = text(formData, "email");
  const password = String(formData.get("password") ?? "");
  if (!full_name || !email.includes("@") || password.length < 8) return { error: ts(lang, "teacherFormInvalid") };
  const { result } = await adminCall("/admin/teachers", "POST", { full_name, email, password });
  return outcome(lang, result, "teacherAdded", { 409: "emailTaken", 503: "noAccountSetup", 422: "teacherFormInvalid" });
}

export async function resetPassword(_prev: Feedback, formData: FormData): Promise<Feedback> {
  const lang = await getLang();
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: ts(lang, "pwShort") };
  const { result } = await adminCall(`/admin/users/${text(formData, "user_id")}/password`, "POST", { password });
  return outcome(lang, result, "passwordReset", { 503: "noAccountSetup" });
}

export async function setUserStatus(_prev: Feedback, formData: FormData): Promise<Feedback> {
  const { lang, result } = await adminCall(`/admin/users/${text(formData, "user_id")}`, "PATCH", { status: text(formData, "status") });
  return outcome(lang, result, "saved");
}

export async function addClass(_prev: Feedback, formData: FormData): Promise<Feedback> {
  const name = text(formData, "name");
  const { lang, result } = name ? await adminCall("/admin/classrooms", "POST", { name }) : { lang: await getLang(), result: null };
  return outcome(lang, result, "saved");
}

export async function renameClass(_prev: Feedback, formData: FormData): Promise<Feedback> {
  const name = text(formData, "name");
  const { lang, result } = name ? await adminCall(`/admin/classrooms/${text(formData, "classroom_id")}`, "PATCH", { name }) : { lang: await getLang(), result: null };
  return outcome(lang, result, "saved");
}

export async function archiveClass(_prev: Feedback, formData: FormData): Promise<Feedback> {
  const { lang, result } = await adminCall(`/admin/classrooms/${text(formData, "classroom_id")}`, "PATCH", { status: "archived" });
  return outcome(lang, result, "saved");
}

export async function assignTeacher(_prev: Feedback, formData: FormData): Promise<Feedback> {
  const teacher_id = text(formData, "teacher_id");
  const { lang, result } = teacher_id ? await adminCall(`/admin/classrooms/${text(formData, "classroom_id")}/teachers`, "POST", { teacher_id }) : { lang: await getLang(), result: null };
  return outcome(lang, result, "saved");
}

export async function revokeTeacher(_prev: Feedback, formData: FormData): Promise<Feedback> {
  const { lang, result } = await adminCall(`/admin/classrooms/${text(formData, "classroom_id")}/teachers/${text(formData, "teacher_id")}`, "DELETE");
  return outcome(lang, result, "saved");
}
