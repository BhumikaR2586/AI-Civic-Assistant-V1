import "leaflet/dist/leaflet.css";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import { api, errorMessage } from "@/api/client";
import type { ComplaintOut } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PRIORITY_BADGE, STATUS_COLORS, makePinIcon } from "@/components/map/mapIcons";

export function TrackComplaintPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [query, setQuery] = useState(id ?? "");
  const [loading, setLoading] = useState(false);
  const [upvoting, setUpvoting] = useState(false);
  const [supported, setSupported] = useState(false);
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

  const st = complaint ? STATUS_COLORS[complaint.status] : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Track Complaint Status</h1>
          <p className="text-sm text-slate-600">
            Enter your reference number (e.g. <span className="font-mono">MCA-2026-1001</span>) to see live progress.
          </p>
        </div>
        <Link to="/complaints" className="text-sm font-medium text-primary-700 hover:underline">
          + New complaint
        </Link>
      </div>

      <form onSubmit={onSearch} className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="MCA-2026-1001"
          className="h-12 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900"
        />
        <Button type="submit" loading={loading}>
          Track
        </Button>
      </form>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {complaint && st && (
        <div className="space-y-4">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-sm font-semibold text-primary-800">
                  {complaint.reference_no}
                </p>
                <h2 className="mt-1 text-xl font-semibold text-slate-900">{complaint.title}</h2>
                <p className="text-sm text-slate-600">Department: {complaint.department_name}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${st.badge}`}>
                  {st.label}
                </span>
                <span className={`rounded-full border px-3 py-1 text-xs font-medium capitalize ${PRIORITY_BADGE[complaint.priority]}`}>
                  {complaint.priority} priority
                </span>
                <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                  {complaint.upvotes ?? 0} supports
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

            <p className="text-sm text-slate-800">{complaint.description}</p>

            <dl className="grid gap-3 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase text-slate-500">Location</dt>
                <dd className="text-slate-900">{complaint.location_text}</dd>
              </div>
              {complaint.landmark && (
                <div>
                  <dt className="text-xs font-medium uppercase text-slate-500">Landmark</dt>
                  <dd className="text-slate-900">{complaint.landmark}</dd>
                </div>
              )}
              {complaint.ward && (
                <div>
                  <dt className="text-xs font-medium uppercase text-slate-500">Detected Ward</dt>
                  <dd className="text-slate-900">{complaint.ward}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs font-medium uppercase text-slate-500">Assigned Officer</dt>
                <dd className="text-slate-900">{complaint.assigned_officer_name ?? "Pending assignment"}</dd>
              </div>
            </dl>

            {complaint.latitude !== null && complaint.longitude !== null && (
              <div className="h-52 w-full overflow-hidden rounded-xl border border-slate-200">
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

          <Card className="space-y-3">
            <h3 className="text-base font-semibold text-slate-900">Action Timeline</h3>
            <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
              {complaint.updates.map((u) => {
                const badge = STATUS_COLORS[u.new_status as keyof typeof STATUS_COLORS];
                return (
                  <li key={u.id} className="relative space-y-1">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary-600 ring-4 ring-white" />
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-800">{u.actor_name}</span>
                      <span>({u.actor_role})</span>
                      {badge && (
                        <span className={`rounded border px-1.5 py-0.5 font-medium ${badge.badge}`}>
                          {badge.label}
                        </span>
                      )}
                      <span>{new Date(u.created_at).toLocaleString()}</span>
                    </div>
                    {u.note && <p className="text-sm text-slate-700">{u.note}</p>}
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
