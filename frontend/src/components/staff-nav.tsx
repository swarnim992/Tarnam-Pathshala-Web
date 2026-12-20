"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ts } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";

export function StaffNav({ lang, isAdmin }: { lang: Lang; isAdmin: boolean }) {
  const pathname = usePathname();
  const items = [
    { href: "/teacher", label: ts(lang, "navHome"), active: pathname === "/teacher" || pathname.startsWith("/teacher/quizzes") },
    { href: "/teacher/settings", label: ts(lang, "navSettings"), active: pathname.startsWith("/teacher/settings") },
    { href: "/teacher/help", label: ts(lang, "navHelp"), active: pathname.startsWith("/teacher/help") },
    ...(isAdmin ? [{ href: "/admin", label: ts(lang, "navAdmin"), active: pathname.startsWith("/admin") }] : []),
  ];
  return <nav aria-label="main" className="flex shrink-0 gap-2">
    {items.map((item) => <Link key={item.href} href={item.href} className="chip" aria-current={item.active ? "true" : undefined}>{item.label}</Link>)}
  </nav>;
}
