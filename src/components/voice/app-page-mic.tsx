"use client";

import { useAppLang } from "@/components/app/app-nav";
import { PageMic } from "@/components/voice/page-mic";

/** The page mic in the app, in the page's language; not on the chat, which has its own. */
export function AppPageMic() {
  const lang = useAppLang();
  return <PageMic lang={lang} hideOn={["/"]} />;
}
