"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/actions";

const navItems = [
  { label: "Overview", href: "/teacher", icon: "◫" },
  { label: "My quizzes", href: "/teacher/quizzes", icon: "▤" },
  { label: "Classrooms", href: "/teacher/classrooms", icon: "⌂" },
  { label: "Settings", href: "/teacher/settings", icon: "⚙" },
];

export function TeacherWorkspaceShell({ children, teacherName, quizCount = 0, isAdmin = false }: {
  children: React.ReactNode;
  teacherName: string;
  quizCount?: number;
  isAdmin?: boolean;
}) {
  const initials = teacherName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
  const pathname = usePathname();
  const active = pathname.startsWith("/teacher/quizzes") ? "My quizzes" : pathname.startsWith("/teacher/classrooms") ? "Classrooms" : pathname.startsWith("/teacher/settings") ? "Settings" : "Overview";
  const isQuizEditor = /^\/teacher\/quizzes\/[^/]+$/.test(pathname) && !pathname.endsWith("/new");
  const title = active;

  return <main className="app-shell">
    <aside className="sidebar">
      <Link className="brand" href="/teacher" aria-label="Tarnam Pathshala home"><span className="brand-mark">T</span><span><strong>tarnam</strong><small>PATHSHALA</small></span></Link>
      <div className="workspace-label">WORKSPACE</div>
      <nav className={`main-nav${isAdmin ? " has-admin-link" : ""}`} aria-label="Main navigation">
        {navItems.map((item) => <Link key={item.label} href={item.href} aria-current={active === item.label ? "page" : undefined} className={`nav-item ${active === item.label ? "active" : ""}`}><span className="nav-icon">{item.icon}</span>{item.label}{item.label === "My quizzes" && <span className="nav-count">{quizCount}</span>}</Link>)}
        {isAdmin && <Link href="/admin/classrooms" className="nav-item"><span className="nav-icon">▣</span>Admin workspace</Link>}
      </nav>
      <div className="sidebar-bottom"><form action={signOut} className="profile-row"><span className="avatar">{initials}</span><span className="profile-info"><strong>{teacherName}</strong><small>Teacher account</small></span><button className="sign-out" type="submit">Sign out</button></form></div>
    </aside>
    <section className="main-content">
      <header className="topbar"><div className="breadcrumb">Workspace <span>/</span> <strong>{title}</strong></div><div className="topbar-actions"><span className="topbar-date">Teacher workspace</span><span className="avatar avatar-small">{initials}</span><form action={signOut}><button className="sign-out top-sign-out" type="submit">Sign out</button></form></div></header>
      <div className={`content-wrap${isQuizEditor ? " editor-content" : ""}`}>{children}</div>
    </section>
  </main>;
}
