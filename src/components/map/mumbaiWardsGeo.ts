import type { FeatureCollection, Polygon } from "geojson";

/**
 * Approximate Mumbai BMC Ward zone polygons for officer map context.
 */
export const MUMBAI_WARD_ZONES: FeatureCollection<Polygon, { ward: string; label: string }> = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { ward: "A-D", label: "South Mumbai (Wards A, B, C, D)" },
      geometry: {
        type: "Polygon",
        coordinates: [[[72.795, 18.895], [72.848, 18.895], [72.848, 18.972], [72.795, 18.972], [72.795, 18.895]]],
      },
    },
    {
      type: "Feature",
      properties: { ward: "E-F-G", label: "Island City Central (Wards E, F/S, F/N, G/S, G/N)" },
      geometry: {
        type: "Polygon",
        coordinates: [[[72.812, 18.972], [72.875, 18.972], [72.875, 19.048], [72.812, 19.048], [72.812, 18.972]]],
      },
    },
    {
      type: "Feature",
      properties: { ward: "H", label: "Bandra / Khar / Santacruz (Wards H/W, H/E)" },
      geometry: {
        type: "Polygon",
        coordinates: [[[72.818, 19.048], [72.875, 19.048], [72.875, 19.092], [72.818, 19.092], [72.818, 19.048]]],
      },
    },
    {
      type: "Feature",
      properties: { ward: "K", label: "Andheri / Juhu / Jogeshwari (Wards K/W, K/E)" },
      geometry: {
        type: "Polygon",
        coordinates: [[[72.812, 19.092], [72.890, 19.092], [72.890, 19.148], [72.812, 19.148], [72.812, 19.092]]],
      },
    },
    {
      type: "Feature",
      properties: { ward: "P-R", label: "Western Suburbs North (Goregaon, Malad, Kandivali, Borivali, Dahisar)" },
      geometry: {
        type: "Polygon",
        coordinates: [[[72.815, 19.148], [72.890, 19.148], [72.890, 19.268], [72.815, 19.268], [72.815, 19.148]]],
      },
    },
    {
      type: "Feature",
      properties: { ward: "L-M", label: "Kurla / Chembur / Govandi (Wards L, M/W, M/E)" },
      geometry: {
        type: "Polygon",
        coordinates: [[[72.875, 19.035], [72.950, 19.035], [72.950, 19.085], [72.875, 19.085], [72.875, 19.035]]],
      },
    },
    {
      type: "Feature",
      properties: { ward: "N-S-T", label: "Eastern Suburbs (Ghatkopar, Powai, Bhandup, Mulund)" },
      geometry: {
        type: "Polygon",
        coordinates: [[[72.890, 19.085], [72.975, 19.085], [72.975, 19.195], [72.890, 19.195], [72.890, 19.085]]],
      },
    },
  ],
};
