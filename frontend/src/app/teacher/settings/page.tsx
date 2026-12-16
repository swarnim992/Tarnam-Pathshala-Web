import { Suspense } from "react";
import { connection } from "next/server";
import { requireStaff } from "@/lib/staff";
import { getLang } from "@/lib/i18n";
import { ts } from "@/lib/i18n/staff";
import { PasswordForm } from "./password-form";
import { TeacherContentLoading } from "@/app/teacher/loading-content";

async function SettingsContent() {
  await connection();
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  return <>
    <div><h1 className="text-[1.75rem]">{ts(lang, "settings")}</h1><p className="muted mt-1">{staff.name}</p></div>
    <PasswordForm lang={lang} />
  </>;
}

export default function TeacherSettingsPage() {
  return <Suspense fallback={<TeacherContentLoading label="settings" />}><SettingsContent /></Suspense>;
}
