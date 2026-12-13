"use client";

// The lawyer's page mic, in the language they chose (or switched to by saying
// "Tamil mein bolo"): it listens in that language and answers in the one spoken.

import { useAppLang } from "@/components/app/app-nav";
import { PageMic } from "@/components/voice/page-mic";

export function LawyerMic() {
  return <PageMic lang={useAppLang()} />;
}
