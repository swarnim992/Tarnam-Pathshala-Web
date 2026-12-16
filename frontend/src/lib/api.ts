export const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";

export type PublicQuiz = {
  id: string;
  title: string;
  description: string | null;
  chapter: string | null;
  language: string;
  status: "active" | "upcoming" | "past";
  classroom_id: string | null;
  classroom_name: string | null;
  question_count: number;
  participant_count: number;
  starts_at: string | null;
  duration_minutes: number | null;
  ends_at: string | null;
  published_at: string;
};
export type QuizList = { data: PublicQuiz[]; page: number; page_size: number; total: number };
export type ClassChip = { id: string; name: string };
export type BoardRow = { rank: number; full_name: string; score: number; question_count: number; submitted_at: string };
export type MonthlyRow = { rank: number; full_name: string; total_score: number; total_questions: number; quizzes_taken: number };
export type Option = { id: string; key: string; text: string; is_correct?: boolean | null; selected?: boolean | null };
export type Question = { id: string; position: number; question_text: string; explanation?: string | null; is_correct?: boolean | null; options: Option[] };
export type AttemptResult = {
  id: string;
  quiz_id: string;
  full_name: string;
  score: number;
  correct_count: number;
  question_count: number;
  submitted_at: string;
  answers_released: boolean;
  rank: number | null;
  review: Question[] | null;
};

/** GET a JSON endpoint. Returns null (never throws) when the API is down or answers with an error. */
export async function apiGet<T>(path: string, token?: string): Promise<T | null> {
  try {
    const response = await fetch(`${apiBase}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      cache: "no-store",
    });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}
