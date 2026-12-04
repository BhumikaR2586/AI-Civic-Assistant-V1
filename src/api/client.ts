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
  meta: () => request<T.MetaResponse>("/api/v1/meta"),
  sources: () => request<T.SourcesResponse>("/api/v1/sources"),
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
  askStream: async (
    b: T.AskRequest,
    onDelta: (delta: string) => void,
  ): Promise<T.AskResponse> => {
    let res: Response;
    try {
      res = await fetch(`${BASE}/api/v1/ask/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(b),
      });
    } catch {
      throw new ApiError("network_error", "Could not reach the server.", 0, null);
    }
    if (!res.ok || !res.body) {
      return post<T.AskResponse>("/api/v1/ask", b);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalMeta: T.AskResponse | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        let ev = "message";
        let dataLine = "";
        for (const line of frame.split("\n")) {
          if (line.startsWith("event:")) ev = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
        }
        if (!dataLine) continue;
        if (ev === "chunk") {
          const parsed = JSON.parse(dataLine) as { delta?: string };
          if (parsed.delta) onDelta(parsed.delta);
        } else if (ev === "meta") {
          finalMeta = JSON.parse(dataLine) as T.AskResponse;
        }
      }
    }
    if (!finalMeta) {
      throw new ApiError("stream_incomplete", "Stream ended unexpectedly.", 500, null);
    }
    return finalMeta;
  },
  askHistory: (sessionId: string) =>
    request<{ session_id: string; language: T.Language; messages: Array<{ id: number; role: string; content: string; intent: string | null; topic_id: string | null; created_at: string }> }>(
      `/api/v1/ask/history/${encodeURIComponent(sessionId)}`,
    ),
  analyze: (b: T.AnalyzeRequest) => post<T.AnalyzeResponse>("/api/v1/complaints/analyze", b),
  draft: (b: T.DraftRequest) => post<T.DraftResponse>("/api/v1/complaints/draft", b),
  submitComplaint: (b: T.ComplaintCreateRequest) => post<T.ComplaintOut>("/api/v1/complaints", b),
  nearbyComplaints: (params: { lat: number; lng: number; topic_id?: string; q?: string; radius_m?: number }) =>
    request<T.NearbyComplaintsResponse>(
      `/api/v1/complaints/nearby${qs({
        lat: String(params.lat),
        lng: String(params.lng),
        topic_id: params.topic_id,
        q: params.q,
        radius_m: params.radius_m ? String(params.radius_m) : undefined,
      })}`,
    ),
  upvoteComplaint: (id: number) => {
    let clientId = "";
    try {
      const key = "mca.support_client_id";
      clientId = localStorage.getItem(key) || "";
      if (!clientId) {
        clientId =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem(key, clientId);
      }
    } catch {
      /* noop */
    }
    return request<T.ComplaintOut>(`/api/v1/complaints/${id}/upvote`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(clientId ? { "X-Support-Client": clientId } : {}),
      },
      body: JSON.stringify({}),
    });
  },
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
    overdue_only?: boolean;
    needs_review?: boolean;
    q?: string;
  } = {}) =>
    request<T.ComplaintListResponse>(
      `/api/v1/officer/complaints${qs({
        ...filters,
        overdue_only: filters.overdue_only ? "true" : undefined,
        needs_review: filters.needs_review ? "true" : undefined,
      })}`,
      undefined,
      true,
    ),
  officerMapPins: (filters: {
    status?: string;
    priority?: string;
    department_id?: string;
    overdue_only?: boolean;
  } = {}) =>
    request<T.ComplaintMapResponse>(
      `/api/v1/officer/complaints/map${qs({
        ...filters,
        overdue_only: filters.overdue_only ? "true" : undefined,
      })}`,
      undefined,
      true,
    ),
  officerExportCsv: async (filters: {
    status?: string;
    priority?: string;
    department_id?: string;
    overdue_only?: boolean;
    q?: string;
  } = {}): Promise<Blob> => {
    const token = getAuthToken();
    const res = await fetch(
      `${BASE}/api/v1/officer/complaints/export.csv${qs({
        ...filters,
        overdue_only: filters.overdue_only ? "true" : undefined,
      })}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    );
    if (!res.ok) throw new ApiError("export_failed", "Could not export CSV.", res.status, null);
    return res.blob();
  },
  officerComplaint: (id: number) =>
    request<T.ComplaintOut>(`/api/v1/officer/complaints/${id}`, undefined, true),
  officerUpdateComplaint: (id: number, body: T.OfficerUpdateRequest) =>
    patch<T.ComplaintOut>(`/api/v1/officer/complaints/${id}`, body, true),
  officerLinkDuplicate: (id: number, masterComplaintId: number) =>
    request<T.ComplaintOut>(
      `/api/v1/officer/complaints/${id}/link-duplicate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ master_complaint_id: masterComplaintId }),
      },
      true,
    ),
  officerUnlinkDuplicate: (id: number) =>
    request<T.ComplaintOut>(`/api/v1/officer/complaints/${id}/link-duplicate`, { method: "DELETE" }, true),
  officerAnalytics: (params: { department_id?: string; include_hotspots?: boolean } = {}) =>
    request<T.OfficerAnalyticsResponse>(
      `/api/v1/officer/analytics${qs({
        department_id: params.department_id,
        include_hotspots: params.include_hotspots === false ? "false" : undefined,
      })}`,
      undefined,
      true,
    ),
  officerCheckSources: () =>
    post<T.SourceCheckItem[]>("/api/v1/officer/sources/check", {}, true),
};

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    return e.code === "network_error"
      ? "Cannot reach the server. Is the backend running?"
      : e.message;
  }
  return "Something went wrong.";
}