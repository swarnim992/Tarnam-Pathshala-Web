"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff, staffFetch, type StaffQuestion, type StaffQuiz } from "@/lib/staff";
import { getLang, type Lang } from "@/lib/i18n";
import { ts, type StaffKey } from "@/lib/i18n/staff";
import { istLocalToIso, minutesToEndOfDayIst } from "@/lib/duration";

type Fail = { ok: false; error: string };
export type GenerateResult = { ok: true; quizId: string } | Fail;
export type QuestionsResult = { ok: true; questions: StaffQuestion[] } | Fail;
export type TitleResult = { ok: true; title: string; suggested: boolean } | Fail;
export type PublishResult = { ok: true; quizId: string; title: string } | Fail;

export type QuestionInput = { question_text: string; explanation: string; options: string[]; correct: number };
export type PublishInput = {
  quizId: string;
  title: string;
  classroomId: string | null;
  startsAtLocal: string | null; // India-time datetime-local value; null = start now
  duration: { kind: "minutes"; value: number } | { kind: "wholeDay" } | { kind: "manual" };
};

function failMessage(lang: Lang, status: number, detail: string, fallback: StaffKey): string {
  if (status === 0) return ts(lang, "apiDown");
  if (status === 401) return ts(lang, "sessionExpired");
  if (status === 403 && detail.includes("assigned")) return ts(lang, "notAssigned");
  if (status === 503) return ts(lang, "genNotConfigured");
  if (status === 429) return ts(lang, "genLimitReached");
  return ts(lang, fallback);
}

async function currentVersion(token: string, quizId: string): Promise<number | null> {
  const quiz = await staffFetch<{ data: StaffQuiz }>(token, `/quizzes/${quizId}`);
  return quiz.ok ? quiz.data.data.version : null;
}

async function loadQuestions(token: string, quizId: string): Promise<StaffQuestion[] | null> {
  const result = await staffFetch<{ data: StaffQuestion[] }>(token, `/quizzes/${quizId}/questions`);
  return result.ok ? result.data.data : null;
}

function placeholderTitle(text: string, lang: Lang): string {
  const words = text.trim().split(/\s+/).slice(0, 5).join(" ").replace(/[|।,.;:\-]+$/, "");
  if (words) return words.slice(0, 80);
  return `${lang === "hi" ? "प्रश्नोत्तरी" : "Quiz"} ${new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata" }).format(new Date())}`;
}

/** Step 1: create the draft, save the pasted text as a source and generate the questions. */
export async function createAndGenerate(input: { text: string; classroomId: string | null; count: number }): Promise<GenerateResult> {
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  const text = input.text.trim();
  if (!text) return { ok: false, error: ts(lang, "needText") };
  const count = Math.min(20, Math.max(1, Math.round(input.count) || 5));
  const created = await staffFetch<{ data: StaffQuiz }>(staff.token, "/quizzes", {
    method: "POST",
    body: { title: placeholderTitle(text, lang), language: "hi", classroom_id: input.classroomId },
  });
  if (!created.ok) return { ok: false, error: failMessage(lang, created.status, created.detail, "actionFailed") };
  const quizId = created.data.data.id;
  const abandon = async (error: string): Promise<Fail> => {
    await staffFetch(staff.token, `/quizzes/${quizId}`, { method: "DELETE" });
    return { ok: false, error };
  };
  const stamp = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date());
  const source = await staffFetch<{ data: { id: string } }>(staff.token, `/quizzes/${quizId}/sources/text`, {
    method: "POST",
    body: { quiz_version: created.data.data.version, label: `${lang === "hi" ? "पाठ" : "Lesson"} · ${stamp}`, text },
  });
  if (!source.ok) return abandon(source.status === 422 ? ts(lang, "needText") : failMessage(lang, source.status, source.detail, "actionFailed"));
  const version = await currentVersion(staff.token, quizId);
  if (version === null) return abandon(ts(lang, "actionFailed"));
  const generated = await staffFetch(staff.token, `/quizzes/${quizId}/generate-questions`, {
    method: "POST",
    body: { quiz_version: version, source_id: source.data.data.id, count },
  });
  if (!generated.ok) return abandon(failMessage(lang, generated.status, generated.detail, "genFailed"));
  revalidatePath("/teacher");
  return { ok: true, quizId };
}

/** Step 2: add one more AI question from the draft's source. */
export async function generateOneMore(quizId: string): Promise<QuestionsResult> {
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  const sources = await staffFetch<{ data: { id: string }[] }>(staff.token, `/quizzes/${quizId}/sources`);
  if (!sources.ok || sources.data.data.length === 0) return { ok: false, error: failMessage(lang, sources.ok ? 409 : sources.status, "", "actionFailed") };
  const version = await currentVersion(staff.token, quizId);
  if (version === null) return { ok: false, error: ts(lang, "actionFailed") };
  const generated = await staffFetch(staff.token, `/quizzes/${quizId}/generate-questions`, {
    method: "POST",
    body: { quiz_version: version, source_id: sources.data.data[0].id, count: 1 },
  });
  if (!generated.ok) return { ok: false, error: failMessage(lang, generated.status, generated.detail, "genFailed") };
  const questions = await loadQuestions(staff.token, quizId);
  return questions ? { ok: true, questions } : { ok: false, error: ts(lang, "actionFailed") };
}

/** Step 2: create (questionId null) or update a question. */
export async function saveQuestion(quizId: string, questionId: string | null, input: QuestionInput): Promise<QuestionsResult> {
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  const texts = input.options.map((option) => option.trim());
  if (!input.question_text.trim() || texts.length !== 4 || texts.some((text) => !text) || ![0, 1, 2, 3].includes(input.correct)) {
    return { ok: false, error: ts(lang, "questionInvalid") };
  }
  const sources = await staffFetch<{ data: { id: string }[] }>(staff.token, `/quizzes/${quizId}/sources`);
  if (!sources.ok || sources.data.data.length === 0) return { ok: false, error: failMessage(lang, sources.ok ? 409 : sources.status, "", "actionFailed") };
  const existing = questionId ? (await loadQuestions(staff.token, quizId))?.find((question) => question.id === questionId) : undefined;
  const version = await currentVersion(staff.token, quizId);
  if (version === null) return { ok: false, error: ts(lang, "actionFailed") };
  const result = await staffFetch(staff.token, questionId ? `/questions/${questionId}` : `/quizzes/${quizId}/questions`, {
    method: questionId ? "PATCH" : "POST",
    body: {
      quiz_version: version,
      source_id: existing?.source_id ?? sources.data.data[0].id,
      question_text: input.question_text.trim(),
      explanation: input.explanation.trim() || null,
      options: texts.map((text, index) => ({ key: "ABCD"[index], text, is_correct: index === input.correct })),
    },
  });
  if (!result.ok) return { ok: false, error: failMessage(lang, result.status, result.detail, "actionFailed") };
  const questions = await loadQuestions(staff.token, quizId);
  return questions ? { ok: true, questions } : { ok: false, error: ts(lang, "actionFailed") };
}

export async function removeQuestion(quizId: string, questionId: string): Promise<QuestionsResult> {
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  const version = await currentVersion(staff.token, quizId);
  if (version === null) return { ok: false, error: ts(lang, "actionFailed") };
  const result = await staffFetch(staff.token, `/questions/${questionId}?version=${version}`, { method: "DELETE" });
  if (!result.ok) return { ok: false, error: failMessage(lang, result.status, result.detail, "actionFailed") };
  const questions = await loadQuestions(staff.token, quizId);
  return questions ? { ok: true, questions } : { ok: false, error: ts(lang, "actionFailed") };
}

/** Step 3: ask for an AI-suggested title (falls back to the first words of the source). */
export async function suggestTitle(quizId: string): Promise<TitleResult> {
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  const result = await staffFetch<{ title: string; source: string }>(staff.token, `/quizzes/${quizId}/suggest-title`, { method: "POST" });
  if (!result.ok) return { ok: false, error: failMessage(lang, result.status, result.detail, "actionFailed") };
  return { ok: true, title: result.data.title, suggested: true };
}

/** Step 3: save title/class/timing on the draft, then publish it. */
export async function publishDraft(input: PublishInput): Promise<PublishResult> {
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  const title = input.title.trim();
  if (!title) return { ok: false, error: ts(lang, "needTitle") };
  let startsAt: string | null = null;
  if (input.startsAtLocal) {
    startsAt = istLocalToIso(input.startsAtLocal);
    if (!startsAt) return { ok: false, error: ts(lang, "needFuture") };
  }
  const startMs = startsAt ? new Date(startsAt).getTime() : Date.now();
  const duration = input.duration.kind === "minutes" ? Math.max(1, Math.round(input.duration.value))
    : input.duration.kind === "wholeDay" ? minutesToEndOfDayIst(startMs) : null;
  const version = await currentVersion(staff.token, input.quizId);
  if (version === null) return { ok: false, error: ts(lang, "actionFailed") };
  const patched = await staffFetch<{ data: StaffQuiz }>(staff.token, `/quizzes/${input.quizId}`, {
    method: "PATCH",
    body: { version, title, classroom_id: input.classroomId, starts_at: startsAt, duration_minutes: duration },
  });
  if (!patched.ok) return { ok: false, error: failMessage(lang, patched.status, patched.detail, "publishFailed") };
  const published = await staffFetch(staff.token, `/quizzes/${input.quizId}/publish`, { method: "POST", body: { quiz_version: patched.data.data.version } });
  if (!published.ok) return { ok: false, error: failMessage(lang, published.status, published.detail, "publishFailed") };
  revalidatePath("/");
  revalidatePath("/teacher");
  return { ok: true, quizId: input.quizId, title };
}

function safeReturn(value: string): string {
  return value === "/admin" || value.startsWith("/teacher") ? value : "/teacher";
}

/** Form action for the quiz row buttons: end, start, delete or copy a quiz, then return to the page. */
export async function quizRowAction(formData: FormData): Promise<void> {
  const staff = await requireStaff();
  const quizId = String(formData.get("quiz_id") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const back = safeReturn(String(formData.get("return_to") ?? "/teacher"));
  if (!quizId) redirect(back);
  const path = kind === "end" ? `/quizzes/${quizId}/end` : kind === "start" ? `/quizzes/${quizId}/start`
    : kind === "copy" ? `/quizzes/${quizId}/duplicate` : null;
  const result = kind === "delete"
    ? await staffFetch(staff.token, `/quizzes/${quizId}`, { method: "DELETE" })
    : path ? await staffFetch<{ data: StaffQuiz }>(staff.token, path, { method: "POST" }) : null;
  if (!result || !result.ok) redirect(`${back.split("?")[0]}?error=1`);
  revalidatePath("/");
  revalidatePath("/teacher");
  revalidatePath("/admin");
  revalidatePath(`/quizzes/${quizId}`);
  if (kind === "copy") redirect(`/teacher/quizzes/${(result.data as { data: StaffQuiz }).data.id}/review`);
  redirect(back);
}
