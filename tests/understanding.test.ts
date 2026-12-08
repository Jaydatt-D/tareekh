// Regression floor for understanding natural wordings with no keys. The scores
// themselves come from `npm run eval`; this only stops them from slipping.

import { expect, it } from "vitest";
import { useMemoryDbForTests } from "@/platform/db";
import { understandByRules } from "@/core/nlu/rules";
import { evaluate, pct } from "../eval/run";

it("natural wordings in ten languages", { timeout: 120_000 }, async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_/.test(k)) delete process.env[k];
  await useMemoryDbForTests();
  const rows = await evaluate();
  expect(rows.filter((r) => r.split === "dev" && !r.ok).map((r) => `${r.lang} ${r.ask}: ${r.got}`)).toEqual([]);
  expect(pct(rows.filter((r) => r.split === "heldOut"))).toBeGreaterThanOrEqual(95);
});

it("names that look like question words still name a case", () => {
  for (const text of ["Jeet Singh versus Ajit Kumar, Patna", "आदेश कुमार बनाम सुरेश यादव गोरखपुर", "ਹੁਕਮ ਸਿੰਘ ਵਾਲਾ ਕੇਸ ਸੰਗਰੂਰ", "mere bhai ka case bata do, Purnia"]) {
    expect(understandByRules(text, "idle").intent, text).toBe("case_query");
  }
});
