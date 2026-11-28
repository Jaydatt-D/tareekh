import VoiceApp from "@/components/voice/voice-app";
import { DEMO_UTTERANCES } from "@/server/data/sample-cases";

export default function Home() {
  return <VoiceApp demo={DEMO_UTTERANCES} />;
}
