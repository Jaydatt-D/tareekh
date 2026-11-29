import { test as base, expect } from "@playwright/test";

/** Headless Chromium has no voices: make every spoken reply "finish" at once. */
export const test = base.extend({
  page: async ({ page }, provide) => {
    await page.addInitScript(() => {
      const synth = window.speechSynthesis;
      if (synth) {
        synth.speak = (u: SpeechSynthesisUtterance) => {
          setTimeout(() => u.onend?.(new Event("end") as SpeechSynthesisEvent), 20);
        };
      }
    });
    await provide(page);
  },
});

export { expect };
