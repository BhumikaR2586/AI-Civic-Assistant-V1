import "leaflet/dist/leaflet.css";
import { useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { Button } from "@/components/ui/Button";
import { MUMBAI_CENTER, makePinIcon } from "./mapIcons";

interface Props {
  latitude: number | null;
  longitude: number | null;
  onChange: (coords: { latitude: number; longitude: number; address?: string }) => void;
}

function Recenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, Math.max(map.getZoom(), 14));
  }, [center, map]);
  return null;
}

function ClickHandler({
  onPick,
}: {
  onPick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

const pickerIcon = makePinIcon("#16688A");

export function LocationPickerMap({ latitude, longitude, onChange }: Props) {
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [focusCenter, setFocusCenter] = useState<[number, number] | null>(null);

  async function reverseGeocode(lat: number, lng: number): Promise<string | undefined> {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
        { headers: { Accept: "application/json" } },
      );
      if (!res.ok) return undefined;
      const data = (await res.json()) as { display_name?: string };
      return data.display_name;
    } catch {
      return undefined;
    }
  }

  async function pick(lat: number, lng: number, shouldCenter = false) {
    const roundedLat = Number(lat.toFixed(6));
    const roundedLng = Number(lng.toFixed(6));
    if (shouldCenter) setFocusCenter([roundedLat, roundedLng]);
    onChange({ latitude: roundedLat, longitude: roundedLng });
    const addr = await reverseGeocode(roundedLat, roundedLng);
    if (addr) {
      onChange({ latitude: roundedLat, longitude: roundedLng, address: addr });
    }
  }

  async function findAddress() {
    const q = search.trim();
    if (!q || searching) return;
    setSearching(true);
    setHint(null);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(
        q.toLowerCase().includes("mumbai") ? q : `${q}, Mumbai`,
      )}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      const rows = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
      if (!rows.length) {
        setHint("Location not found. Try a street or neighborhood name, or click directly on the map.");
        return;
      }
      const lat = Number(Number(rows[0].lat).toFixed(6));
      const lng = Number(Number(rows[0].lon).toFixed(6));
      setFocusCenter([lat, lng]);
      onChange({ latitude: lat, longitude: lng, address: rows[0].display_name });
    } catch {
      setHint("Address search unavailable. Click on the map to drop a pin.");
    } finally {
      setSearching(false);
    }
  }

  function useGps() {
    if (!("geolocation" in navigator)) {
      setHint("GPS geolocation is not supported in this browser.");
      return;
    }
    setLocating(true);
    setHint(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        void pick(pos.coords.latitude, pos.coords.longitude, true);
      },
      () => {
        setLocating(false);
        setHint("Could not get your GPS location. Please click on the map to place a pin.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  const markerPos: [number, number] | null =
    latitude !== null && longitude !== null ? [latitude, longitude] : null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void findAddress();
            }
          }}
          placeholder="Search Mumbai area or landmark (e.g. Dadar TT)"
          className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400"
        />
        <div className="flex gap-2">
          <Button type="button" variant="secondary" size="sm" loading={searching} onClick={() => void findAddress()}>
            Find on map
          </Button>
          <Button type="button" variant="secondary" size="sm" loading={locating} onClick={useGps}>
            Use GPS
          </Button>
        </div>
      </div>

      {hint && <p className="text-xs text-amber-800">{hint}</p>}

      <div className="h-64 w-full overflow-hidden rounded-xl border border-slate-300">
        <MapContainer center={markerPos ?? MUMBAI_CENTER} zoom={12} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickHandler onPick={(lat, lng) => void pick(lat, lng)} />
          {focusCenter && <Recenter center={focusCenter} />}
          {markerPos && (
            <Marker
              position={markerPos}
              icon={pickerIcon}
              draggable
              eventHandlers={{
                dragend(e) {
                  const pos = e.target.getLatLng();
                  void pick(pos.lat, pos.lng);
                },
              }}
            />
          )}
        </MapContainer>
      </div>

      <p className="text-xs text-slate-600">
        {markerPos
          ? `Pinned coordinates: ${markerPos[0].toFixed(5)}, ${markerPos[1].toFixed(5)} (drag pin or click map to adjust)`
          : "Click anywhere on the map, search an area, or use GPS to attach exact coordinates."}
      </p>
    </div>
  );
}
