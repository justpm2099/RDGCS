import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ZodError } from "zod";

export function jsonError(
  c: Context,
  status: ContentfulStatusCode,
  code: string,
  message: string,
  details?: unknown
) {
  return c.json({ error: code, message, details }, status);
}

export function handleRouteError(c: Context, error: unknown) {
  if (error instanceof ZodError) {
    return jsonError(c, 400, "invalid_request", "Request payload is invalid.", error.flatten());
  }

  if (error instanceof NotFoundError) {
    return jsonError(c, 404, "not_found", error.message);
  }

  if (isHttpLikeError(error)) {
    return jsonError(c, error.statusCode, error.code, error.message, error.details);
  }

  console.error(error);
  return jsonError(c, 500, "internal_error", "Unexpected API error.");
}

export class NotFoundError extends Error {}

function isHttpLikeError(error: unknown): error is {
  statusCode: ContentfulStatusCode;
  code: string;
  message: string;
  details?: unknown;
} {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as Record<string, unknown>;
  return (
    typeof candidate.statusCode === "number" &&
    typeof candidate.code === "string" &&
    typeof candidate.message === "string"
  );
}
