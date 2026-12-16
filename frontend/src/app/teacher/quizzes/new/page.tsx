import { Suspense } from "react";
import { connection } from "next/server";
import { requireStaff } from "@/lib/staff";
import { getTaggableClassrooms } from "@/lib/classrooms";
import { getLang } from "@/lib/i18n";
import { TeacherContentLoading } from "@/app/teacher/loading-content";
import { CreateForm } from "./create-form";

// AI question generation runs in a Server Action used on this page and can take a few minutes.
export const maxDuration = 300;

async function NewQuizContent() {
  await connection();
  const [, lang, classrooms] = await Promise.all([requireStaff(), getLang(), getTaggableClassrooms()]);
  return <CreateForm lang={lang} classrooms={classrooms} />;
}

export default function NewQuizPage() {
  return <Suspense fallback={<TeacherContentLoading label="the quiz creator" />}><NewQuizContent /></Suspense>;
}
