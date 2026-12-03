import L from "leaflet";
import type { ComplaintPriority, ComplaintStatus } from "@/api/types";

export const MUMBAI_CENTER: [number, number] = [19.076, 72.8777];

export const STATUS_COLORS: Record<ComplaintStatus, { hex: string; badge: string; label: string }> = {
  submitted: { hex: "#dc2626", badge: "bg-red-100 text-red-800 border-red-200", label: "Submitted" },
  assigned: { hex: "#2563eb", badge: "bg-blue-100 text-blue-800 border-blue-200", label: "Assigned" },
  in_progress: { hex: "#d97706", badge: "bg-amber-100 text-amber-800 border-amber-200", label: "In Progress" },
  resolved: { hex: "#16a34a", badge: "bg-green-100 text-green-800 border-green-200", label: "Resolved" },
  rejected: { hex: "#64748b", badge: "bg-slate-100 text-slate-700 border-slate-200", label: "Rejected" },
};

export const PRIORITY_BADGE: Record<ComplaintPriority, string> = {
  high: "bg-red-50 text-red-700 border-red-200",
  medium: "bg-amber-50 text-amber-800 border-amber-200",
  low: "bg-slate-100 text-slate-700 border-slate-200",
};

export function makePinIcon(color: string, highlight = false): L.DivIcon {
  const ring = highlight ? `<circle cx="16" cy="14" r="12" fill="none" stroke="#991b1b" stroke-width="2" />` : "";
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40">
      ${ring}
      <path d="M16 2C9.4 2 4 7.4 4 14c0 9.1 12 24 12 24s12-14.9 12-24c0-6.6-5.4-12-12-12z"
            fill="${color}" stroke="#ffffff" stroke-width="2" />
      <circle cx="16" cy="14" r="4.5" fill="#ffffff" />
    </svg>
  `;
  return L.divIcon({
    html: svg,
    className: "",
    iconSize: [32, 40],
    iconAnchor: [16, 39],
    popupAnchor: [0, -34],
  });
}
