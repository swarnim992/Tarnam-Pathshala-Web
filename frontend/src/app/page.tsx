import Link from "next/link";
import { Suspense } from "react";
import { LoadingScreen } from "@/app/loading-screen";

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

  return <main className="landing-page min-h-screen text-[#202a3c]">
    <header className="sticky top-0 z-10 border-b border-[#dcd8ed] bg-[#f1effb]/95 backdrop-blur">
      <div className="mx-auto flex h-[64px] max-w-6xl items-center justify-between px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 text-inherit no-underline" aria-label="Tarnam Pathshala home">
          <span className="grid size-9 place-items-center rounded-[12px] bg-[#f36f55] text-sm font-black text-[#202a3c]">T</span>
          <span><strong className="block text-[15px] leading-none tracking-tight">tarnam</strong><small className="mt-1 block text-[8px] font-bold tracking-[.19em] text-[#737a82]">PATHSHALA</small></span>
        </Link>
        <Link href="/login" className="rounded-full border border-[#d9d7cd] px-4 py-2 text-xs font-bold text-[#293248] no-underline transition hover:border-[#202a3c] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#202a3c]">Teacher sign in <span aria-hidden="true">↗</span></Link>
      </div>
    </header>

    <section className="landing-hero relative overflow-hidden bg-[#202a3c] text-white">
      <span className="landing-orbit landing-orbit-one" aria-hidden="true" /><span className="landing-orbit landing-orbit-two" aria-hidden="true" />
      <div className="relative z-10 mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:px-8 sm:py-14 md:grid-cols-[1fr_300px] md:items-end">
        <div>
          <p className="text-[11px] font-extrabold tracking-[.14em] text-[#ff967d]">A LITTLE LEARNING, EVERY DAY</p>
          <h1 className="landing-title mt-3 max-w-xl text-[clamp(2.5rem,6vw,4.5rem)] font-semibold leading-[.99] tracking-[-.055em]">Big ideas.<br /><span className="landing-title-accent font-serif font-medium italic text-[#d8ed72]">Small steps.</span></h1>
          <p className="mt-5 text-sm font-medium text-[#d6d9e1]">Pick a quiz. Find a new idea. Pass it on.</p>
        </div>
        <aside className="relative overflow-hidden rounded-[22px] bg-[#d8ed72] px-5 py-4 text-[#202a3c] shadow-[0_14px_36px_#090f2150] sm:px-6 sm:py-5" aria-label="Quiz library information">
          <span className="absolute -right-7 -top-10 z-0 size-28 rotate-12 rounded-full border-[14px] border-[#ff967d]" aria-hidden="true" />
          <p className="relative z-10 text-[11px] font-bold uppercase tracking-[.12em]">Your next good question</p>
          <div className="relative z-10 mt-4 flex items-end justify-between gap-3"><p className="text-4xl font-bold leading-none tracking-tight">{result?.total ?? "—"}<span className="ml-2 text-sm font-semibold tracking-normal">{status === "all" ? "quizzes" : `${status} quizzes`}</span></p><span className="rounded-full bg-[#202a3c] px-3 py-1.5 text-[10px] font-semibold text-white">Open to all</span></div>
        </aside>
      </div>
    </section>

    <section className="landing-library min-h-[60vh] px-5 pb-20 pt-8 sm:px-8 sm:pt-10">
      <div className="mx-auto max-w-6xl">
      <div className="mb-5 flex flex-col gap-4 border-b border-[#deddd3] pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div><p className="text-[10px] font-bold tracking-[.14em] text-[#7d8186]">BROWSE THE LIBRARY</p><h2 className="mt-1 text-[21px] font-semibold tracking-tight">Pick a quiz</h2></div>
        <form action="/" className="flex w-full gap-2 sm:max-w-[370px]">
          <label className="sr-only" htmlFor="quiz-search">Search quizzes</label>
          <input id="quiz-search" className="min-h-10 min-w-0 flex-1 rounded-lg border border-[#d8d8d1] bg-white px-3.5 text-sm outline-none transition placeholder:text-[#90949a] focus:border-[#5262b8] focus:ring-4 focus:ring-[#5262b8]/10" type="search" name="search" placeholder="Search quizzes" defaultValue={search} />
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <button className="min-h-10 shrink-0 rounded-lg bg-[#5262b8] px-4 text-xs font-bold text-white transition hover:bg-[#414f9b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5262b8]">Go</button>
        </form>
      </div>

      <nav aria-label="Filter quizzes" className="mb-2 flex gap-1 overflow-x-auto pb-1">
        {statuses.map((item) => <Link key={item} href={pageHref(search, item, 1)} aria-current={status === item ? "page" : undefined} className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold capitalize no-underline transition ${status === item ? "bg-[#cde85b] text-[#202a3c]" : "text-[#747982] hover:bg-white hover:text-[#202a3c]"}`}>{item === "all" ? "Everything" : item}</Link>)}
      </nav>

      {!result ? <div className="border-y border-[#dedbea] py-8"><h3 className="font-semibold">Quiz library unavailable</h3><p className="mt-1 text-sm text-[#747982]">We couldn’t reach the library. Please try again shortly.</p></div> : result.data.length === 0 ? <div className="py-12"><h3 className="font-semibold">Nothing here yet</h3><p className="mt-1 text-sm text-[#747982]">Try another search or filter.</p></div> : <>
        <div className="divide-y divide-[#e3e1d8]">
          {result.data.map((quiz, index) => <article key={quiz.id} className="group flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:gap-6">
            <span className={`hidden h-12 w-1 shrink-0 rounded-full sm:block ${index % 3 === 0 ? "bg-[#f36f55]" : index % 3 === 1 ? "bg-[#5262b8]" : "bg-[#b8d83f]"}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex items-center gap-2"><span className={`text-[10px] font-bold uppercase tracking-[.08em] ${quiz.status === "active" ? "text-[#36805d]" : quiz.status === "upcoming" ? "text-[#c47a3f]" : "text-[#7d8186]"}`}>{quiz.status}</span><span className="text-[#c4c4bd]" aria-hidden="true">/</span><span className="text-[10px] font-semibold uppercase tracking-[.08em] text-[#858991]">{quiz.language === "hi" ? "Hindi" : "English"}</span></div>
              <h3 className="text-[16px] font-semibold leading-snug tracking-[-.02em] text-[#202a3c]">{quiz.title}</h3>
              <p className="mt-1 truncate text-xs text-[#777d85]">{quiz.chapter || quiz.description || "Tarnam Pathshala"}</p>
            </div>
            <div className="flex items-center justify-between gap-4 sm:justify-end">
              <p className="text-[11px] text-[#777d85]">{quiz.question_count} questions <span className="mx-1 text-[#c4c4bd]">·</span> {quiz.participant_count} {quiz.participant_count === 1 ? "attempt" : "attempts"}</p>
              <Link href={`/quizzes/${quiz.id}`} className="shrink-0 rounded-full px-3.5 py-2 text-xs font-bold text-[#5262b8] no-underline transition group-hover:bg-[#edeeff] hover:bg-[#edeeff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5262b8]">{quiz.status === "active" ? "Take quiz" : "Details"}<span className="ml-1.5" aria-hidden="true">→</span></Link>
            </div>
          </article>)}
        </div>
        <nav aria-label="Quiz pages" className="mt-5 flex items-center justify-between border-t border-[#deddd3] pt-4"><span className="text-xs text-[#777d85]">{result.total} quizzes <span className="mx-1 text-[#c4c4bd]">·</span> Page {result.page} of {totalPages}</span><div className="flex gap-1">{result.page > 1 && <Link className="rounded-full px-3 py-2 text-xs font-semibold text-[#5262b8] no-underline hover:bg-[#edeeff]" href={pageHref(search, status, result.page - 1)}>← Prev</Link>}{result.page < totalPages && <Link className="rounded-full px-3 py-2 text-xs font-semibold text-[#5262b8] no-underline hover:bg-[#edeeff]" href={pageHref(search, status, result.page + 1)}>Next →</Link>}</div></nav>
      </>}
      </div>
    </section>
  </main>;
}

function HomeLoading() {
  return <LoadingScreen title="Opening the quiz library" description="Finding the latest quizzes for you." />;
}

export default function Home({ searchParams }: { searchParams: Promise<Search> }) {
  return <Suspense fallback={<HomeLoading />}><HomeContent searchParams={searchParams} /></Suspense>;
}
