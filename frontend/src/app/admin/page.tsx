import { Suspense } from "react";
import { connection } from "next/server";
import { TeacherContentLoading } from "@/app/teacher/loading-content";
import { requireStaff, staffFetch, type StaffQuiz } from "@/lib/staff";
import { getLang } from "@/lib/i18n";
import { ts } from "@/lib/i18n/staff";
import { AdminTabs, type AdminClass, type AdminUser } from "./admin-tabs";

type RawClass = { id: string; name: string; status: string };
type ClassDetail = { data: RawClass & { teachers?: { teacher: { id: string; full_name: string }; status: string }[] } };

async function AdminContent() {
  await connection();
  const [staff, lang] = await Promise.all([requireStaff(), getLang()]);
  const [users, classes, quizzes] = await Promise.all([
    staffFetch<{ data: AdminUser[] }>(staff.token, "/admin/teachers"),
    staffFetch<{ data: RawClass[] }>(staff.token, "/admin/classrooms?status=active"),
    staffFetch<{ data: StaffQuiz[] }>(staff.token, "/quizzes?scope=all&page_size=100"),
  ]);
  if (!users.ok || !classes.ok || !quizzes.ok) return <p className="err" role="alert">{ts(lang, users.ok && classes.ok ? "actionFailed" : "apiDown")}</p>;
  const details = await Promise.all(classes.data.data.map((item) => staffFetch<ClassDetail>(staff.token, `/admin/classrooms/${item.id}`)));
  const adminClasses: AdminClass[] = classes.data.data.map((item, index) => {
    const detail = details[index];
    return { id: item.id, name: item.name, teachers: detail.ok ? (detail.data.data.teachers ?? []).filter((entry) => entry.status === "active").map((entry) => ({ id: entry.teacher.id, name: entry.teacher.full_name })) : [] };
  });
  return <>
    <h1 className="text-[1.75rem]">{ts(lang, "adminTitle")}</h1>
    <AdminTabs lang={lang} selfId={staff.id} users={users.data.data} classes={adminClasses} quizzes={quizzes.data.data} />
  </>;
}

export default function AdminPage() {
  return <Suspense fallback={<TeacherContentLoading label="admin" />}><AdminContent /></Suspense>;
}
