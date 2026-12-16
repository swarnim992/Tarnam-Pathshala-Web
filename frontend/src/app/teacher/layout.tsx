import { Suspense } from "react";
import { connection } from "next/server";
import { StaffShell } from "@/components/staff-shell";
import { LoadingScreen } from "@/app/loading-screen";
import { requireStaff } from "@/lib/staff";
import { getLang } from "@/lib/i18n";

async function TeacherWorkspace({ children }: { children: React.ReactNode }) {
  await connection();
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  return <StaffShell lang={lang} isAdmin={staff.role === "super_admin"} name={staff.name}>{children}</StaffShell>;
}

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingScreen title="खुल रहा है…" description="कृपया प्रतीक्षा करें।" />}><TeacherWorkspace>{children}</TeacherWorkspace></Suspense>;
}
