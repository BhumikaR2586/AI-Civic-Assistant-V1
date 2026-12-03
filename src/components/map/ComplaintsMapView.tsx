import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import { Link } from "react-router-dom";
import type { ComplaintMapPin } from "@/api/types";
import { MUMBAI_CENTER, PRIORITY_BADGE, STATUS_COLORS, makePinIcon } from "./mapIcons";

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

export function ComplaintsMapView({ pins, heightClass = "h-[520px]", onSelectPin }: Props) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
        {(Object.keys(STATUS_COLORS) as Array<keyof typeof STATUS_COLORS>).map((status) => (
          <span key={status} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-3 rounded-full border border-white shadow-sm"
              style={{ backgroundColor: STATUS_COLORS[status].hex }}
            />
            {STATUS_COLORS[status].label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 text-red-800">
          <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-red-800" />
          High priority
        </span>
      </div>

      <div className={`${heightClass} w-full overflow-hidden rounded-xl border border-slate-200 shadow-sm`}>
        <MapContainer center={MUMBAI_CENTER} zoom={12} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitBounds pins={pins} />
          {pins.map((p) => {
            const st = STATUS_COLORS[p.status];
            const icon = makePinIcon(st.hex, p.priority === "high" && p.status !== "resolved");
            return (
              <Marker key={p.id} position={[p.latitude, p.longitude]} icon={icon}>
                <Popup maxWidth={290}>
                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-primary-800">
                        {p.reference_no}
                      </span>
                      <span className={`rounded border px-1.5 py-0.5 text-[11px] font-medium ${st.badge}`}>
                        {st.label}
                      </span>
                    </div>
                    <p className="font-semibold text-slate-900">{p.title}</p>
                    <p className="text-xs text-slate-600">{p.location_text}</p>
                    {p.ward && <p className="text-xs text-slate-500">Ward: {p.ward}</p>}
                    <div className="flex items-center justify-between pt-1">
                      <span className={`rounded border px-1.5 py-0.5 text-[11px] capitalize ${PRIORITY_BADGE[p.priority]}`}>
                        {p.priority} priority
                      </span>
                      {onSelectPin ? (
                        <button
                          type="button"
                          onClick={() => onSelectPin(p)}
                          className="text-xs font-semibold text-primary-700 hover:underline"
                        >
                          Open case →
                        </button>
                      ) : (
                        <Link
                          to={`/officer/complaints/${p.id}`}
                          className="text-xs font-semibold text-primary-700 hover:underline"
                        >
                          Open case →
                        </Link>
                      )}
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
}
