// One error type for the whole app. Every failure that can reach a user has a
// stable code, an HTTP status, and a message the UI can show and speak.
// Unknown errors become INTERNAL and are logged with their cause; the user
// only ever sees the friendly message and a request id to quote.

export type ErrorCode =
  | "INVALID_INPUT"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA"
  | "RATE_LIMITED"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "CASE_NOT_FOUND"
  | "CASE_SOURCE_UNAVAILABLE"
  | "STT_FAILED"
  | "AUDIO_DECODE_FAILED"
  | "PROVIDER_UNAVAILABLE"
  | "KEY_NOT_SET"
  | "INTERNAL";

const STATUS: Record<ErrorCode, number> = {
  INVALID_INPUT: 400,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA: 415,
  RATE_LIMITED: 429,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  CASE_NOT_FOUND: 404,
  CASE_SOURCE_UNAVAILABLE: 503,
  STT_FAILED: 502,
  AUDIO_DECODE_FAILED: 422,
  PROVIDER_UNAVAILABLE: 503,
  KEY_NOT_SET: 501,
  INTERNAL: 500,
};

/** Plain-English messages for API clients; spoken, localized versions live in core/i18n. */
const MESSAGES: Record<ErrorCode, string> = {
  INVALID_INPUT: "Some of the information sent was not valid.",
  PAYLOAD_TOO_LARGE: "That recording or photo is too large. Please keep voice notes under 30 seconds.",
  UNSUPPORTED_MEDIA: "That file type is not supported.",
  RATE_LIMITED: "Too many requests. Please wait a moment and try again.",
  UNAUTHORIZED: "Please sign in to the console.",
  NOT_FOUND: "Not found.",
  CASE_NOT_FOUND: "That case could not be found.",
  CASE_SOURCE_UNAVAILABLE: "Court records are not reachable right now.",
  STT_FAILED: "The voice could not be understood. Please try again.",
  AUDIO_DECODE_FAILED: "The recording could not be read. Please try again.",
  PROVIDER_UNAVAILABLE: "A service Tareekh depends on is not available right now.",
  KEY_NOT_SET: "This feature needs an API key that is not set.",
  INTERNAL: "Something went wrong on our side. Please try again.",
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;
  readonly expose: boolean;

  constructor(code: ErrorCode, message?: string, opts: { cause?: unknown; details?: Record<string, unknown> } = {}) {
    super(message ?? MESSAGES[code], { cause: opts.cause });
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code];
    this.details = opts.details;
    this.expose = code !== "INTERNAL";
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}

export function toAppError(err: unknown): AppError {
  if (isAppError(err)) return err;
  return new AppError("INTERNAL", undefined, { cause: err });
}

export type ErrorEnvelope = {
  error: { code: ErrorCode; message: string; requestId?: string; details?: Record<string, unknown> };
};

export function errorBody(err: AppError, requestId?: string): ErrorEnvelope {
  return {
    error: {
      code: err.code,
      message: err.expose ? err.message : MESSAGES.INTERNAL,
      ...(requestId ? { requestId } : {}),
      ...(err.expose && err.details ? { details: err.details } : {}),
    },
  };
}
