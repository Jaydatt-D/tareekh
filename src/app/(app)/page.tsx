import { courtData, speech } from "@/adapters";
import { DEMO_UTTERANCES } from "@/adapters/courts/sample-data";
import { VoiceApp } from "@/components/app/voice-app";

export const dynamic = "force-dynamic";

export default function Home() {
  return <VoiceApp demo={DEMO_UTTERANCES} capabilities={{ serverStt: speech.serverSttAvailable(), serverTts: speech.serverTtsAvailable(), liveCourts: courtData.liveConfigured() }} />;
}
