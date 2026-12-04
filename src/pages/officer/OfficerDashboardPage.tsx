import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, errorMessage, getAuthToken, setAuthToken } from "@/api/client";
import type {
  ComplaintMapPin,
  ComplaintOut,
  DepartmentOut,
  OfficerAnalyticsResponse,
  OfficerStatsResponse,
  SourceCheckItem,
  UserOut,
} from "@/api/types";
import { ComplaintsMapView } from "@/components/map/ComplaintsMapView";
import { PRIORITY_BADGE, STATUS_COLORS } from "@/components/map/mapIcons";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

type ViewMode = "split" | "map" | "list";

export function OfficerDashboardPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<UserOut | null>(null);
  const [departments, setDepartments] = useState<DepartmentOut[]>([]);
  const [adminDeptFilter, setAdminDeptFilter] = useState<string>("");

  const [stats, setStats] = useState<OfficerStatsResponse | null>(null);
  const [analytics, setAnalytics] = useState<OfficerAnalyticsResponse | null>(null);
  const [showAnalytics, setShowAnalytics] = useState(true);
  const [complaints, setComplaints] = useState<ComplaintOut[]>([]);
  const [pins, setPins] = useState<ComplaintMapPin[]>([]);

  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [needsReviewOnly, setNeedsReviewOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [checkingSources, setCheckingSources] = useState(false);
  const [sourceChecks, setSourceChecks] = useState<SourceCheckItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getAuthToken()) {
      navigate("/officer/login", { replace: true });
      return;
    }
    api
      .me()
      .then((u) => {
        setUser(u);
        if (u.role === "admin") {
          api.departments().then(setDepartments).catch(() => setDepartments([]));
        }
      })
      .catch(() => {
        setAuthToken(null);
        navigate("/officer/login", { replace: true });
      });
  }, [navigate]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    const deptParam = user.role === "admin" && adminDeptFilter ? adminDeptFilter : undefined;
    try {
      const [s, c, m, a] = await Promise.all([
        api.officerStats(deptParam),
        api.officerComplaints({
          status: statusFilter || undefined,
          priority: priorityFilter || undefined,
          department_id: deptParam,
          overdue_only: overdueOnly,
          needs_review: needsReviewOnly,
          q: search.trim() || undefined,
        }),
        api.officerMapPins({
          status: statusFilter || undefined,
          priority: priorityFilter || undefined,
          department_id: deptParam,
          overdue_only: overdueOnly,
        }),
        api.officerAnalytics({ department_id: deptParam, include_hotspots: true }),
      ]);
      setStats(s);
      setComplaints(c.complaints);
      setPins(m.pins);
      setAnalytics(a);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user, adminDeptFilter, statusFilter, priorityFilter, overdueOnly, needsReviewOnly, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function signOut() {
    setAuthToken(null);
    navigate("/officer/login", { replace: true });
  }

  async function exportCsv() {
    if (!user || exporting) return;
    setExporting(true);
    try {
      const deptParam = user.role === "admin" && adminDeptFilter ? adminDeptFilter : undefined;
      const blob = await api.officerExportCsv({
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        department_id: deptParam,
        overdue_only: overdueOnly,
        q: search.trim() || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "department_complaints.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setExporting(false);
    }
  }

  if (!user) return null;

  async function runSourceCheck() {
    if (checkingSources) return;
    setCheckingSources(true);
    try {
      setSourceChecks(await api.officerCheckSources());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setCheckingSources(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary-700">
            {stats?.department_name ?? user.department_name ?? "All Departments (Admin)"}
          </p>
          <h1 className="text-2xl font-semibold text-slate-900">Officer Complaint Workbench</h1>
          <p className="text-sm text-slate-600">
            Signed in as <span className="font-medium text-slate-800">{user.full_name}</span>
            {user.ward ? ` · Ward ${user.ward}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowAnalytics((v) => !v)}
          >
            {showAnalytics ? "Hide Analytics" : "Show Analytics"}
          </Button>
          <Button type="button" variant="secondary" size="sm" loading={checkingSources} onClick={() => void runSourceCheck()}>
            Verify Official Links
          </Button>
          <Button type="button" variant="secondary" size="sm" loading={exporting} onClick={() => void exportCsv()}>
            Export CSV
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => void loadData()}>
            Refresh
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          <StatCard label="Total" value={stats.total} tone="slate" />
          <StatCard label="Submitted" value={stats.submitted} tone="red" />
          <StatCard label="Assigned" value={stats.assigned} tone="blue" />
          <StatCard label="In Progress" value={stats.in_progress} tone="amber" />
          <StatCard label="Resolved" value={stats.resolved} tone="green" />
          <StatCard label="High Priority Open" value={stats.high_priority} tone="red" />
          <StatCard label="Overdue SLA" value={stats.overdue_sla ?? 0} tone="red" />
          <StatCard label="Needs Review" value={stats.needs_review ?? 0} tone="amber" />
        </div>
      )}

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          {user.role === "admin" && (
            <select
              value={adminDeptFilter}
              onChange={(e) => setAdminDeptFilter(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              aria-label="Filter by department"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            <option value="submitted">Submitted</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="rejected">Rejected</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            aria-label="Filter by priority"
          >
            <option value="">All Priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference #, street, or issue…"
            className="h-10 min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          />

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
              className="rounded border-slate-300"
            />
            Overdue SLA only
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-amber-800">
            <input
              type="checkbox"
              checked={needsReviewOnly}
              onChange={(e) => setNeedsReviewOnly(e.target.checked)}
              className="rounded border-slate-300"
            />
            Needs Review ({stats?.needs_review ?? 0})
          </label>

          <div className="ml-auto inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium">
            {(["split", "map", "list"] as ViewMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`rounded-md px-3 py-1.5 capitalize transition-colors ${
                  viewMode === m ? "bg-white text-primary-800 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {sourceChecks && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Official Source Link Health ({sourceChecks.filter((s) => s.ok).length}/{sourceChecks.length} reachable)
            </h2>
            <button
              type="button"
              onClick={() => setSourceChecks(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Hide ✕
            </button>
          </div>
          <ul className="divide-y divide-slate-200 text-xs">
            {sourceChecks.map((s) => (
              <li key={s.url} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="truncate font-mono text-slate-800">{s.url}</span>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-2 py-0.5 font-medium ${
                      s.ok ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                    }`}
                  >
                    {s.ok ? `HTTP ${s.status_code}` : s.error ?? `HTTP ${s.status_code}`}
                  </span>
                  <span className="text-slate-500">
                    {s.robots_allowed ? "robots ok" : "robots blocked"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className={viewMode === "split" ? "grid gap-5 lg:grid-cols-12" : "space-y-5"}>
        {viewMode !== "list" && (
          <div className={viewMode === "split" ? "lg:col-span-6" : ""}>
            <Card className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  Complaint Locations ({pins.length} pinned)
                </h2>
              </div>
              <ComplaintsMapView
                pins={pins}
                heightClass={viewMode === "map" ? "h-[600px]" : "h-[480px]"}
              />
            </Card>
          </div>
        )}

        {viewMode !== "map" && (
          <div className={viewMode === "split" ? "lg:col-span-6" : ""}>
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  Department Queue ({complaints.length})
                </h2>
                {loading && <span className="text-xs text-slate-500">Loading…</span>}
              </div>

              {complaints.length === 0 && !loading ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No complaints match the current filters.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {complaints.map((c) => {
                    const st = STATUS_COLORS[c.status];
                    return (
                      <li key={c.id} className="py-3 first:pt-0 last:pb-0">
                        <Link
                          to={`/officer/complaints/${c.id}`}
                          className="block rounded-lg p-2 transition-colors hover:bg-slate-50"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-primary-800">
                              {c.reference_no}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {c.needs_review && (
                                <span className="rounded border border-amber-400 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                                  Needs Review
                                </span>
                              )}
                              {c.linked_to_complaint_id && (
                                <span className="rounded border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                                  Duplicate
                                </span>
                              )}
                              {c.sla_overdue && (
                                <span className="rounded border border-red-300 bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-900">
                                  SLA Overdue
                                </span>
                              )}
                              {(c.upvotes ?? 0) > 0 && (
                                <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                  +{c.upvotes}
                                </span>
                              )}
                              <span className={`rounded border px-2 py-0.5 text-[11px] font-medium capitalize ${PRIORITY_BADGE[c.priority]}`}>
                                {c.priority}
                              </span>
                              <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${st.badge}`}>
                                {st.label}
                              </span>
                            </div>
                          </div>
                          <p className="mt-1 font-medium text-slate-900">{c.title}</p>
                          <p className="text-xs text-slate-600">{c.location_text}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-slate-500">
                            {c.ward && <span>Ward {c.ward}</span>}
                            <span>{c.assigned_officer_name ? `Officer: ${c.assigned_officer_name}` : "Unassigned"}</span>
                            {typeof c.age_hours === "number" && <span>{c.age_hours}h old</span>}
                            <span>{new Date(c.created_at).toLocaleDateString()}</span>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        )}
      </div>

      {showAnalytics && analytics && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Department Analytics &amp; DBSCAN Spatial Clusters
              </h2>
              <p className="text-xs text-slate-500">
                Linked duplicates: <strong>{analytics.linked_duplicates_count}</strong> · Needs review:{" "}
                <strong>{analytics.needs_review_count}</strong> · Officer corrections:{" "}
                <strong>{analytics.corrections_count}</strong>
              </p>
            </div>
          </div>

          {analytics.includes_demo_data && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <strong>Demo Data Notice:</strong> These metrics and DBSCAN clusters include seeded demo complaints,
              which do not represent real Mumbai citizen complaint traffic or predictive demand.
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            {/* Ward-wise counts */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Ward-wise Counts
              </h3>
              {analytics.ward_counts.length === 0 ? (
                <p className="text-xs text-slate-500">No complaints yet.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {analytics.ward_counts.slice(0, 7).map((w) => {
                    const maxC = analytics.ward_counts[0]?.count || 1;
                    const pct = Math.round((w.count / maxC) * 100);
                    return (
                      <li key={w.ward} className="space-y-0.5">
                        <div className="flex justify-between gap-2">
                          <span className="truncate font-medium text-slate-700">{w.ward}</span>
                          <span className="font-mono text-slate-800">{w.count}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded bg-slate-200">
                          <div className="h-full bg-primary-600" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Status breakdown */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Status Breakdown
              </h3>
              <ul className="space-y-1.5 text-xs">
                {Object.entries(analytics.status_breakdown).map(([st, cnt]) => {
                  const pct = analytics.total_complaints
                    ? Math.round((cnt / analytics.total_complaints) * 100)
                    : 0;
                  return (
                    <li key={st} className="space-y-0.5">
                      <div className="flex justify-between gap-2">
                        <span className="capitalize font-medium text-slate-700">
                          {st.replace("_", " ")}
                        </span>
                        <span className="font-mono text-slate-800">
                          {cnt} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded bg-slate-200">
                        <div className="h-full bg-teal-600" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Resolution time per department */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Resolution Time (Hours)
              </h3>
              {analytics.department_resolution.length === 0 ? (
                <p className="text-xs text-slate-500">No resolved complaints yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {analytics.department_resolution.map((d) => (
                    <li key={d.department_id} className="rounded-lg bg-white p-2 ring-1 ring-slate-200">
                      <p className="font-medium text-slate-800">{d.department_name}</p>
                      <p className="text-slate-600">
                        Resolved: <strong>{d.resolved_count}</strong> · Avg:{" "}
                        <strong>{d.avg_hours !== null ? `${d.avg_hours}h` : "—"}</strong> · Median:{" "}
                        <strong>{d.median_hours !== null ? `${d.median_hours}h` : "—"}</strong>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {analytics.hotspots.length > 0 && (
            <div className="space-y-2 border-t border-slate-200 pt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                DBSCAN Spatial Clusters (500m radius, min 2 complaints)
              </h3>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {analytics.hotspots.map((h) => (
                  <div
                    key={h.cluster_id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-800">
                      <span>Cluster #{h.cluster_id + 1}</span>
                      <span className="rounded bg-primary-100 px-1.5 py-0.5 text-primary-900">
                        {h.count} complaints
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600">
                      {h.dominant_department}
                      {h.top_ward ? ` · ${h.top_ward}` : ""}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">
                      Center: {h.center_lat}, {h.center_lng}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: number; tone: string }) {
  const colors: Record<string, string> = {
    slate: "border-slate-200 bg-white text-slate-900",
    red: "border-red-200 bg-red-50/70 text-red-900",
    blue: "border-blue-200 bg-blue-50/70 text-blue-900",
    amber: "border-amber-200 bg-amber-50/70 text-amber-900",
    green: "border-green-200 bg-green-50/70 text-green-900",
  };
  return (
    <div className={`rounded-xl border p-3 ${colors[tone] ?? colors.slate}`}>
      <p className="text-xs font-medium opacity-80">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  );
}
