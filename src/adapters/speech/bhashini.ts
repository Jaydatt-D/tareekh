// Bhashini (Government of India, MeitY): free speech recognition and speech
// synthesis for Indian languages, served by AI4Bharat models.
// https://bhashini.gitbook.io/bhashini-apis
//
// Two calls, as the docs describe:
//   1. Config  POST meity-auth.ulcacontrib.org/.../getModelsPipeline
//              headers userID + ulcaApiKey (from the Bhashini "My Profile" page)
//              → which serviceId handles this task in this language, plus the
//                compute URL and an inference key.
//   2. Compute POST {callbackUrl} with the inference key header
//              ASR: base64 WAV in  → pipelineResponse[0].output[0].source
//              TTS: text in        → pipelineResponse[0].audio[0].audioContent (base64 WAV)
//
// Config answers are cached per task and language for six hours. A language
// the pipeline does not serve returns null, so the ladder tries the next one.

import { config } from "@/platform/config";
import { withTimeout } from "@/adapters/abort";
import { log } from "@/platform/logger";
import type { Lang } from "@/core/domain/types";
import type { AudioInput, SttProvider, SttResult, TtsAudio, TtsProvider } from "@/ports";

const CONFIG_URL = "https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline";
const TTL_MS = 6 * 60 * 60 * 1000;

type Task = "asr" | "tts";
type Endpoint = { serviceId: string; url: string; header: { name: string; value: string } };

const cache = new Map<string, { at: number; endpoint: Endpoint | null }>();

export function bhashiniConfigured(): boolean {
  return Boolean(config.bhashini.userId && config.bhashini.apiKey);
}

/** For tests: forget cached config answers. */
export function resetBhashiniCache(): void {
  cache.clear();
}

async function failOnHttp(res: Response, step: string): Promise<never> {
  const body = (await res.text().catch(() => "")).slice(0, 200);
  throw new Error(`bhashini ${step} HTTP ${res.status}: ${body}`);
}

type ConfigResponse = {
  pipelineResponseConfig?: { taskType?: string; config?: { serviceId?: string; language?: { sourceLanguage?: string } }[] }[];
  pipelineInferenceAPIEndPoint?: { callbackUrl?: string; inferenceApiKey?: { name?: string; value?: string } };
};

async function endpointFor(task: Task, lang: Lang, signal?: AbortSignal): Promise<Endpoint | null> {
  const key = `${task}:${lang}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.endpoint;

  const res = await fetch(CONFIG_URL, {
    method: "POST",
    headers: { userID: config.bhashini.userId!, ulcaApiKey: config.bhashini.apiKey!, "Content-Type": "application/json" },
    body: JSON.stringify({
      pipelineTasks: [{ taskType: task, config: { language: { sourceLanguage: lang } } }],
      pipelineRequestConfig: { pipelineId: config.bhashini.pipelineId },
    }),
    signal: withTimeout(10_000, signal),
  });
  if (!res.ok) await failOnHttp(res, "config");
  const json = (await res.json()) as ConfigResponse;
  const options = json.pipelineResponseConfig?.find((c) => c.taskType === task)?.config ?? [];
  const serviceId = (options.find((o) => o.language?.sourceLanguage === lang) ?? options[0])?.serviceId;
  const api = json.pipelineInferenceAPIEndPoint;
  const endpoint =
    serviceId && api?.callbackUrl && api.inferenceApiKey?.value
      ? { serviceId, url: api.callbackUrl, header: { name: api.inferenceApiKey.name || "Authorization", value: api.inferenceApiKey.value } }
      : null;
  if (!endpoint) log.info("bhashini has no service for this language", { component: "bhashini", task, lang });
  cache.set(key, { at: Date.now(), endpoint });
  return endpoint;
}

type ComputeResponse = { pipelineResponse?: { output?: { source?: string }[] | null; audio?: { audioContent?: string | null }[] | null }[] };

async function compute(endpoint: Endpoint, body: unknown, signal?: AbortSignal): Promise<ComputeResponse> {
  const res = await fetch(endpoint.url, {
    method: "POST",
    headers: { [endpoint.header.name]: endpoint.header.value, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: withTimeout(20_000, signal),
  });
  if (!res.ok) await failOnHttp(res, "compute");
  return (await res.json()) as ComputeResponse;
}

export const bhashiniStt: SttProvider = {
  id: "bhashini",
  async transcribe(audio: AudioInput, opts): Promise<SttResult | null> {
    // Bhashini needs WAV and a language. Before the person's language is known,
    // Hindi is the likeliest guess; later turns use the detected language.
    if (!bhashiniConfigured() || !audio.wav16k) return null;
    const lang = opts.lang ?? "hi";
    const endpoint = await endpointFor("asr", lang, opts.signal);
    if (!endpoint) return null;
    const json = await compute(endpoint, {
      pipelineTasks: [{ taskType: "asr", config: { language: { sourceLanguage: lang }, serviceId: endpoint.serviceId, audioFormat: "wav", samplingRate: 16000 } }],
      inputData: { audio: [{ audioContent: audio.wav16k.toString("base64") }] },
    }, opts.signal);
    const text = (json.pipelineResponse?.[0]?.output?.[0]?.source ?? "").trim();
    return text.replace(/[^\p{L}\p{N}\p{M}]/gu, "").length < 2 ? null : { text, lang };
  },
};

export const bhashiniTts: TtsProvider = {
  id: "bhashini",
  async synthesize(text: string, lang: Lang, signal?: AbortSignal): Promise<TtsAudio | null> {
    if (!bhashiniConfigured()) return null;
    const endpoint = await endpointFor("tts", lang, signal);
    if (!endpoint) return null;
    const json = await compute(endpoint, {
      pipelineTasks: [{ taskType: "tts", config: { language: { sourceLanguage: lang }, serviceId: endpoint.serviceId, gender: config.bhashini.ttsGender } }],
      inputData: { input: [{ source: text.slice(0, 2000) }] },
    }, signal);
    const b64 = json.pipelineResponse?.[0]?.audio?.[0]?.audioContent;
    return b64 ? { data: Buffer.from(b64, "base64"), mimeType: "audio/wav" } : null;
  },
};
