// Copies the in-browser speech detector (Silero VAD and the onnxruntime it
// runs on) into public/vad, so the app serves it itself: no CDN, works in
// `docker compose up` and on Vercel alike. Runs before `next build` and
// `next dev`. If a file is missing the app still works: listening falls back
// to the loudness detector.

import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "vad");
const files = [
  ["node_modules/@ricky0123/vad-web/dist/bundle.min.js", "vad.bundle.min.js"],
  ["node_modules/@ricky0123/vad-web/dist/vad.worklet.bundle.min.js", "vad.worklet.bundle.min.js"],
  ["node_modules/@ricky0123/vad-web/dist/silero_vad_v5.onnx", "silero_vad_v5.onnx"],
  ["node_modules/onnxruntime-web/dist/ort.wasm.min.js", "ort.wasm.min.js"],
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.wasm"],
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.mjs"],
];

mkdirSync(out, { recursive: true });
let copied = 0;
for (const [from, to] of files) {
  const src = join(root, from);
  if (!existsSync(src)) {
    console.warn(`vad: ${from} not found; listening will use the loudness detector`);
    continue;
  }
  copyFileSync(src, join(out, to));
  copied++;
}
console.log(`vad: ${copied} of ${files.length} files in public/vad`);
