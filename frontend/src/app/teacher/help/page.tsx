import { HelpContent } from "@/components/help-page";
import { getLang } from "@/lib/i18n";
import { teacherHelp } from "@/lib/i18n/help";

export default async function TeacherHelpPage() {
  const lang = await getLang();
  return <HelpContent lang={lang} content={teacherHelp} />;
}
