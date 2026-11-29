// Contract tests for outside services: the exact request each adapter sends
// and how it reads the reply, with the network mocked. These pin the shapes
// from each vendor's docs, so a refactor cannot silently break a payload.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reloadConfig } from "@/platform/config";
import { bhashiniStt, bhashiniTts, resetBhashiniCache } from "@/adapters/speech/bhashini";

type Call = { url: string; init: RequestInit };

function mockFetch(responses: ((call: Call) => unknown)[]) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string | URL, init: RequestInit = {}) => {
    const call = { url: String(url), init };
    calls.push(call);
    const next = responses.shift();
    if (!next) throw new Error(`unexpected fetch ${url}`);
    const body = next(call);
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fn);
  return calls;
}

const configReply = (task: string, lang: string) => ({
  pipelineResponseConfig: [{ taskType: task, config: [{ serviceId: `svc-${task}-${lang}`, language: { sourceLanguage: lang } }] }],
  pipelineInferenceAPIEndPoint: { callbackUrl: "https://dhruva.example/pipeline", inferenceApiKey: { name: "Authorization", value: "inference-key" } },
});

// 0.5 s of 16 kHz mono silence behind a WAV header is enough for the adapter.
const wav = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(16_040)]);

describe("Bhashini adapter", () => {
  beforeEach(() => {
    process.env.BHASHINI_USER_ID = "user-1";
    process.env.BHASHINI_API_KEY = "ulca-1";
    reloadConfig();
    resetBhashiniCache();
  });
  afterEach(() => {
    delete process.env.BHASHINI_USER_ID;
    delete process.env.BHASHINI_API_KEY;
    reloadConfig();
    vi.unstubAllGlobals();
  });

  it("speech to text: config call, then compute call with the inference key", async () => {
    const calls = mockFetch([() => configReply("asr", "te"), () => ({ pipelineResponse: [{ output: [{ source: "నా కేసు హైదరాబాద్" }] }] })]);
    const result = await bhashiniStt.transcribe({ data: wav, mimeType: "audio/wav", wav16k: wav }, { lang: "te", keywords: [] });
    expect(result).toEqual({ text: "నా కేసు హైదరాబాద్", lang: "te" });

    const [cfg, run] = calls;
    expect(cfg.url).toBe("https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline");
    expect(cfg.init.headers).toMatchObject({ userID: "user-1", ulcaApiKey: "ulca-1" });
    expect(JSON.parse(String(cfg.init.body))).toEqual({
      pipelineTasks: [{ taskType: "asr", config: { language: { sourceLanguage: "te" } } }],
      pipelineRequestConfig: { pipelineId: "64392f96daac500b55c543cd" },
    });
    expect(run.url).toBe("https://dhruva.example/pipeline");
    expect(run.init.headers).toMatchObject({ Authorization: "inference-key" });
    const body = JSON.parse(String(run.init.body));
    expect(body.pipelineTasks[0].config).toEqual({ language: { sourceLanguage: "te" }, serviceId: "svc-asr-te", audioFormat: "wav", samplingRate: 16000 });
    expect(body.inputData.audio[0].audioContent).toBe(wav.toString("base64"));
  });

  it("reuses the config answer for the same language", async () => {
    const calls = mockFetch([
      () => configReply("asr", "hi"),
      () => ({ pipelineResponse: [{ output: [{ source: "पहली बार" }] }] }),
      () => ({ pipelineResponse: [{ output: [{ source: "दूसरी बार" }] }] }),
    ]);
    await bhashiniStt.transcribe({ data: wav, mimeType: "audio/wav", wav16k: wav }, { lang: "hi", keywords: [] });
    const second = await bhashiniStt.transcribe({ data: wav, mimeType: "audio/wav", wav16k: wav }, { lang: "hi", keywords: [] });
    expect(second?.text).toBe("दूसरी बार");
    expect(calls.length).toBe(3);
  });

  it("text to speech returns WAV from audioContent", async () => {
    const audio = Buffer.from("RIFF....WAVEfmt ");
    const calls = mockFetch([() => configReply("tts", "pa"), () => ({ pipelineResponse: [{ audio: [{ audioContent: audio.toString("base64") }] }] })]);
    const result = await bhashiniTts.synthesize("ਤੁਹਾਡੀ ਅਗਲੀ ਤਾਰੀਖ਼", "pa");
    expect(result?.mimeType).toBe("audio/wav");
    expect(result?.data.equals(audio)).toBe(true);
    const body = JSON.parse(String(calls[1].init.body));
    expect(body.pipelineTasks[0].config).toEqual({ language: { sourceLanguage: "pa" }, serviceId: "svc-tts-pa", gender: "female" });
    expect(body.inputData.input[0].source).toBe("ਤੁਹਾਡੀ ਅਗਲੀ ਤਾਰੀਖ਼");
  });

  it("a language the pipeline does not serve returns null so the next provider runs", async () => {
    mockFetch([() => ({ pipelineResponseConfig: [], pipelineInferenceAPIEndPoint: {} })]);
    expect(await bhashiniTts.synthesize("hello", "en")).toBeNull();
  });

  it("an HTTP error throws, so the ladder counts a failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    await expect(bhashiniTts.synthesize("नमस्ते", "hi")).rejects.toThrow(/bhashini config HTTP 503/);
  });

  it("does nothing without keys", async () => {
    delete process.env.BHASHINI_USER_ID;
    reloadConfig();
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(await bhashiniTts.synthesize("नमस्ते", "hi")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
