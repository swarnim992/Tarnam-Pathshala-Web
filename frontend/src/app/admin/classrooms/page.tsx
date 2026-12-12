import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ClassroomManager, type Classroom, type Teacher } from "./classroom-manager";
import { TeacherContentLoading } from "@/app/teacher/loading-content";

type ApiList<T> = { data: T[] };
type ApiEnvelope<T> = { data: T };

export default function AdminClassroomsPage(props: {
  searchParams: Promise<{ error?: string; saved?: string; tab?: string }>;
}) {
  return (
    <Suspense fallback={<TeacherContentLoading label="admin section" />}>
      <AdminClassroomsContent {...props} />
    </Suspense>
  );
}

async function AdminClassroomsContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string; tab?: string }>;
}) {
  await io();
  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    redirect("/login?setup=1");
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";
  const headers = { Authorization: `Bearer ${token}` };
  let classrooms: Classroom[] = [];
  let teachers: Teacher[] = [];
  let errorMessage = "";

  try {
    const profileResponse = await fetch(`${apiBase}/auth/me`, { headers, cache: "no-store" });
    if (profileResponse.status === 401 || profileResponse.status === 403) redirect("/teacher?access=denied");
    const profile = await profileResponse.json() as ApiEnvelope<{ role: string }>;
    if (profile.data.role !== "super_admin") redirect("/teacher?access=denied");

    const [classroomResponse, teacherResponse] = await Promise.all([
      fetch(`${apiBase}/admin/classrooms?status=active`, { headers, cache: "no-store" }),
      fetch(`${apiBase}/admin/classrooms/available-teachers`, { headers, cache: "no-store" }),
    ]);
    if (!classroomResponse.ok || !teacherResponse.ok) {
      errorMessage = "Classroom data could not be loaded. Please refresh or try again later.";
    } else {
      const [classroomList, teacherList] = await Promise.all([
        classroomResponse.json() as Promise<ApiList<Omit<Classroom, "teachers" | "students">>>,
        teacherResponse.json() as Promise<ApiList<Teacher>>,
      ]);
      teachers = teacherList.data;
      classrooms = await Promise.all(classroomList.data.map(async (classroom) => {
        const detailResponse = await fetch(`${apiBase}/admin/classrooms/${classroom.id}`, { headers, cache: "no-store" });
        const studentsResponse = await fetch(`${apiBase}/admin/classrooms/${classroom.id}/students`, { headers, cache: "no-store" });
        const detail = detailResponse.ok ? (await detailResponse.json() as ApiEnvelope<Classroom>).data : null;
        const students = studentsResponse.ok ? (await studentsResponse.json() as ApiList<Classroom["students"][number]>).data : [];
        return { ...classroom, teachers: detail?.teachers ?? [], students };
      }));
    }
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    errorMessage = "The API is unavailable. Start FastAPI and try again.";
  }

  const params = await searchParams;
  return <ClassroomManager classrooms={classrooms} teachers={teachers} errorMessage={errorMessage} actionError={params.error} saved={params.saved === "1"} tab={params.tab ?? "classrooms"} />;
}
