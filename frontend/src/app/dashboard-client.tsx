"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useState } from "react";
import { signOut } from "@/app/actions";

type DraftQuiz = {
  id: string;
  title: string;
  description: string | null;
  language: string;
  chapter: string | null;
  status: string;
  updated_at: string;
};

const navItems = ["Overview", "My quizzes", "Classrooms", "Results", "Settings"];
const navIcons = ["◫", "▤", "⌂", "◷", "⚙"];

function formatUpdatedDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function Dashboard({ drafts, teacherName, apiMessage, adminShortcut }: { drafts: DraftQuiz[]; teacherName: string; apiMessage?: string; adminShortcut?: ReactNode }) {
  const [activeNav, setActiveNav] = useState("Overview");
  const initials = teacherName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/teacher" aria-label="Tarnam Pathshala home"><span className="brand-mark">ॐ</span><span><strong>tarnam</strong><small>PATHSHALA</small></span></a>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map((item, index) => item === "Classrooms" ? <Link key={item} href="/teacher/classrooms" className="nav-item"><span className="nav-icon">{navIcons[index]}</span>{item}</Link> : item === "Settings" ? <Link key={item} href="/teacher/settings" className="nav-item"><span className="nav-icon">{navIcons[index]}</span>{item}</Link> : <button key={item} className={`nav-item ${activeNav === item ? "active" : ""}`} onClick={() => setActiveNav(item)}><span className="nav-icon">{navIcons[index]}</span>{item}{item === "My quizzes" && <span className="nav-count">{drafts.length}</span>}</button>)}
          {adminShortcut}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-spark">✳</span><strong>Need a hand?</strong><p>Visit our quick-start guide to create your first quiz.</p><a href="#guide">Explore guide <span>↗</span></a></div>
          <form action={signOut} className="profile-row"><span className="avatar">{initials}</span><span className="profile-info"><strong>{teacherName}</strong><small>Teacher account</small></span><button className="sign-out" type="submit">Sign out</button></form>
        </div>
      </aside>

      <section className="main-content" id="home">
        <header className="topbar"><div className="breadcrumb">Workspace <span>/</span> <strong>{activeNav}</strong></div><div className="topbar-actions"><span className="topbar-date">Teacher workspace</span><span className="avatar avatar-small">{initials}</span><form action={signOut}><button className="sign-out top-sign-out" type="submit">Sign out</button></form></div></header>
        <div className="content-wrap">
          <section className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot" /> YOUR TEACHING SPACE</div><h1>A mindful way to teach,<br className="desktop-break" /> <em>and learn.</em></h1><p className="welcome-copy">Welcome, {teacherName}. Ready to inspire your students today?</p></div><Link className="primary-button" href="/teacher/quizzes/new"><span>＋</span> Create a quiz</Link></section>

          <section className="stats-grid" aria-label="Teaching overview"><article className="stat-card"><div className="stat-top"><span>Quizzes in library</span><span className="stat-icon icon-leaf">▤</span></div><div className="stat-value">{drafts.length.toString().padStart(2, "0")}</div><div className="stat-foot"><span className="trend">{drafts.filter((quiz) => quiz.status === "published").length} published</span><span>in your library</span></div></article><article className="stat-card"><div className="stat-top"><span>Students reached</span><span className="stat-icon icon-sun">♧</span></div><div className="stat-value">—</div><div className="stat-foot"><span>Classroom analytics</span><span>coming next</span></div></article><article className="stat-card"><div className="stat-top"><span>Quiz completions</span><span className="stat-icon icon-lilac">◷</span></div><div className="stat-value">—</div><div className="stat-foot"><span>Quiz analytics</span><span>coming next</span></div></article></section>

          <section className="section-heading"><div><div className="section-kicker">YOUR LIBRARY</div><h2>Pick up where you left off</h2></div><button className="text-link" onClick={() => setActiveNav("My quizzes")}>View all quizzes <span>→</span></button></section>
          <section className="quiz-list" aria-label="Recent quizzes">
            {apiMessage && <p className="api-notice">{apiMessage}</p>}
            {drafts.length === 0 ? <div className="empty-quizzes"><span>✳</span><strong>No quizzes in your library yet</strong><p>Create a draft to begin building your first source-grounded quiz.</p><Link className="text-link" href="/teacher/quizzes/new">Create your first quiz →</Link></div> : drafts.map((quiz, index) => <article className="quiz-row" key={quiz.id}><span className={`quiz-art ${["mint", "peach", "lavender"][index % 3]}`}><span>{["❋", "अ", "☼"][index % 3]}</span></span><div className="quiz-details"><h3><Link className="quiz-title-link" href={`/teacher/quizzes/${quiz.id}`}>{quiz.title}</Link></h3><p>{quiz.chapter ? `${quiz.chapter} · ` : ""}{quiz.language === "hi" ? "Hindi" : "English"}</p></div><div className="quiz-meta"><span className={`status-pill ${quiz.status === "published" ? "published" : "draft"}`}><i />{quiz.status}</span></div><span className="quiz-updated">{formatUpdatedDate(quiz.updated_at)}</span></article>)}
          </section>

          <section className="bottom-grid"><article className="classroom-card"><div className="bottom-card-head"><div><div className="section-kicker">YOUR CLASSROOMS</div><h2>Learning together</h2></div><Link className="round-arrow" aria-label="View classrooms" href="/teacher/classrooms">↗</Link></div><div className="classroom-placeholder"><span className="classroom-dot dot-sage"/><strong>View your assigned classrooms</strong><p>Open your classroom list to see classes assigned to you and manage the next steps for your students.</p><Link className="text-link" href="/teacher/classrooms">Go to classrooms →</Link></div></article><article className="inspiration-card"><div className="inspiration-top"><span className="quote-mark">“</span><span className="section-kicker">A THOUGHT FOR TODAY</span></div><blockquote>“The soul is its own friend when it has conquered itself.”</blockquote><div className="quote-attribution"><span /> Bhagwan Mahavira</div><div className="inspiration-decoration">✳</div></article></section>
          <footer className="page-footer"><span>Made with care for the path of learning.</span><span>तर्णम् पाठशाला <b>·</b> 2026</span></footer>
        </div>
      </section>
    </main>
  );
}

