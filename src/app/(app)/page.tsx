import { courtData, speech } from "@/adapters";
import { DEMO_UTTERANCES } from "@/adapters/courts/sample-data";
import { VoiceApp } from "@/components/app/voice-app";
import { RequireAccount } from "@/components/app/require-account";
import { isLang } from "@/core/i18n/languages";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  return (
    <RequireAccount lang={isLang(lang) ? lang : undefined}>
      <VoiceApp demo={DEMO_UTTERANCES} capabilities={{ serverStt: speech.serverSttAvailable(), serverTts: speech.serverTtsAvailable(), liveCourts: courtData.liveConfigured() }} />
    </RequireAccount>
  );
}
