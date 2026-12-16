import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ClassOption = { id: string; name: string };

/** Classes the signed-in user may tag a quiz with: assigned classes for teachers, every active class for admins. */
export async function getTaggableClassrooms(): Promise<ClassOption[]> {
  const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return [];
    const headers = { Authorization: `Bearer ${session.access_token}` };
    const me = await fetch(`${apiBase}/auth/me`, { headers, cache: "no-store" });
    const role = me.ok ? ((await me.json()) as { data?: { role?: string } }).data?.role : undefined;
    const path = role === "super_admin" ? "/admin/classrooms?status=active" : "/teacher/classrooms";
    const response = await fetch(`${apiBase}${path}`, { headers, cache: "no-store" });
    if (!response.ok) return [];
    return ((await response.json()) as { data: ClassOption[] }).data.map(({ id, name }) => ({ id, name }));
  } catch {
    return [];
  }
}
