import "leaflet/dist/leaflet.css";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import { api, errorMessage, getAuthToken } from "@/api/client";
import type {
  ComplaintOut,
  ComplaintPriority,
  ComplaintStatus,
  DepartmentOut,
  NearbyComplaintOut,
  OfficerSummaryOut,
} from "@/api/types";
import { PRIORITY_BADGE, STATUS_COLORS, makePinIcon } from "@/components/map/mapIcons";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextAreaField } from "@/components/ui/TextField";

export function OfficerComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [complaint, setComplaint] = useState<ComplaintOut | null>(null);
  const [officers, setOfficers] = useState<OfficerSummaryOut[]>([]);
  const [departments, setDepartments] = useState<DepartmentOut[]>([]);
  const [related, setRelated] = useState<NearbyComplaintOut[]>([]);
  const [departmentId, setDepartmentId] = useState<string>("");
  const [status, setStatus] = useState<ComplaintStatus>("submitted");
  const [priority, setPriority] = useState<ComplaintPriority>("medium");
  const [assigneeId, setAssigneeId] = useState<string>("");
  const [note, setNote] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [linkingId, setLinkingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!getAuthToken()) {
      navigate("/officer/login", { replace: true });
      return;
    }
    const numId = Number(id);
    if (!numId) {
      setError("Invalid complaint ID.");
      setLoading(false);
      return;
    }
    setLoading(true);
    api.departments().then(setDepartments).catch(() => setDepartments([]));
    api
      .officerComplaint(numId)
      .then((c) => {
        setComplaint(c);
        setDepartmentId(c.department_id);
        setStatus(c.status);
        setPriority(c.priority);
        setAssigneeId(c.assigned_officer_id ? String(c.assigned_officer_id) : "");
        if (c.latitude !== null && c.longitude !== null) {
          api
            .nearbyComplaints({
              lat: c.latitude,
              lng: c.longitude,
              q: c.description,
              radius_m: 250,
            })
            .then((res) => setRelated(res.complaints.filter((item) => item.id !== c.id)))
            .catch(() => setRelated([]));
        } else {
          setRelated([]);
        }
        return api.officerList(c.department_id);
      })
      .then(setOfficers)
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, [id, navigate]);

  async function onUpdate(e: FormEvent) {
    e.preventDefault();
    if (!complaint || saving) return;
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const updated = await api.officerUpdateComplaint(complaint.id, {
        status,
        priority,
        department_id: departmentId !== complaint.department_id ? departmentId : undefined,
        assigned_officer_id: assigneeId ? Number(assigneeId) : undefined,
        note: note.trim() || undefined,
      });
      setComplaint(updated);
      setDepartmentId(updated.department_id);
      setAssigneeId(updated.assigned_officer_id ? String(updated.assigned_officer_id) : "");
      setNote("");
      setSavedMsg("Complaint updated and added to timeline.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function linkAsDuplicate(masterId: number) {
    if (!complaint || linkingId !== null) return;
    setLinkingId(masterId);
    setError(null);
    try {
      const updated = await api.officerLinkDuplicate(complaint.id, masterId);
      setComplaint(updated);
      setSavedMsg(`Linked as duplicate of ${updated.linked_to_reference_no ?? `#${masterId}`}.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLinkingId(null);
    }
  }

  async function unlinkDuplicate() {
    if (!complaint || linkingId !== null) return;
    setLinkingId(-1);
    setError(null);
    try {
      const updated = await api.officerUnlinkDuplicate(complaint.id);
      setComplaint(updated);
      setSavedMsg("Unlinked duplicate association.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLinkingId(null);
    }
  }

  if (loading) {
    return <p className="py-10 text-center text-sm text-slate-600">Loading complaint details…</p>;
  }

  if (error && !complaint) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
        <Link to="/officer" className="text-sm font-medium text-primary-700 hover:underline">
          ← Back to Officer Workbench
        </Link>
      </div>
    );
  }

  if (!complaint) return null;
  const st = STATUS_COLORS[complaint.status];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/officer" className="text-sm font-medium text-primary-700 hover:underline">
          ← Back to Department Workbench
        </Link>
        <Link
          to={`/complaints/${complaint.reference_no}`}
          className="text-sm font-medium text-slate-600 hover:underline"
        >
          View citizen tracking page →
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-sm font-semibold text-primary-800">
                  {complaint.reference_no}
                </p>
                <h1 className="mt-1 text-xl font-semibold text-slate-900">{complaint.title}</h1>
                <p className="text-xs text-slate-500">
                  {complaint.department_name}
                  {complaint.predicted_topic_id && (
                    <>
                      {" · Model: "}
                      <span className="font-mono">{complaint.predicted_topic_id}</span>
                      {typeof complaint.prediction_confidence === "number" &&
                        ` (${Math.round(complaint.prediction_confidence * 100)}%)`}
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {complaint.needs_review && (
                  <span className="rounded-full border border-amber-400 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                    Needs Review
                  </span>
                )}
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.badge}`}>
                  {st.label}
                </span>
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${PRIORITY_BADGE[complaint.priority]}`}>
                  {complaint.priority}
                </span>
              </div>
            </div>

            <p className="whitespace-pre-line text-sm text-slate-800">{complaint.description}</p>

            {complaint.linked_to_complaint_id && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <span>
                  Marked as duplicate of master complaint{" "}
                  <Link
                    to={`/officer/complaints/${complaint.linked_to_complaint_id}`}
                    className="font-mono font-semibold underline"
                  >
                    {complaint.linked_to_reference_no ?? `#${complaint.linked_to_complaint_id}`}
                  </Link>
                </span>
                <button
                  type="button"
                  disabled={linkingId !== null}
                  onClick={() => void unlinkDuplicate()}
                  className="font-semibold text-amber-900 underline hover:text-amber-950 disabled:opacity-50"
                >
                  Unlink
                </button>
              </div>
            )}

            <dl className="grid gap-3 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase text-slate-500">Location</dt>
                <dd>{complaint.location_text}</dd>
              </div>
              {complaint.landmark && (
                <div>
                  <dt className="text-xs font-medium uppercase text-slate-500">Landmark</dt>
                  <dd>{complaint.landmark}</dd>
                </div>
              )}
              {complaint.ward && (
                <div>
                  <dt className="text-xs font-medium uppercase text-slate-500">Ward</dt>
                  <dd>{complaint.ward}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs font-medium uppercase text-slate-500">Reported On</dt>
                <dd>{new Date(complaint.created_at).toLocaleString()}</dd>
              </div>
            </dl>

            {complaint.latitude !== null && complaint.longitude !== null && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-500">
                  Pinned Coordinates: {complaint.latitude.toFixed(5)}, {complaint.longitude.toFixed(5)}
                </p>
                <div className="h-56 w-full overflow-hidden rounded-xl border border-slate-200">
                  <MapContainer
                    center={[complaint.latitude, complaint.longitude]}
                    zoom={16}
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
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Action History</h2>
            <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
              {complaint.updates.map((u) => (
                <li key={u.id} className="relative space-y-1">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary-600 ring-4 ring-white" />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">{u.actor_name}</span>
                    <span>({u.actor_role})</span>
                    <span>→ {u.new_status}</span>
                    <span>{new Date(u.created_at).toLocaleString()}</span>
                  </div>
                  {u.note && <p className="text-sm text-slate-700">{u.note}</p>}
                </li>
              ))}
            </ol>
          </Card>

          {related.length > 0 && (
            <Card className="space-y-3 border-amber-200 bg-amber-50/40">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Possible Related Complaints ({related.length})
                </h2>
                <span className="text-xs text-slate-500">Within 250m</span>
              </div>
              <ul className="space-y-2">
                {related.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white p-2.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-primary-800">
                          {item.reference_no}
                        </span>
                        <span className="text-slate-500">{item.distance_m}m away</span>
                        {typeof item.similarity_score === "number" && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900">
                            {Math.round(item.similarity_score * 100)}% similarity
                          </span>
                        )}
                      </div>
                      <p className="font-medium text-slate-900">{item.title}</p>
                      <p className="text-slate-600">{item.department_name}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {complaint.linked_to_complaint_id === item.id ? (
                        <span className="rounded bg-green-100 px-2 py-0.5 font-semibold text-green-800">
                          Linked Master
                        </span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={linkingId !== null}
                          loading={linkingId === item.id}
                          onClick={() => void linkAsDuplicate(item.id)}
                        >
                          Link as Duplicate
                        </Button>
                      )}
                      <Link
                        to={`/officer/complaints/${item.id}`}
                        className="font-semibold text-primary-700 hover:underline"
                      >
                        Inspect →
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="lg:col-span-5">
          <Card className="sticky top-20 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Handle Complaint</h2>
            <form onSubmit={onUpdate} className="space-y-4">
              <div>
                <label htmlFor="dept-select" className="block text-sm font-medium text-slate-800">
                  Department (Correction / Reassign)
                </label>
                <select
                  id="dept-select"
                  value={departmentId}
                  onChange={(e) => {
                    setDepartmentId(e.target.value);
                    if (e.target.value !== complaint.department_id) {
                      setAssigneeId("");
                    }
                  }}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="st-select" className="block text-sm font-medium text-slate-800">
                  Status
                </label>
                <select
                  id="st-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ComplaintStatus)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="submitted">Submitted</option>
                  <option value="assigned">Assigned</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              <div>
                <label htmlFor="pr-select" className="block text-sm font-medium text-slate-800">
                  Priority
                </label>
                <select
                  id="pr-select"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>

              <div>
                <label htmlFor="as-select" className="block text-sm font-medium text-slate-800">
                  Assign Officer
                </label>
                <select
                  id="as-select"
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">Unassigned</option>
                  {officers.map((o) => (
                    <option key={o.id} value={String(o.id)}>
                      {o.full_name} {o.ward ? `(${o.ward.split(" ")[0]})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <TextAreaField
                id="officer-note"
                label="Inspection / Action Note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Dispatched repair crew, pothole cold-mix patching scheduled."
              />

              {error && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  {error}
                </div>
              )}

              {savedMsg && (
                <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-xs text-green-800">
                  {savedMsg}
                </div>
              )}

              <Button type="submit" fullWidth loading={saving}>
                Save Update
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
