import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import { useEffect, useState } from "react";
import { Circle, GeoJSON, MapContainer, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import { MarkerClusterGroup } from "leaflet.markercluster";
import { useNavigate } from "react-router-dom";
import type { ComplaintMapPin } from "@/api/types";
import { MUMBAI_CENTER, STATUS_COLORS, makePinIcon } from "./mapIcons";
import { MUMBAI_WARD_ZONES } from "./mumbaiWardsGeo";

interface Props {
  pins: ComplaintMapPin[];
  heightClass?: string;
  onSelectPin?: (pin: ComplaintMapPin) => void;
}

function FitBounds({ pins }: { pins: ComplaintMapPin[] }) {
  const map = useMap();
  useEffect(() => {
    if (pins.length === 0) {
      map.setView(MUMBAI_CENTER, 12);
      return;
    }
    const bounds = L.latLngBounds(pins.map((p) => [p.latitude, p.longitude] as [number, number]));
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
  }, [pins, map]);
  return null;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function ClusteredMarkersLayer({
  pins,
  onSelectPin,
}: {
  pins: ComplaintMapPin[];
  onSelectPin?: (pin: ComplaintMapPin) => void;
}) {
  const map = useMap();
  const navigate = useNavigate();

  useEffect(() => {
    const group = new MarkerClusterGroup({
      chunkedLoading: true,
      maxClusterRadius: 45,
      spiderfyOnMaxZoom: true,
    });

    for (const p of pins) {
      const st = STATUS_COLORS[p.status];
      const icon = makePinIcon(st.hex, p.priority === "high" && p.status !== "resolved");
      const marker = L.marker([p.latitude, p.longitude], { icon });

      const slaTag = p.sla_overdue
        ? `<span style="background:#fee2e2;color:#991b1b;padding:1px 6px;border-radius:9999px;font-size:10px;font-weight:600;">SLA Overdue</span>`
        : "";
      const supportTag =
        (p.upvotes ?? 0) > 0
          ? `<span style="background:#f1f5f9;color:#334155;padding:1px 6px;border-radius:9999px;font-size:10px;font-weight:500;">+${p.upvotes} supports</span>`
          : "";

      const container = document.createElement("div");
      container.style.minWidth = "220px";
      container.innerHTML = `
        <div style="font-family:Inter,sans-serif;font-size:13px;line-height:1.45;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:5px;">
            <span style="font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;color:#12536E;">${escapeHtml(p.reference_no)}</span>
            <span style="font-size:10px;font-weight:600;padding:1px 7px;border-radius:9999px;background:${st.hex}18;color:${st.hex};">${escapeHtml(st.label)}</span>
          </div>
          <div style="font-weight:600;color:#0f172a;margin-bottom:3px;">${escapeHtml(p.title)}</div>
          <div style="font-size:11px;color:#475569;margin-bottom:4px;">${escapeHtml(p.location_text)}</div>
          ${p.ward ? `<div style="font-size:11px;color:#64748b;margin-bottom:6px;">Ward: ${escapeHtml(p.ward)}</div>` : ""}
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;">
            <span style="font-size:10px;text-transform:capitalize;padding:1px 7px;border-radius:9999px;background:#f8fafc;border:1px solid #e2e8f0;">${escapeHtml(p.priority)} priority</span>
            ${supportTag}
            ${slaTag}
          </div>
          <button type="button" data-open-case style="background:#F0F7FA;border:1px solid #B3DAE9;border-radius:8px;padding:4px 10px;color:#12536E;font-size:11px;font-weight:600;cursor:pointer;">
            Open case →
          </button>
        </div>
      `;

      const btn = container.querySelector("[data-open-case]");
      btn?.addEventListener("click", () => {
        if (onSelectPin) onSelectPin(p);
        else navigate(`/officer/complaints/${p.id}`);
      });

      marker.bindPopup(container, { maxWidth: 300 });
      group.addLayer(marker as never);
    }

    const groupLayer = group as unknown as L.Layer;
    map.addLayer(groupLayer);
    return () => {
      map.removeLayer(groupLayer);
    };
  }, [map, pins, onSelectPin, navigate]);

  return null;
}

export function ComplaintsMapView({ pins, heightClass = "h-[520px]", onSelectPin }: Props) {
  const [showWards, setShowWards] = useState(false);
  const [showHotspots, setShowHotspots] = useState(false);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600">
          {(Object.keys(STATUS_COLORS) as Array<keyof typeof STATUS_COLORS>).map((status) => (
            <span key={status} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/10"
                style={{ backgroundColor: STATUS_COLORS[status].hex }}
              />
              <span>{STATUS_COLORS[status].label}</span>
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 font-medium text-red-800">
            <span className="inline-block h-3 w-3 rounded-full border-2 border-red-800" />
            <span>High priority</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition ${
              showWards
                ? "border-primary-300 bg-primary-50 text-primary-800"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <input
              type="checkbox"
              checked={showWards}
              onChange={(e) => setShowWards(e.target.checked)}
              className="rounded border-slate-300 text-primary-600"
            />
            <span>Ward Zones</span>
          </label>
          <label
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition ${
              showHotspots
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <input
              type="checkbox"
              checked={showHotspots}
              onChange={(e) => setShowHotspots(e.target.checked)}
              className="rounded border-slate-300 text-amber-600"
            />
            <span>Hotspots</span>
          </label>
        </div>
      </div>

      <div className={`${heightClass} w-full overflow-hidden rounded-xl border border-slate-200 shadow-inner`}>
        <MapContainer center={MUMBAI_CENTER} zoom={12} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitBounds pins={pins} />

          {showWards && (
            <GeoJSON
              data={MUMBAI_WARD_ZONES}
              style={() => ({
                color: "#16688A",
                weight: 1.5,
                dashArray: "4 4",
                fillColor: "#1E7FA6",
                fillOpacity: 0.06,
              })}
              onEachFeature={(feature, layer) => {
                if (feature.properties?.label) {
                  layer.bindTooltip(String(feature.properties.label), { sticky: true });
                }
              }}
            />
          )}

          {showHotspots &&
            pins
              .filter((p) => p.status !== "resolved" && p.status !== "rejected")
              .map((p) => {
                const weight = (p.priority === "high" ? 2 : 1) + Math.min(p.upvotes ?? 0, 5) * 0.4;
                return (
                  <Circle
                    key={`heat-${p.id}`}
                    center={[p.latitude, p.longitude]}
                    radius={180 + weight * 90}
                    pathOptions={{
                      color: "transparent",
                      fillColor: p.priority === "high" ? "#dc2626" : "#f59e0b",
                      fillOpacity: 0.22,
                    }}
                  />
                );
              })}

          <ClusteredMarkersLayer pins={pins} onSelectPin={onSelectPin} />
        </MapContainer>
      </div>
    </div>
  );
}
