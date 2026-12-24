export type AdminFailure = { ok: false; code: string; details: Record<string, unknown> };
export type AdminResult<T> = { ok: true; data: T } | AdminFailure;

/** Sends a change to the API. FormData is sent as it is, everything else as JSON. */
export async function adminSend<T = unknown>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<AdminResult<T>> {
  const upload = body instanceof FormData;
  try {
    const response = await fetch(`/api/admin${path}`, {
      method,
      headers: body === undefined || upload ? undefined : { "Content-Type": "application/json" },
      body: upload ? body : body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(upload ? 120_000 : 20_000),
    });
    if (response.status === 204) return { ok: true, data: undefined as T };
    const answer = await response.json();
    if (response.ok) return { ok: true, data: answer };
    if (Array.isArray(answer.detail)) {
      const problems: { loc: (string | number)[] }[] = answer.detail;
      const fields = problems.map((problem) => problem.loc.slice(1).join("."));
      return { ok: false, code: "invalid", details: { fields } };
    }
    if (typeof answer.detail?.code === "string") {
      return { ok: false, code: answer.detail.code, details: answer.detail };
    }
  } catch {
    // no connection, a timeout, or an answer that is not JSON
  }
  return { ok: false, code: "network", details: {} };
}
