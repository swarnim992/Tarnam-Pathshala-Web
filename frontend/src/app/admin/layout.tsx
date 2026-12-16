import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { StaffShell } from "@/components/staff-shell";
import { LoadingScreen } from "@/app/loading-screen";
import { requireStaff } from "@/lib/staff";
import { getLang } from "@/lib/i18n";

async function AdminWorkspace({ children }: { children: React.ReactNode }) {
  await connection();
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  if (staff.role !== "super_admin") redirect("/teacher?access=denied");
  return <StaffShell lang={lang} isAdmin name={staff.name}>{children}</StaffShell>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingScreen title="खुल रहा है…" description="कृपया प्रतीक्षा करें।" />}><AdminWorkspace>{children}</AdminWorkspace></Suspense>;
}
