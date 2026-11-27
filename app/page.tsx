import VoiceApp from "./components/VoiceApp";
import { DEMO_UTTERANCES } from "@/lib/sampleCases";

export default function Home() {
  return <VoiceApp demo={DEMO_UTTERANCES} />;
}
