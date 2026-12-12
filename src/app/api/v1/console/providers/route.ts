import { z } from "zod";
import { AppError } from "@/platform/errors";
import { requireConsole, route } from "@/platform/http";
import { canSwitchOff, type Capability } from "@/platform/registry";
import { log } from "@/platform/logger";
import { providerSwitches } from "@/platform/repositories/provider-switches";
import "@/adapters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  capability: z.enum(["stt", "tts", "llm", "courts", "messaging"]),
  id: z.string().min(1).max(40),
  on: z.boolean(),
});

/** Switch a paid rung off (or back on), so the next rung answers: shows a fallback live. */
export const POST = route("console.providers", async (req) => {
  requireConsole(req);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new AppError("INVALID_INPUT");
  const { capability, id, on } = body.data;
  if (!canSwitchOff(capability as Capability, id)) throw new AppError("INVALID_INPUT", "This one is the free floor; it can't be switched off.");
  await providerSwitches.set(capability as Capability, id, on);
  log.info(on ? "provider switched back on" : "provider switched off", { component: "console", capability, provider: id });
  return Response.json({ capability, id, on });
});
