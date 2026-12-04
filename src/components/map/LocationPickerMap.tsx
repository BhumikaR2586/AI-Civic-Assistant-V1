import "leaflet/dist/leaflet.css";
import { useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { Button } from "@/components/ui/Button";
import { CrosshairIcon, MapPinIcon, SearchIcon } from "@/components/icons";
import { MUMBAI_CENTER, makePinIcon } from "./mapIcons";

export type LocationPickSource = "gps" | "search" | "map";

export interface PickedLocation {
  latitude: number;
  longitude: number;
  address?: string;
  landmark?: string;
  source: LocationPickSource;
}

interface Props {
  latitude: number | null;
  longitude: number | null;
  onChange: (coords: PickedLocation) => void;
}

interface NominatimAddress {
  road?: string;
  pedestrian?: string;
  neighbourhood?: string;
  suburb?: string;
  city_district?: string;
  city?: string;
  amenity?: string;
  building?: string;
  shop?: string;
  railway?: string;
  station?: string;
  attraction?: string;
}

function formatReverseAddress(
  data: { display_name?: string; address?: NominatimAddress },
): { address?: string; landmark?: string } {
  const a = data.address;
  if (a) {
    const streetParts = [
      a.road || a.pedestrian,
      a.neighbourhood,
      a.suburb || a.city_district || a.city,
    ].filter((part, idx, arr): part is string => Boolean(part) && arr.indexOf(part) === idx);
    const landmark = a.amenity || a.railway || a.station || a.building || a.shop || a.attraction;
    if (streetParts.length > 0) {
      return { address: streetParts.join(", "), landmark };
    }
    if (data.display_name) {
      return {
        address: data.display_name.split(",").slice(0, 3).map((s) => s.trim()).filter(Boolean).join(", "),
        landmark,
      };
    }
    return { landmark };
  }
  if (data.display_name) {
    return {
      address: data.display_name.split(",").slice(0, 3).map((s) => s.trim()).filter(Boolean).join(", "),
    };
  }
  return {};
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

  async function reverseGeocode(
    lat: number,
    lng: number,
  ): Promise<{ address?: string; landmark?: string }> {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${lat}&lon=${lng}`,
        { headers: { Accept: "application/json" } },
      );
      if (!res.ok) return {};
      const data = (await res.json()) as { display_name?: string; address?: NominatimAddress };
      return formatReverseAddress(data);
    } catch {
      return {};
    }
  }

  async function pick(
    lat: number,
    lng: number,
    source: LocationPickSource,
    shouldCenter = false,
  ) {
    const roundedLat = Number(lat.toFixed(6));
    const roundedLng = Number(lng.toFixed(6));
    if (shouldCenter) setFocusCenter([roundedLat, roundedLng]);
    onChange({ latitude: roundedLat, longitude: roundedLng, source });
    const geo = await reverseGeocode(roundedLat, roundedLng);
    const resolvedAddress =
      geo.address ??
      (source === "gps" ? `GPS (${roundedLat.toFixed(5)}, ${roundedLng.toFixed(5)})` : undefined);
    if (resolvedAddress || geo.landmark) {
      onChange({
        latitude: roundedLat,
        longitude: roundedLng,
        address: resolvedAddress,
        landmark: geo.landmark,
        source,
      });
    }
  }

  async function findAddress() {
    const q = search.trim();
    if (!q || searching) return;
    setSearching(true);
    setHint(null);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&countrycodes=in&q=${encodeURIComponent(
        q.toLowerCase().includes("mumbai") ? q : `${q}, Mumbai`,
      )}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      const rows = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
        address?: NominatimAddress;
      }>;
      if (!rows.length) {
        setHint("Location not found. Try a street or neighborhood name, or click directly on the map.");
        return;
      }
      const lat = Number(Number(rows[0].lat).toFixed(6));
      const lng = Number(Number(rows[0].lon).toFixed(6));
      const formatted = formatReverseAddress(rows[0]);
      setFocusCenter([lat, lng]);
      onChange({
        latitude: lat,
        longitude: lng,
        address: formatted.address ?? rows[0].display_name,
        landmark: formatted.landmark,
        source: "search",
      });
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
        void pick(pos.coords.latitude, pos.coords.longitude, "gps", true);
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
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
          />
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={searching}
            onClick={() => void findAddress()}
          >
            Find on map
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={locating}
            leftIcon={!locating ? <CrosshairIcon className="h-3.5 w-3.5 text-primary-600" /> : undefined}
            onClick={useGps}
          >
            Use GPS
          </Button>
        </div>
      </div>

      {hint && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
          {hint}
        </p>
      )}

      <div className="h-64 w-full overflow-hidden rounded-xl border border-slate-200 shadow-inner">
        <MapContainer center={markerPos ?? MUMBAI_CENTER} zoom={12} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickHandler onPick={(lat, lng) => void pick(lat, lng, "map")} />
          {focusCenter && <Recenter center={focusCenter} />}
          {markerPos && (
            <Marker
              position={markerPos}
              icon={pickerIcon}
              draggable
              eventHandlers={{
                dragend(e) {
                  const pos = e.target.getLatLng();
                  void pick(pos.lat, pos.lng, "map");
                },
              }}
            />
          )}
        </MapContainer>
      </div>

      <div className="flex items-center gap-1.5 text-xs text-slate-600">
        <MapPinIcon className={`h-3.5 w-3.5 shrink-0 ${markerPos ? "text-primary-600" : "text-slate-400"}`} />
        <span>
          {markerPos ? (
            <>
              Pinned at <span className="font-mono font-medium text-slate-800">{markerPos[0].toFixed(5)}, {markerPos[1].toFixed(5)}</span> (drag pin or click map to adjust)
            </>
          ) : (
            "Click anywhere on the map, search an area, or use GPS to attach exact coordinates."
          )}
        </span>
      </div>
    </div>
  );
}
