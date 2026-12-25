export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

let refreshing: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (!refreshing) {
    refreshing = fetch("/api/v1/auth/refresh", { method: "POST", credentials: "same-origin" })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        setTimeout(() => (refreshing = null), 500);
      });
  }
  return refreshing;
}

interface Opts {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | undefined | null>;
  keepalive?: boolean;
}

export async function api<T>(path: string, opts: Opts = {}): Promise<T> {
  const url = new URL(`/api/v1${path}`, window.location.origin);
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  const run = () =>
    fetch(url.toString(), {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      credentials: "same-origin",
      keepalive: opts.keepalive,
      headers: opts.body ? { "Content-Type": "application/json" } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  let res = await run();
  if (res.status === 401 && !path.startsWith("/auth/")) {
    if (await tryRefresh()) res = await run();
  }
  if (!res.ok) {
    let code = "HTTP_ERROR";
    let message = "خطای ارتباط با سرور";
    let details: Record<string, unknown> | undefined;
    try {
      const j = await res.json();
      code = j.error?.code ?? code;
      message = j.error?.message ?? message;
      details = j.error?.details;
    } catch {
      /* پاسخ غیر JSON */
    }
    throw new ApiClientError(res.status, code, message, details);
  }
  return (await res.json()) as T;
}

export function errMessage(e: unknown): string {
  return e instanceof Error ? e.message : "خطای ناشناخته";
}
