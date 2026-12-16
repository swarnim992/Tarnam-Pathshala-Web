import { Suspense } from "react";
import { HelpContent } from "@/components/help-page";
import { HomeLink, ParticipantShell } from "@/components/participant-shell";
import { LoadingScreen } from "@/app/loading-screen";
import { getLang } from "@/lib/i18n";
import { participantHelp } from "@/lib/i18n/help";

async function Content() {
  const lang = await getLang();
  return <ParticipantShell lang={lang}><HelpContent lang={lang} content={participantHelp} /><HomeLink lang={lang} /></ParticipantShell>;
}

export default function HelpPage() {
  return <Suspense fallback={<LoadingScreen title="लोड हो रहा है…" description="कृपया प्रतीक्षा करें।" />}><Content /></Suspense>;
}
