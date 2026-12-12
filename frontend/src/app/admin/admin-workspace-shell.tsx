"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { signOut } from "@/app/actions";
import { TeacherContentLoading } from "@/app/teacher/loading-content";

export function AdminWorkspaceShell({ children, adminName }: { children: React.ReactNode; adminName: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const tab = searchParams.get("tab") ?? "classrooms";
  const current = pathname.startsWith("/admin/settings") ? "settings" : tab;
  const title = current === "teachers" ? "Teaching team" : current === "students" ? "Students" : current === "settings" ? "Settings" : "Classrooms";
  const initials = adminName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
  const items = [
    { id: "classrooms", label: "Classrooms", href: "/admin/classrooms?tab=classrooms", icon: "⌂" },
    { id: "teachers", label: "Teaching team", href: "/admin/classrooms?tab=teachers", icon: "♙" },
    { id: "students", label: "Students", href: "/admin/classrooms?tab=students", icon: "☻" },
    { id: "settings", label: "Settings", href: "/admin/settings", icon: "⚙" },
  ];
  const navigate = (href: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    startTransition(() => router.push(href));
  };

  return <main className="app-shell min-h-screen text-[#202a3c]">
    <aside className="sidebar admin-sidebar">
      <Link className="brand" href="/admin/classrooms" aria-label="Tarnam Pathshala home"><span className="brand-mark">T</span><span><strong>tarnam</strong><small>PATHSHALA</small></span></Link>
      <div className="workspace-label">ADMIN WORKSPACE</div>
      <nav className="main-nav" aria-label="Admin navigation">
        {items.map((item) => <Link key={item.id} href={item.href} onClick={navigate(item.href)} aria-current={current === item.id ? "page" : undefined} className={`nav-item ${current === item.id ? "active" : ""}`}><span className="nav-icon">{item.icon}</span>{item.label}</Link>)}
        <Link href="/teacher" className="nav-item"><span className="nav-icon">▣</span>Teaching space</Link>
      </nav>
      <div className="sidebar-bottom"><form action={signOut} className="profile-row"><span className="avatar">{initials}</span><span className="profile-info"><strong>{adminName}</strong><small>Super admin</small></span><button className="sign-out" type="submit">Sign out</button></form></div>
    </aside>
    <section className="main-content admin-main">
      {pending && <div className="admin-navigation-progress" role="status" aria-label="Loading admin section" />}
      <header className="topbar admin-topbar"><div className="breadcrumb">Admin <span>/</span> <strong>{title}</strong></div><div className="topbar-actions"><span className="topbar-date">Super admin workspace</span><span className="avatar avatar-small">{initials}</span><form action={signOut}><button className="sign-out top-sign-out" type="submit">Sign out</button></form></div></header>
      <div className="content-wrap admin-content" aria-busy={pending}>{pending ? <TeacherContentLoading label={title.toLowerCase()} /> : children}</div>
    </section>
  </main>;
}
