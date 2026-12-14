"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ActionState = { error?: string };
export type TextExtractionState = { error?: string; text?: string };
export type FeedbackState = { error?: string; success?: string };
export type StudentOtpState = { error?: string; phone?: string; claimCode?: string };
export type StudentEnrollmentState = { error?: string; fullName?: string; claimCode?: string };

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

async function getAdminAccessToken() {
  const token = await getAccessToken();
  const response = await fetch(`${getApiBase()}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) redirect("/teacher?access=denied");
  const profile = await response.json() as { data?: { role?: string } };
  if (profile.data?.role !== "super_admin") redirect("/teacher?access=denied");
  return token;
}

export async function createTeacher(_previous: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const token = await getAdminAccessToken();
  const full_name = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!full_name || !email || password.length < 8) return { error: "Enter a name, valid email, and password of at least 8 characters." };
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/admin/teachers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ full_name, email, password }),
      cache: "no-store",
    });
  } catch {
    return { error: "The API is unavailable. The teacher account was not created." };
  }
  if (response.status === 409) return { error: "That email may already have an account. Check it and try again." };
  if (!response.ok) return { error: response.status === 503 ? "Teacher account management is not configured on the backend." : "Could not create the teacher account. Please try again." };
  revalidatePath("/admin/classrooms");
  return { success: "Teacher account created. Share the sign-in email and password privately." };
}

export async function resetTeacherPassword(_previous: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const token = await getAdminAccessToken();
  const teacherId = String(formData.get("teacher_id") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!teacherId || password.length < 8) return { error: "Use a password of at least 8 characters." };
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/admin/users/${teacherId}/password`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
      cache: "no-store",
    });
  } catch {
    return { error: "The API is unavailable. The password was not changed." };
  }
  if (!response.ok) return { error: "Could not reset this teacher's password. Please try again." };
  revalidatePath("/admin/classrooms");
  return { success: "Password reset. Share the new password privately." };
}

export async function changeOwnPassword(_previous: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("confirm_password") ?? "");
  if (password.length < 8) return { error: "Choose a password of at least 8 characters." };
  if (password !== confirmation) return { error: "The passwords do not match." };
  const supabase = await createSupabaseServerClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) redirect("/login");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { success: "Your password has been updated." };
}

export async function createClassroom(formData: FormData): Promise<void> {
  const token = await getAdminAccessToken();
  const response = await fetch(`${getApiBase()}/admin/classrooms`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: String(formData.get("name") ?? "").trim(),
      description: String(formData.get("description") ?? "").trim() || null,
      academic_session: String(formData.get("academic_session") ?? "").trim() || null,
      display_order: Number(formData.get("display_order") ?? 0),
    }),
    cache: "no-store",
  });
  if (!response.ok) redirect("/admin/classrooms?error=create");
  revalidatePath("/admin/classrooms");
  redirect("/admin/classrooms?saved=1");
}

export async function assignClassroomTeacher(formData: FormData): Promise<void> {
  const token = await getAdminAccessToken();
  const classroomId = String(formData.get("classroom_id") ?? "");
  const teacherId = String(formData.get("teacher_id") ?? "");
  const response = await fetch(`${getApiBase()}/admin/classrooms/${classroomId}/teachers`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ teacher_id: teacherId }),
    cache: "no-store",
  });
  if (!response.ok) redirect("/admin/classrooms?error=assign");
  revalidatePath("/admin/classrooms");
  redirect("/admin/classrooms?saved=1");
}

export async function revokeClassroomTeacher(formData: FormData): Promise<void> {
  const token = await getAdminAccessToken();
  const classroomId = String(formData.get("classroom_id") ?? "");
  const teacherId = String(formData.get("teacher_id") ?? "");
  const response = await fetch(`${getApiBase()}/admin/classrooms/${classroomId}/teachers/${teacherId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) redirect("/admin/classrooms?error=revoke");
  revalidatePath("/admin/classrooms");
  redirect("/admin/classrooms?saved=1");
}

export async function archiveClassroom(formData: FormData): Promise<void> {
  const token = await getAdminAccessToken();
  const classroomId = String(formData.get("classroom_id") ?? "");
  const response = await fetch(`${getApiBase()}/admin/classrooms/${classroomId}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ status: "archived" }),
    cache: "no-store",
  });
  if (!response.ok) redirect("/admin/classrooms?error=archive");
  revalidatePath("/admin/classrooms");
  redirect("/admin/classrooms?saved=1");
}

export async function updateClassroom(formData: FormData): Promise<void> {
  const token = await getAdminAccessToken();
  const classroomId = String(formData.get("classroom_id") ?? "");
  const response = await fetch(`${getApiBase()}/admin/classrooms/${classroomId}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: String(formData.get("name") ?? "").trim(),
      description: String(formData.get("description") ?? "").trim() || null,
      academic_session: String(formData.get("academic_session") ?? "").trim() || null,
      display_order: Number(formData.get("display_order") ?? 0),
    }),
    cache: "no-store",
  });
  if (!response.ok) redirect("/admin/classrooms?error=update");
  revalidatePath("/admin/classrooms");
  redirect("/admin/classrooms?saved=1");
}

export async function enrollStudent(_previous: StudentEnrollmentState, formData: FormData): Promise<StudentEnrollmentState> {
  const token = await getAdminAccessToken();
  const classroomId = String(formData.get("classroom_id") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/admin/classrooms/${classroomId}/students`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ full_name: fullName }),
      cache: "no-store",
    });
  } catch {
    return { error: "The API is unavailable. The student was not enrolled.", fullName };
  }
  if (!response.ok) return { error: "Could not enroll this student. Check the name and try again.", fullName };
  const result = await response.json() as { claim_code: string };
  revalidatePath("/admin/classrooms");
  return { fullName, claimCode: result.claim_code };
}

export async function endStudentMembership(formData: FormData): Promise<void> {
  const token = await getAdminAccessToken();
  const classroomId = String(formData.get("classroom_id") ?? "");
  const participantId = String(formData.get("participant_id") ?? "");
  const response = await fetch(`${getApiBase()}/admin/classrooms/${classroomId}/students/${participantId}/end-membership`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) redirect("/admin/classrooms?error=end-membership");
  revalidatePath("/admin/classrooms");
  redirect("/admin/classrooms?saved=1");
}

function getApiBase() {
  return process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";
}

export async function extractSourceText(_previous: TextExtractionState, formData: FormData): Promise<TextExtractionState> {
  const imageDataUrl = String(formData.get("image_data_url") ?? "");
  if (!imageDataUrl.startsWith("data:image/")) return { error: "Choose a photo to scan." };
  const token = await getAccessToken();
  try {
    const response = await fetch(`${getApiBase()}/quizzes/extract-text`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ image_data_url: imageDataUrl }),
      cache: "no-store",
    });
    if (!response.ok) return { error: response.status === 503 ? "Text extraction is not configured. Ask the administrator to set OCR model credentials." : "Could not read this photo. Try a clearer crop." };
    const result = await response.json() as { text?: string };
    return result.text?.trim() ? { text: result.text.trim() } : { error: "No readable text found. Try a closer, clearer crop." };
  } catch {
    return { error: "The API is unavailable. Your photo was not processed." };
  }
}

export async function sendStudentOtp(_previous: StudentOtpState, formData: FormData): Promise<StudentOtpState> {
  const phone = String(formData.get("phone") ?? "").trim();
  const claimCode = String(formData.get("claim_code") ?? "").trim().toUpperCase();
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) return { error: "Enter a valid phone number in international format, including country code." };
  if (claimCode && !/^[0-9A-F]{16}$/.test(claimCode)) return { error: "The roster code should contain 16 letters or numbers." };
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithOtp({ phone });
    if (error) return { error: "We could not send a code. Check the number or try again shortly." };
  } catch {
    return { error: "Phone sign-in is not available right now. Please try again later." };
  }
  return { phone, claimCode };
}

export async function verifyStudentOtp(_previous: StudentOtpState, formData: FormData): Promise<StudentOtpState> {
  const phone = String(formData.get("phone") ?? "").trim();
  const claimCode = String(formData.get("claim_code") ?? "").trim().toUpperCase();
  const otp = String(formData.get("otp") ?? "").trim();
  if (!/^\+[1-9]\d{7,14}$/.test(phone) || !/^\d{6,8}$/.test(otp)) return { error: "Enter the verification code sent to your phone.", phone, claimCode };
  let supabase;
  try {
    supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.verifyOtp({ phone, token: otp, type: "sms" });
    if (error || !data.session) return { error: "That verification code is invalid or expired. Request a new one and try again.", phone, claimCode };
    const endpoint = claimCode ? "/students/claim" : "/students/session";
    const response = await fetch(`${getApiBase()}${endpoint}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
      ...(claimCode ? { body: JSON.stringify({ claim_code: claimCode }) } : {}),
      cache: "no-store",
    });
    if (!response.ok) {
      await supabase.auth.signOut();
      if (response.status === 400) return { error: "That roster code is invalid, expired, or already used.", phone, claimCode };
      if (response.status === 404) return { error: "No verified student profile is linked to this phone. Use your one-time roster code first.", phone };
      if (response.status === 409) return { error: "This phone is already linked to a different student profile. Contact an administrator.", phone, claimCode };
      return { error: "We could not finish student sign-in. Please try again or contact an administrator.", phone, claimCode };
    }
    const result = await response.json() as { session_token: string };
    await revokeAndClearStudentSession();
    const cookieStore = await cookies();
    cookieStore.set("student_session", result.session_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    await supabase.auth.signOut();
  } catch {
    return { error: "Student sign-in is unavailable right now. Please try again." , phone, claimCode };
  }
  redirect("/student");
}

export async function logoutStudent(): Promise<void> {
  await revokeAndClearStudentSession();
  redirect("/student/login");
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
        if (profile.data?.role === "super_admin") destination = "/admin/classrooms";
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

export async function createQuizDraft(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const token = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/quizzes`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: String(formData.get("title") ?? "").trim(),
        description: String(formData.get("description") ?? "").trim() || null,
        language: String(formData.get("language") ?? "hi"),
        chapter: String(formData.get("chapter") ?? "").trim() || null,
        starts_at: (() => { const value = String(formData.get("starts_at") ?? ""); return value ? new Date(`${value}:00+05:30`).toISOString() : null; })(),
      }),
      cache: "no-store",
    });
  } catch {
    return { error: "The API is unavailable. Start the FastAPI server and try again." };
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) return { error: "Your teacher profile is not active yet. Ask an administrator to provision your account." };
    if (response.status === 422) return { error: "Add a title and choose English or Hindi." };
    return { error: "We could not save this draft. Please try again." };
  }
  const result = await response.json() as { data: { id: string } };
  redirect(`/teacher/quizzes/${result.data.id}`);
}

export async function saveQuestionDraft(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const quizId = String(formData.get("quiz_id") ?? "");
  const questionId = String(formData.get("question_id") ?? "");
  const quizVersion = Number(formData.get("quiz_version"));
  if (!quizId) return { error: "Quiz ID is missing. Return to your library and open the draft again." };
  if (!Number.isInteger(quizVersion) || quizVersion < 1) return { error: "Reload this quiz before saving changes." };
  const token = await getAccessToken();
  const options = ["A", "B", "C", "D"].map((key) => ({
    key,
    text: String(formData.get(`option_${key}`) ?? "").trim(),
    is_correct: String(formData.get("correct_option") ?? "A") === key,
  }));

  let response: Response;
  try {
    response = await fetch(`${getApiBase()}${questionId ? `/questions/${questionId}` : `/quizzes/${quizId}/questions`}`, {
      method: questionId ? "PATCH" : "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        quiz_version: quizVersion,
        source_id: String(formData.get("source_id") ?? ""),
        question_text: String(formData.get("question_text") ?? "").trim(),
        explanation: String(formData.get("explanation") ?? "").trim() || null,
        options,
      }),
      cache: "no-store",
    });
  } catch {
    return { error: "The API is unavailable. Your question has not been saved." };
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) return { error: "You do not have permission to change this quiz." };
    if (response.status === 404) return { error: "This quiz or question could not be found." };
    if (response.status === 409) return { error: "This draft changed in another tab or is no longer editable. Reload and try again." };
    if (response.status === 422) return { error: "Enter a question and all four answer options." };
    return { error: "We could not save this question. Please try again." };
  }
  redirect(`/teacher/quizzes/${quizId}?saved=1`);
}

export async function generateQuestionsDraft(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const quizId = String(formData.get("quiz_id") ?? "");
  const quizVersion = Number(formData.get("quiz_version"));
  const sourceId = String(formData.get("source_id") ?? "");
  const count = Number(formData.get("count") ?? 5);
  if (!quizId || !sourceId || !Number.isInteger(quizVersion) || quizVersion < 1) return { error: "Reload this quiz and select a saved source." };
  const token = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/quizzes/${quizId}/generate-questions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ quiz_version: quizVersion, source_id: sourceId, count }),
      cache: "no-store",
    });
  } catch {
    return { error: "The API is unavailable. No questions were generated." };
  }
  if (!response.ok) {
    if (response.status === 503) return { error: "AI generation is not configured. Ask the administrator to set the backend AI key." };
    if (response.status === 409) return { error: "This draft changed in another tab. Reload and try again." };
    if (response.status === 502) return { error: "AI generation failed. Please try again." };
    return { error: "Could not generate questions. Check the source and try again." };
  }
  revalidatePath(`/teacher/quizzes/${quizId}`);
  redirect(`/teacher/quizzes/${quizId}?generated=${count}`);
}

export async function deleteQuestionDraft(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quiz_id") ?? "");
  const questionId = String(formData.get("question_id") ?? "");
  const quizVersion = Number(formData.get("quiz_version"));
  if (!quizId || !questionId || !Number.isInteger(quizVersion) || quizVersion < 1) redirect("/teacher");
  const token = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/questions/${questionId}?version=${quizVersion}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
  } catch {
    redirect(`/teacher/quizzes/${quizId}?error=delete`);
  }
  if (!response.ok) redirect(`/teacher/quizzes/${quizId}?error=delete`);
  redirect(`/teacher/quizzes/${quizId}?deleted=1`);
}

export async function deleteQuiz(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quiz_id") ?? "");
  if (!quizId) redirect("/teacher/quizzes");
  const token = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/quizzes/${quizId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
  } catch {
    redirect("/teacher/quizzes?error=delete");
  }
  if (!response.ok) redirect("/teacher/quizzes?error=delete");
  revalidatePath("/teacher/quizzes");
  revalidatePath(`/teacher/quizzes/${quizId}`);
  revalidatePath("/");
  redirect("/teacher/quizzes?deleted=1");
}

export async function saveTextSource(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quiz_id") ?? "");
  const quizVersion = Number(formData.get("quiz_version"));
  if (!quizId || !Number.isInteger(quizVersion) || quizVersion < 1) redirect("/teacher");
  const token = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/quizzes/${quizId}/sources/text`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        quiz_version: quizVersion,
        label: String(formData.get("label") ?? "").trim(),
        text: String(formData.get("text") ?? "").trim(),
      }),
      cache: "no-store",
    });
  } catch {
    redirect(`/teacher/quizzes/${quizId}?error=source`);
  }
  if (!response.ok) redirect(`/teacher/quizzes/${quizId}?error=source`);
  revalidatePath(`/teacher/quizzes/${quizId}`);
  redirect(`/teacher/quizzes/${quizId}?source=added`);
}

export async function deleteTextSource(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quiz_id") ?? "");
  const sourceId = String(formData.get("source_id") ?? "");
  const quizVersion = Number(formData.get("quiz_version"));
  if (!quizId || !sourceId || !Number.isInteger(quizVersion) || quizVersion < 1) redirect("/teacher");
  const token = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/sources/${sourceId}?version=${quizVersion}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
  } catch {
    redirect(`/teacher/quizzes/${quizId}?error=source`);
  }
  if (!response.ok) redirect(`/teacher/quizzes/${quizId}?error=source`);
  revalidatePath(`/teacher/quizzes/${quizId}`);
  redirect(`/teacher/quizzes/${quizId}?source=deleted`);
}

export async function publishQuiz(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quiz_id") ?? "");
  const quizVersion = Number(formData.get("quiz_version"));
  if (!quizId || !Number.isInteger(quizVersion) || quizVersion < 1) redirect("/teacher");
  const token = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/quizzes/${quizId}/publish`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ quiz_version: quizVersion }),
      cache: "no-store",
    });
  } catch {
    redirect(`/teacher/quizzes/${quizId}?error=publish`);
  }
  if (!response.ok) redirect(`/teacher/quizzes/${quizId}?error=publish`);
  revalidatePath(`/teacher/quizzes/${quizId}`);
  redirect(`/teacher/quizzes/${quizId}?published=1`);
}

export async function endQuiz(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quiz_id") ?? "");
  if (!quizId) redirect("/teacher");
  const token = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/quizzes/${quizId}/end`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
  } catch {
    redirect(`/teacher/quizzes/${quizId}?error=end`);
  }
  if (!response.ok) redirect(`/teacher/quizzes/${quizId}?error=end`);
  revalidatePath("/");
  revalidatePath(`/quizzes/${quizId}`);
  redirect(`/teacher/quizzes/${quizId}?ended=1`);
}

export async function createGuestSession(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quiz_id") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();
  const mobileNumber = String(formData.get("mobile_number") ?? "").trim();
  if (!quizId || !fullName || !mobileNumber) redirect("/");
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/students/guest-session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ full_name: fullName, mobile_number: mobileNumber }),
      cache: "no-store",
    });
  } catch {
    redirect(`/quizzes/${quizId}?error=join`);
  }
  if (!response.ok) redirect(`/quizzes/${quizId}?error=join`);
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

export async function switchParticipant(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quiz_id") ?? "");
  await revokeAndClearStudentSession();
  redirect(quizId ? `/quizzes/${quizId}` : "/");
}

export async function submitPublicQuizAttempt(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quiz_id") ?? "");
  if (!quizId) redirect("/");
  const cookieStore = await cookies();
  const token = cookieStore.get("student_session")?.value;
  if (!token) redirect(`/quizzes/${quizId}`);
  const answers = formData.getAll("question_id").map((questionId) => {
    const id = String(questionId);
    return { question_id: id, option_id: String(formData.get(`option_${id}`) ?? "") || null };
  });
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/public/quizzes/${quizId}/attempts`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ answers }),
      cache: "no-store",
    });
  } catch {
    redirect(`/quizzes/${quizId}/take?error=submit`);
  }
  if (response.status === 409) redirect(`/quizzes/${quizId}/take?error=already-attempted`);
  if (!response.ok) redirect(`/quizzes/${quizId}/take?error=submit`);
  const result = await response.json() as { id: string };
  redirect(`/quizzes/${quizId}/result/${result.id}`);
}
