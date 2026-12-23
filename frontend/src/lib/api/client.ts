import type { ProblemDetail } from "@/lib/types";

/**
 * Same-origin ("") in production container; override with NEXT_PUBLIC_API_BASE_URL
 * (e.g. http://localhost:8080) only when running `next dev` separately on :3000.
 */
export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "";

export class ApiError extends Error {
  readonly status: number;
  readonly problem: ProblemDetail;
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    problem: ProblemDetail,
    retryAfterSeconds?: number,
  ) {
    super(problem.detail || problem.title || `Request failed (${status})`);
    this.name = "ApiError";
    this.status = status;
    this.problem = problem;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  skipAuthRedirect?: boolean;
};

function parseRetryAfter(header: string | null): number | undefined {
  if (header == null || header.trim() === "") return undefined;
  const asInt = Number.parseInt(header.trim(), 10);
  if (!Number.isNaN(asInt) && asInt >= 0) return asInt;
  return undefined;
}

async function parseError(res: Response): Promise<ApiError> {
  let problem: ProblemDetail = {
    title: res.statusText || "Error",
    status: res.status,
  };
  try {
    const json = (await res.json()) as ProblemDetail;
    problem = { ...problem, ...json };
  } catch {
    // non-JSON body
  }
  if (!problem.detail) {
    problem.detail = problem.title || `HTTP ${res.status}`;
  }
  const retryAfterSeconds = parseRetryAfter(res.headers.get("Retry-After"));
  return new ApiError(res.status, problem, retryAfterSeconds);
}

/** Browser API helper backed by the HttpOnly pw_session cookie. */
export async function apiFetch<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = "GET", body, skipAuthRedirect = false } = options;
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    credentials: "include",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401) {
    if (
      !skipAuthRedirect &&
      typeof window !== "undefined" &&
      !window.location.pathname.startsWith("/login") &&
      !window.location.pathname.startsWith("/register")
    ) {
      const target = `${window.location.pathname}${window.location.search}`;
      window.location.href = `/login?next=${encodeURIComponent(target)}`;
    }
    throw await parseError(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  if (!res.ok) {
    throw await parseError(res);
  }

  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}
