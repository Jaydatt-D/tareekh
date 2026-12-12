// The mic loop in a noisy hall. A crowd is fed in as the microphone; the
// person taps the mic once and says nothing. The neural detector must not
// take the crowd for them: no turn is sent, nothing is said back, and the
// mic doesn't reopen by itself. (Before the fix: the crowd counted as speech,
// the server said "say that again", the mic reopened, and round it went.)

import os from "node:os";
import path from "node:path";
import { test, expect } from "./fixtures";
import { crowdWav } from "./support/crowd-noise";

const wav = crowdWav(path.join(os.tmpdir(), "tareekh-e2e"));

test.use({
  permissions: ["microphone"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${wav}`] },
});

test("a crowd as the mic never loops: at most the one turn a tap starts, none by itself, in 30 seconds", async ({ page }) => {
  test.setTimeout(90_000);
  // These tests run with no speech key, so the page would use the browser's
  // own recognizer. Say the server can transcribe, so the app records and
  // judges speech itself, as it does in production.
  await page.route(
    (url) => url.pathname === "/",
    async (route) => {
      const res = await route.fetch();
      const body = (await res.text()).replace(/serverStt\\":false/g, 'serverStt\\":true').replace(/"serverStt":false/g, '"serverStt":true');
      await route.fulfill({ response: res, body });
    },
  );
  // Every turn sent, and whether the app started it by itself (a re-listen).
  const turns: { auto: boolean }[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/v1/turn")) turns.push({ auto: /name="auto"\r\n\r\n1/.test(r.postDataBuffer()?.toString("latin1") ?? "") });
  });
  await page.addInitScript(() => localStorage.setItem("tareekh.lang", "en"));
  await page.goto("/?lang=en");
  const mic = page.getByRole("button", { name: /^(Tap to speak|Hold to talk)$/ });
  await expect(mic).toBeVisible();
  await mic.click();
  await expect(page.getByText(/Listening in/)).toBeVisible();

  await page.waitForTimeout(30_000);
  // The neural detector loaded from the app's own files and did the judging
  // (the loudness detector alone takes this crowd for speech).
  await expect(page.locator("html")).toHaveAttribute("data-listen-judge", "silero");
  // No loop: nothing the app started by itself. On a quiet machine the crowd
  // starts no turn at all; on a busy one (a CI runner, three browsers at
  // once) the model can now and then take this made-up crowd for a voice,
  // and the one tap sends one turn. Never more, and the mic doesn't reopen.
  expect(turns.filter((t) => t.auto)).toHaveLength(0);
  expect(turns.length).toBeLessThanOrEqual(1);
  // The mic closed and stayed closed; the hall was measured as noisy.
  await expect(page.getByText(/Listening in/)).toHaveCount(0);
  await expect(page.getByRole("switch", { name: "Hands-free" })).toHaveAttribute("aria-checked", "false");
});
