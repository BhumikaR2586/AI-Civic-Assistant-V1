import type * as T from "./types";

const BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public requestId: string | null,
  ) {
    super(message);
  }
}

const TOKEN_KEY = "mca.officer_token";

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* noop */
  }
}

async function request<Res>(path: string, init?: RequestInit, auth = false): Promise<Res> {
  const headers = new Headers(init?.headers);
  if (auth) {
    const token = getAuthToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError("network_error", "Could not reach the server.", 0, null);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = (data as T.ApiErrorBody | null)?.error;
    throw new ApiError(
      e?.code ?? "http_error",
      e?.message ?? "Request failed.",
      res.status,
      e?.request_id ?? null,
    );
  }
  return data as Res;
}

const post = <Res>(path: string, body: unknown, auth = false) =>
  request<Res>(
    path,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    auth,
  );

const patch = <Res>(path: string, body: unknown, auth = false) =>
  request<Res>(
    path,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    auth,
  );

function qs(params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v) sp.set(k, v);
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const api = {
  topics: (lang?: T.Language) =>
    request<T.TopicsResponse>(`/api/v1/topics${lang ? `?lang=${lang}` : ""}`),
  services: (filters: {
    lang?: T.Language;
    jurisdiction?: "bmc" | "maharashtra" | "central";
    topic?: string;
    q?: string;
  } = {}) => request<T.ServicesResponse>(`/api/v1/services${qs(filters)}`),
  service: (id: string, lang?: T.Language) =>
    request<T.ServiceInfo>(`/api/v1/services/${encodeURIComponent(id)}${qs({ lang })}`),
  ask: (b: T.AskRequest) => post<T.AskResponse>("/api/v1/ask", b),
  askHistory: (sessionId: string) =>
    request<{ session_id: string; language: T.Language; messages: Array<{ id: number; role: string; content: string; intent: string | null; topic_id: string | null; created_at: string }> }>(
      `/api/v1/ask/history/${encodeURIComponent(sessionId)}`,
    ),
  analyze: (b: T.AnalyzeRequest) => post<T.AnalyzeResponse>("/api/v1/complaints/analyze", b),
  draft: (b: T.DraftRequest) => post<T.DraftResponse>("/api/v1/complaints/draft", b),
  submitComplaint: (b: T.ComplaintCreateRequest) => post<T.ComplaintOut>("/api/v1/complaints", b),
  trackComplaint: (ref: string) =>
    request<T.ComplaintOut>(`/api/v1/complaints/track/${encodeURIComponent(ref)}`),
  departments: () => request<T.DepartmentOut[]>("/api/v1/complaints/departments"),
  feedback: (b: { rating: "up" | "down"; request_id?: string; comment?: string }) =>
    post<{ ok: boolean }>("/api/v1/feedback", b),

  login: (email: string, password: string) =>
    post<T.TokenResponse>("/api/v1/auth/login", { email, password }),
  me: () => request<T.UserOut>("/api/v1/auth/me", undefined, true),

  officerStats: (departmentId?: string) =>
    request<T.OfficerStatsResponse>(
      `/api/v1/officer/stats${qs({ department_id: departmentId })}`,
      undefined,
      true,
    ),
  officerList: (departmentId?: string) =>
    request<T.OfficerSummaryOut[]>(
      `/api/v1/officer/officers${qs({ department_id: departmentId })}`,
      undefined,
      true,
    ),
  officerComplaints: (filters: {
    status?: string;
    priority?: string;
    ward?: string;
    department_id?: string;
    q?: string;
  } = {}) =>
    request<T.ComplaintListResponse>(
      `/api/v1/officer/complaints${qs(filters)}`,
      undefined,
      true,
    ),
  officerMapPins: (filters: {
    status?: string;
    priority?: string;
    department_id?: string;
  } = {}) =>
    request<T.ComplaintMapResponse>(
      `/api/v1/officer/complaints/map${qs(filters)}`,
      undefined,
      true,
    ),
  officerComplaint: (id: number) =>
    request<T.ComplaintOut>(`/api/v1/officer/complaints/${id}`, undefined, true),
  officerUpdateComplaint: (id: number, body: T.OfficerUpdateRequest) =>
    patch<T.ComplaintOut>(`/api/v1/officer/complaints/${id}`, body, true),
};

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    return e.code === "network_error"
      ? "Cannot reach the server. Is the backend running?"
      : e.message;
  }
  return "Something went wrong.";
}