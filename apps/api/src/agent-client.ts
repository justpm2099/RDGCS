import {
  ContentTypeSchema,
  type ContentType,
  type IntentAnalysis,
  IntentAnalysisSchema
} from "@rdgcs/core";

export async function analyzeIntentWithWorker(input: {
  rawInput: string;
  contentType?: ContentType;
}): Promise<IntentAnalysis> {
  const baseUrl = process.env.AGENT_WORKER_URL ?? "http://localhost:21110";
  const timeoutMs = readTimeoutMs();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;

  try {
    response = await fetch(`${baseUrl}/intent/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        raw_input: input.rawInput,
        content_type: input.contentType ? ContentTypeSchema.parse(input.contentType) : undefined
      }),
      signal: controller.signal
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw new Error(`agent_worker_timeout:${Math.round(timeoutMs / 1000)}s`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`agent_worker_error:${response.status}:${detail}`);
  }

  const payload = await response.json();
  return IntentAnalysisSchema.parse(payload);
}

function readTimeoutMs() {
  const value = Number(process.env.AI_INTENT_TIMEOUT_SECONDS || 25);
  return Number.isFinite(value) && value > 0 ? value * 1000 : 25_000;
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}
