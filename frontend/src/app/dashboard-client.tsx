"use client";

import Link from "next/link";

type DraftQuiz = {
  id: string;
  title: string;
  description: string | null;
  language: string;
  chapter: string | null;
  status: string;
  updated_at: string;
};

function formatUpdatedDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function Dashboard({ drafts, teacherName, apiMessage, isAdmin = false }: { drafts: DraftQuiz[]; teacherName: string; apiMessage?: string; isAdmin?: boolean }) {
  return (
    <>
          <section className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot" /> YOUR TEACHING SPACE</div><h1>Teach with care,<br className="desktop-break" /> <em>learn together.</em></h1><p className="welcome-copy">Welcome back, {teacherName}.</p></div><Link className="primary-button" href="/teacher/quizzes/new"><span>＋</span> Create a quiz</Link></section>

          <section className="stats-grid" aria-label="Teaching overview"><article className="stat-card"><div className="stat-top"><span>In your library</span><span className="stat-icon icon-leaf">▤</span></div><div className="stat-value">{drafts.length}</div><div className="stat-foot"><span>Quizzes</span></div></article><article className="stat-card"><div className="stat-top"><span>Published</span><span className="stat-icon icon-sun">↗</span></div><div className="stat-value">{drafts.filter((quiz) => quiz.status === "published").length}</div><div className="stat-foot"><span>Ready for learners</span></div></article><article className="stat-card"><div className="stat-top"><span>Drafts</span><span className="stat-icon icon-lilac">✎</span></div><div className="stat-value">{drafts.filter((quiz) => quiz.status === "draft").length}</div><div className="stat-foot"><span>Still in progress</span></div></article></section>

          <section className="section-heading" id="library"><div><div className="section-kicker">YOUR LIBRARY</div><h2>Your quizzes</h2></div><Link className="text-link" href="/teacher/quizzes">View all →</Link></section>
          <section className="quiz-list" aria-label="Recent quizzes">
            {apiMessage && <p className="api-notice">{apiMessage}</p>}
            {drafts.length === 0 ? <div className="empty-quizzes"><span>✳</span><strong>No quizzes in your library yet</strong><p>Create a draft to begin building your first source-grounded quiz.</p><Link className="text-link" href="/teacher/quizzes/new">Create your first quiz →</Link></div> : drafts.map((quiz, index) => <article className="quiz-row" key={quiz.id}><span className={`quiz-art ${["mint", "peach", "lavender"][index % 3]}`}><span>{["❋", "अ", "☼"][index % 3]}</span></span><div className="quiz-details"><h3><Link className="quiz-title-link" href={`/teacher/quizzes/${quiz.id}`}>{quiz.title}</Link></h3><p>{quiz.chapter ? `${quiz.chapter} · ` : ""}{quiz.language === "hi" ? "Hindi" : "English"}</p></div><div className="quiz-meta"><span className={`status-pill ${quiz.status === "published" ? "published" : quiz.status === "completed" ? "completed" : "draft"}`}><i />{quiz.status}</span></div><span className="quiz-updated">{formatUpdatedDate(quiz.updated_at)}</span></article>)}
          </section>

          <Link className="dashboard-shortcut" href="/teacher/classrooms"><span className="shortcut-icon">⌂</span><span><strong>Your classrooms</strong><small>View the groups assigned to you</small></span><span className="shortcut-arrow">→</span></Link>
    </>
  );
}

