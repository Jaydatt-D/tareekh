// Shared plumbing for every API route: a request id on every response, the
// request context for logs, one JSON error envelope, access logging, and
// console authentication.

import crypto from "node:crypto";
import { config } from "@/platform/config";
import { AppError, errorBody, toAppError } from "@/platform/errors";
import { log, runWithContext } from "@/platform/logger";
import { clientIp, enforce, LIMITS } from "@/platform/rate-limit";

type Handler<C> = (req: Request, ctx: C, meta: { requestId: string }) => Promise<Response>;

export function newRequestId(): string {
  return crypto.randomUUID();
}

/** Wrap a route handler with request id, context, logging and error handling. */
export function route<C = unknown>(name: string, handler: Handler<C>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    const incoming = req.headers.get("x-request-id");
    const requestId = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : newRequestId();
    const started = Date.now();
    return runWithContext({ requestId }, async () => {
      let res: Response;
      try {
        res = await handler(req, ctx, { requestId });
      } catch (raw) {
        const err = toAppError(raw);
        const level = err.status >= 500 ? "error" : "warn";
        log[level]("request failed", {
          component: "http",
          route: name,
          code: err.code,
          status: err.status,
          err: err.cause instanceof Error ? err.cause : err,
        });
        res = Response.json(errorBody(err, requestId), { status: err.status });
      }
      res.headers.set("x-request-id", requestId);
      const ms = Date.now() - started;
      if (!name.startsWith("audio")) {
        log.debug("request", { component: "http", route: name, method: req.method, status: res.status, ms });
      }
      return res;
    });
  };
}

const COOKIE = "tareekh_console";

function token(password: string): string {
  return crypto.createHmac("sha256", password).update("tareekh-console-v1").digest("hex");
}

export function consoleLocked(): boolean {
  return Boolean(config.consolePassword);
}

export function consoleCookieValue(password: string): string | null {
  const expected = config.consolePassword;
  if (!expected) return null;
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return token(expected);
}

/**
 * A production server anyone can reach: a public address, or Vercel (where
 * PUBLIC_BASE_URL may be unset). A production build on localhost (Docker on
 * a laptop, the browser tests) is still a local demo.
 */
function publiclyServed(): boolean {
  if (!config.isProd) return false;
  if (process.env.VERCEL) return true;
  try {
    return !["localhost", "127.0.0.1", "[::1]"].includes(new URL(config.publicBaseUrl).hostname);
  } catch {
    return true;
  }
}

export function hasConsoleAccess(cookieHeader: string | null): boolean {
  const expected = config.consolePassword;
  // Demo mode (console open, with a banner in the UI) is for local runs only:
  // a public production server without CONSOLE_PASSWORD keeps the console
  // shut, since it shows people's conversations and can message them.
  if (!expected) return !publiclyServed();
  const match = cookieHeader?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`));
  if (!match) return false;
  const a = Buffer.from(match[1]);
  const b = Buffer.from(token(expected));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function requireConsole(req: Request): void {
  enforce(`console:${clientIp(req)}`, LIMITS.consolePerIp);
  if (!hasConsoleAccess(req.headers.get("cookie"))) throw new AppError("UNAUTHORIZED");
  // Demo mode (no password) is read-mostly: once real delivery is possible
  // (Twilio or a Telegram bot), actions that can message people require
  // CONSOLE_PASSWORD to be set.
  const realDelivery = Boolean((config.twilio.accountSid && config.twilio.authToken) || config.telegram.botToken);
  if (req.method !== "GET" && !config.consolePassword && realDelivery) {
    throw new AppError("UNAUTHORIZED", "Set CONSOLE_PASSWORD before using console actions with Twilio or Telegram configured.");
  }
}

export const CONSOLE_COOKIE = COOKIE;

/** Parse a JSON body with a zod-like schema, mapping failures to INVALID_INPUT. */
export async function readJson<T>(req: Request, parse: (v: unknown) => T): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new AppError("INVALID_INPUT", "Expected a JSON body.");
  }
  try {
    return parse(body);
  } catch (err) {
    throw new AppError("INVALID_INPUT", undefined, { cause: err });
  }
}
