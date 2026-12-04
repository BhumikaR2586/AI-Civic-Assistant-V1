import "leaflet/dist/leaflet.css";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import { api, errorMessage } from "@/api/client";
import type { ComplaintOut, ComplaintStatus } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { LoadingState } from "@/components/states/LoadingState";
import { PRIORITY_BADGE, STATUS_COLORS, makePinIcon } from "@/components/map/mapIcons";
import {
  AlertIcon,
  BuildingIcon,
  CheckIcon,
  CopyIcon,
  MapPinIcon,
  PlusIcon,
  SearchIcon,
  ThumbsUpIcon,
  UserIcon,
} from "@/components/icons";

const LIFECYCLE_STEPS: Array<{ key: ComplaintStatus; label: string }> = [
  { key: "submitted", label: "Submitted" },
  { key: "assigned", label: "Assigned" },
  { key: "in_progress", label: "In Progress" },
  { key: "resolved", label: "Resolved" },
];

function StatusStepper({ status }: { status: ComplaintStatus }) {
  if (status === "rejected") {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-xs font-semibold text-slate-700">
        <AlertIcon className="h-4 w-4 text-slate-500" />
        <span>This complaint has been closed / rejected. See the timeline below for details.</span>
      </div>
    );
  }

  const activeIdx = LIFECYCLE_STEPS.findIndex((s) => s.key === status);

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
      <div className="grid grid-cols-4 gap-2">
        {LIFECYCLE_STEPS.map((step, idx) => {
          const completed = idx <= activeIdx;
          const current = idx === activeIdx;
          return (
            <div key={step.key} className="space-y-1.5">
              <div
                className={`h-1.5 w-full rounded-full transition-colors ${
                  completed ? "bg-primary-600" : "bg-slate-200"
                }`}
              />
              <div className="flex items-center gap-1">
                <span
                  className={`text-[11px] font-semibold ${
                    current
                      ? "text-primary-800"
                      : completed
                        ? "text-slate-700"
                        : "text-slate-400"
                  }`}
                >
                  {step.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TrackComplaintPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [query, setQuery] = useState(id ?? "");
  const [loading, setLoading] = useState(false);
  const [upvoting, setUpvoting] = useState(false);
  const [supported, setSupported] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [complaint, setComplaint] = useState<ComplaintOut | null>(null);

  useEffect(() => {
    if (!id) return;
    setQuery(id);
    setLoading(true);
    setError(null);
    api
      .trackComplaint(id)
      .then((c) => setComplaint(c))
      .catch((e) => {
        setComplaint(null);
        setError(errorMessage(e));
      })
      .finally(() => setLoading(false));
  }, [id]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const ref = query.trim();
    if (!ref) return;
    navigate(`/complaints/${encodeURIComponent(ref)}`);
  }

  async function support() {
    if (!complaint || upvoting || supported) return;
    setUpvoting(true);
    try {
      const updated = await api.upvoteComplaint(complaint.id);
      setComplaint(updated);
      setSupported(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUpvoting(false);
    }
  }

  async function copyRef(refNo: string) {
    try {
      await navigator.clipboard.writeText(refNo);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    } catch { /* noop */ }
  }

  const st = complaint ? STATUS_COLORS[complaint.status] : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
            Track Complaint Status
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Enter your reference number (e.g. <span className="font-mono font-medium">MCA-2026-1001</span>) to view live progress.
          </p>
        </div>
        <Link
          to="/report"
          state={{ mode: "raise" }}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-primary-700 shadow-sm hover:bg-primary-50"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          <span>New complaint</span>
        </Link>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="MCA-2026-1001"
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 font-mono text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
          />
        </div>
        <Button type="submit" loading={loading}>
          Track
        </Button>
      </form>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading && !complaint && <LoadingState label="Fetching complaint details…" />}

      {complaint && st && (
        <div className="animate-fade-in space-y-4">
          <Card className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-primary-800">
                    {complaint.reference_no}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyRef(complaint.reference_no)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                  >
                    {copiedRef ? (
                      <>
                        <CheckIcon className="h-3 w-3 text-emerald-600" />
                        <span className="text-emerald-700">Copied</span>
                      </>
                    ) : (
                      <>
                        <CopyIcon className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <h2 className="text-xl font-bold text-slate-900">{complaint.title}</h2>
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <BuildingIcon className="h-3.5 w-3.5 text-slate-400" />
                  <span>{complaint.department_name}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${st.badge}`}>
                  {st.label}
                </span>
                <span className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${PRIORITY_BADGE[complaint.priority]}`}>
                  {complaint.priority} priority
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
                  <ThumbsUpIcon className="h-3 w-3 text-slate-500" />
                  <span>{complaint.upvotes ?? 0} supports</span>
                </span>
                {complaint.status !== "resolved" && complaint.status !== "rejected" && (
                  <Button
                    type="button"
                    size="sm"
                    variant={supported ? "secondary" : "primary"}
                    disabled={supported}
                    loading={upvoting}
                    onClick={() => void support()}
                  >
                    {supported ? "Supported ✓" : "+1 Support"}
                  </Button>
                )}
              </div>
            </div>

            <StatusStepper status={complaint.status} />

            <p className="text-sm leading-relaxed text-slate-800">{complaint.description}</p>

            <dl className="grid gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-sm sm:grid-cols-2">
              <div className="flex items-start gap-2">
                <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Location</dt>
                  <dd className="text-slate-900">{complaint.location_text}</dd>
                </div>
              </div>
              {complaint.landmark && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Landmark</dt>
                  <dd className="text-slate-900">{complaint.landmark}</dd>
                </div>
              )}
              {complaint.ward && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Detected Ward</dt>
                  <dd className="text-slate-900">{complaint.ward}</dd>
                </div>
              )}
              <div className="flex items-start gap-2">
                <UserIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Assigned Officer</dt>
                  <dd className="text-slate-900">{complaint.assigned_officer_name ?? "Pending assignment"}</dd>
                </div>
              </div>
            </dl>

            {complaint.latitude !== null && complaint.longitude !== null && (
              <div className="h-56 w-full overflow-hidden rounded-xl border border-slate-200">
                <MapContainer
                  center={[complaint.latitude, complaint.longitude]}
                  zoom={15}
                  className="h-full w-full"
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <Marker
                    position={[complaint.latitude, complaint.longitude]}
                    icon={makePinIcon(st.hex, complaint.priority === "high")}
                  />
                </MapContainer>
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <h3 className="text-base font-bold text-slate-900">Action Timeline</h3>
            <ol className="space-y-4 border-l-2 border-slate-200 pl-4">
              {complaint.updates.map((u) => {
                const badge = STATUS_COLORS[u.new_status as keyof typeof STATUS_COLORS];
                return (
                  <li key={u.id} className="relative space-y-1">
                    <span
                      className="absolute -left-[22px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white"
                      style={{ backgroundColor: badge?.hex ?? "#16688A" }}
                    />
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">{u.actor_name}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-600">
                        {u.actor_role}
                      </span>
                      {badge && (
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.badge}`}>
                          {badge.label}
                        </span>
                      )}
                      <span className="ml-auto text-[11px] text-slate-400">
                        {new Date(u.created_at).toLocaleString()}
                      </span>
                    </div>
                    {u.note && (
                      <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                        {u.note}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>
      )}
    </div>
  );
}
