"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff, staffFetch, type StaffQuestion, type StaffQuiz } from "@/lib/staff";
import { getLang, type Lang } from "@/lib/i18n";
import { ts, type StaffKey } from "@/lib/i18n/staff";
import { istLocalToIso } from "@/lib/duration";
import type { DurationInput } from "@/app/teacher/timing-fields";

type Fail = { ok: false; error: string };
export type GenerateResult = { ok: true; quizId: string } | Fail;
export type QuestionsResult = { ok: true; questions: StaffQuestion[] } | Fail;
export type TitleResult = { ok: true; title: string; suggested: boolean } | Fail;
export type PublishResult = { ok: true; quizId: string; title: string; published: boolean } | Fail;
export type RetimeResult = { ok: true } | Fail;

export type QuestionInput = { question_text: string; explanation: string; options: string[]; correct: number };
export type PublishInput = {
  quizId: string;
  title: string;
  classroomId: string | null;
  startsAtLocal: string | null; // India-time datetime-local value; null = start now
  duration: DurationInput;
  publish: boolean; // false = save title/class/timing and keep it in Drafts
};

/** Closing rule fields for the API: whole day, a duration in minutes, or open until ended. */
function closingBody(duration: DurationInput) {
  return duration.kind === "wholeDay" ? { closes_end_of_day: true, duration_minutes: null }
    : { closes_end_of_day: false, duration_minutes: duration.kind === "minutes" ? Math.max(1, Math.round(duration.value)) : null };
}

function revalidateQuiz(quizId: string) {
  revalidatePath("/");
  revalidatePath("/teacher");
  revalidatePath("/admin");
  revalidatePath(`/quizzes/${quizId}`);
  revalidatePath(`/teacher/quizzes/${quizId}`);
}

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

/** Step 3: save title/class/timing on the draft, then publish it (or keep it as a draft). */
export async function publishDraft(input: PublishInput): Promise<PublishResult> {
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  const title = input.title.trim();
  if (!title) return { ok: false, error: ts(lang, "needTitle") };
  let startsAt: string | null = null;
  if (input.startsAtLocal) {
    startsAt = istLocalToIso(input.startsAtLocal);
    if (!startsAt) return { ok: false, error: ts(lang, "needFuture") };
  }
  const version = await currentVersion(staff.token, input.quizId);
  if (version === null) return { ok: false, error: ts(lang, "actionFailed") };
  const patched = await staffFetch<{ data: StaffQuiz }>(staff.token, `/quizzes/${input.quizId}`, {
    method: "PATCH",
    body: { version, title, classroom_id: input.classroomId, starts_at: startsAt, ...closingBody(input.duration) },
  });
  if (!patched.ok) return { ok: false, error: failMessage(lang, patched.status, patched.detail, "publishFailed") };
  if (input.publish) {
    const published = await staffFetch(staff.token, `/quizzes/${input.quizId}/publish`, { method: "POST", body: { quiz_version: patched.data.data.version } });
    if (!published.ok) return { ok: false, error: failMessage(lang, published.status, published.detail, "publishFailed") };
  }
  revalidateQuiz(input.quizId);
  return { ok: true, quizId: input.quizId, title, published: input.publish };
}

/**
 * Change the timing of a published quiz. A scheduled quiz may move its start (null = open now) and
 * closing rule. An open quiz keeps its start: minute choices then mean "close that many minutes from now".
 */
export async function retimeQuiz(input: { quizId: string; startsAtLocal: string | null; duration: DurationInput }): Promise<RetimeResult> {
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  const current = await staffFetch<{ data: StaffQuiz }>(staff.token, `/quizzes/${input.quizId}`);
  if (!current.ok) return { ok: false, error: failMessage(lang, current.status, current.detail, "actionFailed") };
  const quiz = current.data.data;
  let body: Record<string, unknown>;
  if (quiz.state === "active") {
    let duration = input.duration;
    if (duration.kind === "minutes" && quiz.opens_at) {
      const closeMs = Date.now() + duration.value * 60_000;
      duration = { kind: "minutes", value: Math.ceil((closeMs - new Date(quiz.opens_at).getTime()) / 60_000) };
    }
    body = closingBody(duration);
  } else {
    let startsAt: string | null = null;
    if (input.startsAtLocal) {
      startsAt = istLocalToIso(input.startsAtLocal);
      if (!startsAt) return { ok: false, error: ts(lang, "needFuture") };
      if (new Date(startsAt).getTime() <= Date.now()) return { ok: false, error: ts(lang, "timePassed") };
    }
    body = { starts_at: startsAt, ...closingBody(input.duration) };
  }
  const result = await staffFetch<{ data: StaffQuiz }>(staff.token, `/quizzes/${input.quizId}/timing`, { method: "POST", body });
  if (!result.ok) return { ok: false, error: result.status === 422 ? ts(lang, "timePassed") : failMessage(lang, result.status, result.detail, "actionFailed") };
  revalidateQuiz(input.quizId);
  return { ok: true };
}

function safeReturn(value: string): string {
  return value === "/admin" || value.startsWith("/teacher") ? value : "/teacher";
}

/** Form action for the quiz row buttons: end, start, publish now, delete or copy a quiz, then return to the page. */
export async function quizRowAction(formData: FormData): Promise<void> {
  const staff = await requireStaff();
  const quizId = String(formData.get("quiz_id") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const back = safeReturn(String(formData.get("return_to") ?? "/teacher"));
  if (!quizId) redirect(back);
  const path = kind === "end" ? `/quizzes/${quizId}/end` : kind === "start" ? `/quizzes/${quizId}/start`
    : kind === "copy" ? `/quizzes/${quizId}/duplicate` : null;
  let result;
  if (kind === "delete") {
    result = await staffFetch(staff.token, `/quizzes/${quizId}`, { method: "DELETE" });
  } else if (kind === "publish") {
    // Publish a saved draft now, keeping its saved closing rule.
    const version = await currentVersion(staff.token, quizId);
    result = version === null ? null : await staffFetch(staff.token, `/quizzes/${quizId}/publish`, { method: "POST", body: { quiz_version: version, start_now: true } });
  } else {
    result = path ? await staffFetch<{ data: StaffQuiz }>(staff.token, path, { method: "POST" }) : null;
  }
  if (!result || !result.ok) redirect(`${back.split("?")[0]}?error=1`);
  revalidateQuiz(quizId);
  if (kind === "copy") redirect(`/teacher/quizzes/${(result.data as { data: StaffQuiz }).data.id}/review`);
  redirect(back);
}
