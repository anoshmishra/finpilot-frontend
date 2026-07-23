let csrfToken: string | null = null;

export const apiBase = process.env.NEXT_PUBLIC_API_BASE || "";

function networkError(reason: unknown, action: string): Error {
  if (reason instanceof DOMException && reason.name === "AbortError") return new Error(`${action} was cancelled. Please try again.`);
  if (reason instanceof TypeError) return new Error(`Cannot reach the FinPilot API. Check that the backend is running on port 8000, then try again.`);
  return reason instanceof Error ? reason : new Error(`${action} could not be completed.`);
}

export async function csrf() {
  let response: Response;
  try {
    response = await fetch(`${apiBase}/api/v1/auth/csrf`, { credentials: "include", cache: "no-store" });
  } catch (reason) {
    throw networkError(reason, "Secure session setup");
  }
  if (!response.ok) throw new Error("Unable to establish a secure session");
  const body = await response.json().catch(() => null) as { csrf_token?: unknown } | null;
  if (!body || typeof body.csrf_token !== "string") throw new Error("The API returned an invalid security token. Refresh the page and try again.");
  const token = body.csrf_token;
  csrfToken = token;
  return token;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (method !== "GET" && method !== "HEAD") {
    headers.set("Content-Type", "application/json");
    const token = csrfToken ?? await csrf();
    headers.set("X-CSRF-Token", token);
  }
  let response: Response;
  try {
    response = await fetch(`${apiBase}${path}`, { ...init, headers, credentials: "include", cache: "no-store" });
  } catch (reason) {
    throw networkError(reason, "Request");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || "Request could not be completed");
  }
  if (response.status === 204) return undefined as T;
  try {
    return await response.json() as T;
  } catch {
    throw new Error("The API returned an unreadable response. Please try again.");
  }
}

export function setCsrf(token: string) {
  csrfToken = token;
}
