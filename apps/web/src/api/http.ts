export type ApiErrorKind = "http" | "network" | "timeout" | "parse";

export type ApiRequestOptions = {
  timeoutMs?: number;
  signal?: AbortSignal;
};

export class ApiRequestError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly url: string;
  readonly method: string;
  readonly details?: unknown;

  constructor(input: {
    kind: ApiErrorKind;
    message: string;
    url: string;
    method: string;
    status?: number;
    details?: unknown;
  }) {
    super(input.message);
    this.name = "ApiRequestError";
    this.kind = input.kind;
    this.status = input.status;
    this.url = input.url;
    this.method = input.method;
    this.details = input.details;
  }
}

export async function postJson<T>(url: string, payload: unknown, options?: ApiRequestOptions): Promise<T> {
  return requestJson<T>(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    },
    options
  );
}

export async function patchJson<T>(url: string, payload: unknown, options?: ApiRequestOptions): Promise<T> {
  return requestJson<T>(
    url,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    },
    options
  );
}

export async function deleteJson<T>(url: string, payload: unknown, options?: ApiRequestOptions): Promise<T> {
  return requestJson<T>(
    url,
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    },
    options
  );
}

export async function getJson<T>(url: string, options?: ApiRequestOptions): Promise<T> {
  return requestJson<T>(url, undefined, options);
}

async function requestJson<T>(url: string, init?: RequestInit, options: ApiRequestOptions = {}): Promise<T> {
  const requestUrl = buildRequestUrl(url);
  const method = init?.method ?? "GET";
  const timeoutMs = options.timeoutMs ?? 30000;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort("timeout"), timeoutMs);
  const abortExternal = () => controller.abort(options.signal?.reason ?? "aborted");

  if (options.signal?.aborted) {
    abortExternal();
  } else {
    options.signal?.addEventListener("abort", abortExternal, { once: true });
  }

  try {
    const response = await fetch(requestUrl, {
      ...init,
      signal: controller.signal
    });
    const rawText = await response.text();
    const data = parseResponseBody(rawText, response.headers.get("content-type"), requestUrl, method);

    if (!response.ok) {
      throw new ApiRequestError({
        kind: "http",
        status: response.status,
        url: requestUrl,
        method,
        message: readErrorMessage(data, response.status),
        details: data
      });
    }

    return data as T;
  } catch (error) {
    if (error instanceof ApiRequestError) throw error;

    const aborted = error instanceof DOMException && error.name === "AbortError";
    const timeoutReason = controller.signal.reason === "timeout";
    if (aborted || controller.signal.aborted) {
      throw new ApiRequestError({
        kind: timeoutReason ? "timeout" : "network",
        url: requestUrl,
        method,
        message: timeoutReason ? "API 请求超时，请稍后重试。" : "API 请求已取消。"
      });
    }

    throw new ApiRequestError({
      kind: "network",
      url: requestUrl,
      method,
      message: error instanceof Error ? error.message : "API 网络请求失败。"
    });
  } finally {
    window.clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abortExternal);
  }
}

function buildRequestUrl(url: string) {
  if (/^https?:\/\//i.test(url)) return url;

  const apiBase = import.meta.env.VITE_API_BASE_URL?.trim();
  if (!apiBase) return url;

  return `${apiBase.replace(/\/+$/, "")}/${url.replace(/^\/+/, "")}`;
}

function parseResponseBody(rawText: string, contentType: string | null, url: string, method: string) {
  if (!rawText) return {};

  const mayBeJson = contentType?.includes("application/json") || rawText.trim().startsWith("{") || rawText.trim().startsWith("[");
  if (!mayBeJson) {
    return { message: rawText.slice(0, 500) };
  }

  try {
    return JSON.parse(rawText) as unknown;
  } catch (error) {
    throw new ApiRequestError({
      kind: "parse",
      url,
      method,
      message: "API 返回了无法解析的 JSON。",
      details: error instanceof Error ? error.message : String(error)
    });
  }
}

function readErrorMessage(data: unknown, status: number) {
  if (isRecord(data)) {
    if (typeof data.message === "string") return data.message;
    if (typeof data.error === "string") return data.error;
  }

  return `HTTP ${status}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
