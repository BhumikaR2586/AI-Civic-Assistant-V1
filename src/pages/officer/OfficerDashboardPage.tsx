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
import { EmptyState } from "@/components/states/EmptyState";
import {
  BuildingIcon,
  ChartBarIcon,
  ChevronRightIcon,
  DownloadIcon,
  ListIcon,
  LogOutIcon,
  MapIcon,
  RefreshIcon,
  SearchIcon,
  ShieldCheckIcon,
  UserIcon,
  XIcon,
} from "@/components/icons";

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

  function resetFilters() {
    setAdminDeptFilter("");
    setStatusFilter("");
    setPriorityFilter("");
    setOverdueOnly(false);
    setNeedsReviewOnly(false);
    setSearch("");
  }

  if (!user) return null;

  const hasActiveFilters = Boolean(
    adminDeptFilter || statusFilter || priorityFilter || overdueOnly || needsReviewOnly || search.trim(),
  );

  return (
    <div className="space-y-5">
      {/* Workbench Header */}
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-800 ring-1 ring-primary-200/80">
              <BuildingIcon className="h-3.5 w-3.5" />
              <span>{stats?.department_name ?? user.department_name ?? "All Departments (Admin)"}</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Officer Complaint Workbench
            </h1>
            <p className="inline-flex items-center gap-1.5 text-xs text-slate-600 sm:text-sm">
              <UserIcon className="h-3.5 w-3.5 text-slate-400" />
              <span>
                Signed in as <span className="font-semibold text-slate-800">{user.full_name}</span>
                {user.ward ? ` · Ward ${user.ward}` : ""}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<ChartBarIcon className="h-3.5 w-3.5 text-primary-600" />}
              onClick={() => setShowAnalytics((v) => !v)}
            >
              {showAnalytics ? "Hide Analytics" : "Show Analytics"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={checkingSources}
              leftIcon={!checkingSources ? <ShieldCheckIcon className="h-3.5 w-3.5 text-emerald-600" /> : undefined}
              onClick={() => void runSourceCheck()}
            >
              Verify Official Links
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={exporting}
              leftIcon={!exporting ? <DownloadIcon className="h-3.5 w-3.5 text-slate-600" /> : undefined}
              onClick={() => void exportCsv()}
            >
              Export CSV
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<RefreshIcon className="h-3.5 w-3.5 text-slate-600" />}
              onClick={() => void loadData()}
            >
              Refresh
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              leftIcon={<LogOutIcon className="h-3.5 w-3.5 text-slate-500" />}
              onClick={signOut}
            >
              Sign out
            </Button>
          </div>
        </div>
      </Card>

      {/* KPI Strip — clickable quick filters */}
      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          <StatCard
            label="Total"
            value={stats.total}
            tone="slate"
            active={!statusFilter && !priorityFilter && !overdueOnly && !needsReviewOnly}
            onClick={resetFilters}
          />
          <StatCard
            label="Submitted"
            value={stats.submitted}
            tone="red"
            active={statusFilter === "submitted"}
            onClick={() => setStatusFilter((v) => (v === "submitted" ? "" : "submitted"))}
          />
          <StatCard
            label="Assigned"
            value={stats.assigned}
            tone="blue"
            active={statusFilter === "assigned"}
            onClick={() => setStatusFilter((v) => (v === "assigned" ? "" : "assigned"))}
          />
          <StatCard
            label="In Progress"
            value={stats.in_progress}
            tone="amber"
            active={statusFilter === "in_progress"}
            onClick={() => setStatusFilter((v) => (v === "in_progress" ? "" : "in_progress"))}
          />
          <StatCard
            label="Resolved"
            value={stats.resolved}
            tone="green"
            active={statusFilter === "resolved"}
            onClick={() => setStatusFilter((v) => (v === "resolved" ? "" : "resolved"))}
          />
          <StatCard
            label="High Priority"
            value={stats.high_priority}
            tone="red"
            active={priorityFilter === "high"}
            onClick={() => setPriorityFilter((v) => (v === "high" ? "" : "high"))}
          />
          <StatCard
            label="Overdue SLA"
            value={stats.overdue_sla ?? 0}
            tone="red"
            active={overdueOnly}
            onClick={() => setOverdueOnly((v) => !v)}
          />
          <StatCard
            label="Needs Review"
            value={stats.needs_review ?? 0}
            tone="amber"
            active={needsReviewOnly}
            onClick={() => setNeedsReviewOnly((v) => !v)}
          />
        </div>
      )}

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {user.role === "admin" && (
            <select
              value={adminDeptFilter}
              onChange={(e) => setAdminDeptFilter(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 sm:text-sm"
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
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 sm:text-sm"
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
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 sm:text-sm"
            aria-label="Filter by priority"
          >
            <option value="">All Priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <div className="relative min-w-[200px] flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reference #, street, or issue…"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>

          <label
            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition ${
              overdueOnly
                ? "border-red-300 bg-red-50 text-red-900"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Overdue SLA</span>
          </label>

          <label
            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition ${
              needsReviewOnly
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <input
              type="checkbox"
              checked={needsReviewOnly}
              onChange={(e) => setNeedsReviewOnly(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Needs Review ({stats?.needs_review ?? 0})</span>
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <XIcon className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}

          <div className="ml-auto inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-medium">
            {(
              [
                { id: "split", label: "Split", Icon: null },
                { id: "map", label: "Map", Icon: MapIcon },
                { id: "list", label: "List", Icon: ListIcon },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 transition-all ${
                  viewMode === id
                    ? "bg-white text-primary-800 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {Icon && <Icon className="h-3.5 w-3.5" />}
                <span>{label}</span>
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
        <Card className="animate-fade-in space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Official Source Link Health ({sourceChecks.filter((s) => s.ok).length}/{sourceChecks.length} reachable)
            </h2>
            <button
              type="button"
              onClick={() => setSourceChecks(null)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <span>Hide</span>
              <XIcon className="h-3.5 w-3.5" />
            </button>
          </div>
          <ul className="divide-y divide-slate-100 text-xs">
            {sourceChecks.map((s) => (
              <li key={s.url} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="truncate font-mono text-slate-800">{s.url}</span>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ${
                      s.ok ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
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

      {/* Map + Queue Workspace */}
      <div className={viewMode === "split" ? "grid gap-5 lg:grid-cols-12" : "space-y-5"}>
        {viewMode !== "list" && (
          <div className={viewMode === "split" ? "lg:col-span-6" : ""}>
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Complaint Locations
                </h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {pins.length} pinned
                </span>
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
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">Department Queue</h2>
                  <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-800">
                    {complaints.length}
                  </span>
                </div>
                {loading && <span className="text-xs font-medium text-slate-500">Refreshing…</span>}
              </div>

              {complaints.length === 0 && !loading ? (
                <EmptyState
                  title="No matching complaints"
                  description="No complaints match the current filter combination."
                  action={
                    hasActiveFilters ? (
                      <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                        Clear all filters
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <ul
                  className={`divide-y divide-slate-100 ${
                    viewMode === "split" ? "custom-scrollbar max-h-[540px] overflow-y-auto pr-1" : ""
                  }`}
                >
                  {complaints.map((c) => {
                    const st = STATUS_COLORS[c.status];
                    return (
                      <li key={c.id} className="py-2 first:pt-0 last:pb-0">
                        <Link
                          to={`/officer/complaints/${c.id}`}
                          className="group block rounded-xl p-3 transition-colors hover:bg-slate-50"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-primary-800">
                              {c.reference_no}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {c.needs_review && (
                                <span className="rounded-full border border-amber-400 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                  Needs Review
                                </span>
                              )}
                              {c.linked_to_complaint_id && (
                                <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-900">
                                  Duplicate
                                </span>
                              )}
                              {c.sla_overdue && (
                                <span className="rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-900">
                                  SLA Overdue
                                </span>
                              )}
                              {(c.upvotes ?? 0) > 0 && (
                                <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                  +{c.upvotes}
                                </span>
                              )}
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${PRIORITY_BADGE[c.priority]}`}>
                                {c.priority}
                              </span>
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.badge}`}>
                                {st.label}
                              </span>
                            </div>
                          </div>

                          <div className="mt-1.5 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 group-hover:text-primary-700">
                                {c.title}
                              </p>
                              <p className="text-xs text-slate-600">{c.location_text}</p>
                            </div>
                            <ChevronRightIcon className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-primary-600" />
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 text-[11px] text-slate-500">
                            {c.ward && <span>Ward {c.ward}</span>}
                            <span>
                              {c.assigned_officer_name ? `Officer: ${c.assigned_officer_name}` : "Unassigned"}
                            </span>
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

      {/* Analytics Panel */}
      {showAnalytics && analytics && (
        <Card className="animate-fade-in space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Department Analytics &amp; DBSCAN Spatial Clusters
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Linked duplicates: <strong className="text-slate-800">{analytics.linked_duplicates_count}</strong> · Needs review:{" "}
                <strong className="text-slate-800">{analytics.needs_review_count}</strong> · Officer corrections:{" "}
                <strong className="text-slate-800">{analytics.corrections_count}</strong>
              </p>
            </div>
          </div>

          {analytics.includes_demo_data && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
              <strong>Demo Data Notice:</strong> These metrics and DBSCAN clusters include seeded demo complaints,
              which do not represent real Mumbai citizen complaint traffic or predictive demand.
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            {/* Ward-wise counts */}
            <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Ward-wise Counts
              </h3>
              {analytics.ward_counts.length === 0 ? (
                <p className="text-xs text-slate-500">No complaints yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {analytics.ward_counts.slice(0, 7).map((w) => {
                    const maxC = analytics.ward_counts[0]?.count || 1;
                    const pct = Math.round((w.count / maxC) * 100);
                    return (
                      <li key={w.ward} className="space-y-1">
                        <div className="flex justify-between gap-2">
                          <span className="truncate font-medium text-slate-700">{w.ward}</span>
                          <span className="font-mono font-semibold text-slate-900">{w.count}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div className="h-full rounded-full bg-primary-600" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Status breakdown */}
            <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Status Breakdown
              </h3>
              <ul className="space-y-2 text-xs">
                {Object.entries(analytics.status_breakdown).map(([st, cnt]) => {
                  const pct = analytics.total_complaints
                    ? Math.round((cnt / analytics.total_complaints) * 100)
                    : 0;
                  return (
                    <li key={st} className="space-y-1">
                      <div className="flex justify-between gap-2">
                        <span className="font-medium capitalize text-slate-700">
                          {st.replace("_", " ")}
                        </span>
                        <span className="font-mono font-semibold text-slate-900">
                          {cnt} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Resolution time per department */}
            <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Resolution Time (Hours)
              </h3>
              {analytics.department_resolution.length === 0 ? (
                <p className="text-xs text-slate-500">No resolved complaints yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {analytics.department_resolution.map((d) => (
                    <li key={d.department_id} className="rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-sm">
                      <p className="font-semibold text-slate-800">{d.department_name}</p>
                      <p className="mt-0.5 text-slate-600">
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
            <div className="space-y-2.5 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                DBSCAN Spatial Clusters (500m radius, min 2 complaints)
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {analytics.hotspots.map((h) => (
                  <div
                    key={h.cluster_id}
                    className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-slate-800">
                      <span>Cluster #{h.cluster_id + 1}</span>
                      <span className="rounded-full bg-primary-100 px-2.5 py-0.5 text-primary-900">
                        {h.count} complaints
                      </span>
                    </div>
                    <p className="mt-1 font-medium text-slate-700">
                      {h.dominant_department}
                      {h.top_ward ? ` · ${h.top_ward}` : ""}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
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

function StatCard({
  label,
  value,
  tone,
  active = false,
  onClick,
}: {
  label: string;
  value: number;
  tone: string;
  active?: boolean;
  onClick?: () => void;
}) {
  const colors: Record<string, string> = {
    slate: "border-slate-200/90 bg-white text-slate-900",
    red: "border-red-200 bg-red-50/70 text-red-900",
    blue: "border-blue-200 bg-blue-50/70 text-blue-900",
    amber: "border-amber-200 bg-amber-50/70 text-amber-900",
    green: "border-emerald-200 bg-emerald-50/70 text-emerald-900",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border p-3.5 text-left shadow-card transition-all hover:-translate-y-0.5 hover:shadow-sm ${
        colors[tone] ?? colors.slate
      } ${active ? "ring-2 ring-primary-500 ring-offset-1" : ""}`}
    >
      <p className="text-[11px] font-semibold opacity-80">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold">{value}</p>
    </button>
  );
}
