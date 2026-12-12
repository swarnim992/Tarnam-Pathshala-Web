import Link from "next/link";
import { Suspense } from "react";

type QuizCard = {
  id: string;
  title: string;
  description: string | null;
  language: string;
  chapter: string | null;
  status: "active" | "upcoming" | "past";
  question_count: number;
  participant_count: number;
  starts_at: string | null;
};

type QuizList = { data: QuizCard[]; page: number; page_size: number; total: number };
type Search = { status?: string; search?: string; page?: string };

const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";
const statuses = ["all", "active", "upcoming", "past"] as const;

function pageHref(search: string, status: string, page: number) {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (status !== "all") params.set("status", status);
  params.set("page", String(page));
  return `/?${params.toString()}`;
}

async function HomeContent({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const search = typeof params.search === "string" ? params.search.trim() : "";
  const status = statuses.includes(params.status as (typeof statuses)[number]) ? params.status! : "all";
  const requestedPage = Math.max(1, Number(params.page) || 1);
  const query = new URLSearchParams({ status, page: String(requestedPage), page_size: "12" });
  if (search) query.set("search", search);
  let result: QuizList | null = null;
  try {
    const response = await fetch(`${apiBase}/public/quizzes?${query}`, { cache: "no-store" });
    if (response.ok) result = await response.json() as QuizList;
  } catch {
    // Keep the landing page useful even while the API is starting.
  }
  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.page_size)) : 1;

  return <main className="min-h-screen bg-[#f8faf7] text-[#26342e]">
    <header className="flex h-[72px] items-center justify-between border-b border-[#e7ece6] bg-white px-5 sm:px-10">
      <Link href="/" className="flex items-center gap-3 text-inherit no-underline"><span className="grid size-10 place-items-center rounded-xl bg-[#355d49] text-xl text-white">ॐ</span><span><strong className="block text-base leading-none">tarnam</strong><small className="mt-1 block text-[9px] font-bold tracking-[.2em] text-[#89938c]">PATHSHALA</small></span></Link>
      <Link href="/login" className="rounded-full border border-[#dfe6df] px-4 py-2 text-xs font-semibold text-[#45684f] no-underline hover:bg-[#eef4ef]">Teacher / admin login</Link>
    </header>

    <section className="mx-auto max-w-6xl px-5 pb-8 pt-12 sm:px-8 sm:pt-16">
      <div className="max-w-2xl"><div className="text-[10px] font-bold tracking-[.18em] text-[#718077]">LEARN · PLAY · GROW</div><h1 className="mt-4 text-4xl font-medium leading-tight tracking-tight sm:text-5xl">A little learning goes a <em className="font-serif not-italic text-[#66836c]">long way.</em></h1><p className="mt-4 max-w-xl text-sm leading-6 text-[#737f76]">Explore quizzes, take an active challenge, and see how you rank. No account needed.</p></div>
    </section>

    <section className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
      <div className="mb-5 flex flex-col gap-4 border-b border-[#e4e9e3] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-[10px] font-bold tracking-[.17em] text-[#89938c]">THE QUIZ LIBRARY</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">Find your next quiz</h2></div>
        <form action="/" className="grid gap-2 sm:grid-cols-[minmax(180px,1fr)_150px_auto]">
          <input className="min-h-10 rounded-lg border border-[#dfe6df] bg-white px-3 text-sm outline-none focus:border-[#78977d]" type="search" name="search" placeholder="Search quizzes" defaultValue={search} />
          <select className="min-h-10 rounded-lg border border-[#dfe6df] bg-white px-3 text-sm" name="status" defaultValue={status} aria-label="Filter quizzes by status">{statuses.map((item) => <option key={item} value={item}>{item === "all" ? "All quizzes" : item[0].toUpperCase() + item.slice(1)}</option>)}</select>
          <button className="min-h-10 rounded-lg bg-[#355d49] px-4 text-sm font-semibold text-white hover:bg-[#294b39]">Apply</button>
        </form>
      </div>

      {!result ? <div className="rounded-2xl border border-[#e5ebe4] bg-white px-6 py-12 text-center"><h3 className="font-semibold">Quizzes are loading</h3><p className="mt-2 text-sm text-[#838b85]">Please refresh in a moment.</p></div> : result.data.length === 0 ? <div className="rounded-2xl border border-dashed border-[#dfe6df] bg-white px-6 py-14 text-center"><span className="text-2xl text-[#c18a4c]">✳</span><h3 className="mt-3 font-semibold">No quizzes found</h3><p className="mt-2 text-sm text-[#838b85]">Try another filter, or check back soon for new quizzes.</p></div> : <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{result.data.map((quiz) => <article key={quiz.id} className="flex min-h-56 flex-col rounded-2xl border border-[#e5ebe4] bg-white p-5 shadow-[0_5px_20px_#26342e08]">
          <div className="flex items-start justify-between gap-3"><span className={`rounded-full px-3 py-1 text-[10px] font-bold capitalize ${quiz.status === "active" ? "bg-[#edf5ed] text-[#527b5b]" : quiz.status === "upcoming" ? "bg-[#fbf3e8] text-[#a87a43]" : "bg-[#f1f2f0] text-[#727a73]"}`}>{quiz.status}</span><span className="text-[10px] text-[#89938c]">{quiz.language === "hi" ? "Hindi" : "English"}</span></div>
          <h3 className="mt-4 text-lg font-semibold leading-snug">{quiz.title}</h3><p className="mt-2 line-clamp-2 text-sm leading-5 text-[#838b85]">{quiz.description || quiz.chapter || "A Tarnam Pathshala quiz"}</p>
          <div className="mt-auto flex items-end justify-between pt-5"><span className="text-xs text-[#89938c]">{quiz.question_count} questions · {quiz.participant_count} {quiz.participant_count === 1 ? "attempt" : "attempts"}</span><Link href={`/quizzes/${quiz.id}`} className="rounded-lg bg-[#eef4ef] px-3 py-2 text-xs font-semibold text-[#45684f] no-underline hover:bg-[#e3eee4]">{quiz.status === "active" ? "View & take" : "View details"} →</Link></div>
        </article>)}</div>
        <nav aria-label="Quiz pages" className="mt-7 flex items-center justify-between"><span className="text-xs text-[#838b85]">Page {result.page} of {totalPages} · {result.total} quizzes</span><div className="flex gap-2">{result.page > 1 && <Link className="rounded-lg border border-[#dfe6df] bg-white px-3 py-2 text-xs font-semibold text-[#45684f] no-underline" href={pageHref(search, status, result.page - 1)}>← Previous</Link>}{result.page < totalPages && <Link className="rounded-lg border border-[#dfe6df] bg-white px-3 py-2 text-xs font-semibold text-[#45684f] no-underline" href={pageHref(search, status, result.page + 1)}>Next →</Link>}</div></nav>
      </>}
    </section>
  </main>;
}

function HomeLoading() {
  return <main className="min-h-screen bg-[#f8faf7] text-[#26342e]">
    <header className="flex h-[72px] items-center border-b border-[#e7ece6] bg-white px-5 sm:px-10">
      <span className="text-sm font-semibold text-[#45684f]">Tarnam Pathshala</span>
    </header>
    <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8" aria-busy="true">
      <div className="rounded-2xl border border-[#e5ebe4] bg-white px-6 py-12 text-center">
        <h1 className="font-semibold">Loading quizzes</h1>
        <p className="mt-2 text-sm text-[#838b85]">Please wait while we fetch the quiz library.</p>
      </div>
    </section>
  </main>;
}

export default function Home({ searchParams }: { searchParams: Promise<Search> }) {
  return <Suspense fallback={<HomeLoading />}>
    <HomeContent searchParams={searchParams} />
  </Suspense>;
}
