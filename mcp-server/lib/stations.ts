import raw from "../data/stations.json";

/** [id, name, state, lat, lng, standard UTC offset in hours] */
type Row = [string, string, string, number, number, number];

export interface Station {
  id: string;
  name: string;
  state: string;
  lat: number;
  lng: number;
  /** Standard-time UTC offset in hours (no daylight saving applied). */
  utcOffsetStd: number;
}

export const STATIONS: Station[] = (raw as Row[]).map(
  ([id, name, state, lat, lng, utcOffsetStd]) => ({
    id,
    name,
    state,
    lat,
    lng,
    utcOffsetStd,
  }),
);

const BY_ID = new Map(STATIONS.map((s) => [s.id, s]));

export function getStation(id: string): Station | undefined {
  return BY_ID.get(id.trim());
}

const R_MILES = 3958.8;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceMiles(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_MILES * Math.asin(Math.sqrt(a));
}

export interface StationHit extends Station {
  distanceMiles?: number;
}

export function nearestStations(
  lat: number,
  lng: number,
  limit: number,
): StationHit[] {
  return STATIONS.map((s) => ({
    ...s,
    distanceMiles: distanceMiles(lat, lng, s.lat, s.lng),
  }))
    .sort((a, b) => a.distanceMiles! - b.distanceMiles!)
    .slice(0, limit);
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\bsaint\b/g, "st")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Name search: every word of the query must appear in "name state". */
export function searchStations(query: string, limit: number): StationHit[] {
  const words = norm(query).split(" ").filter(Boolean);
  if (words.length === 0) return [];
  const q = words.join(" ");
  return STATIONS.map((s) => {
    const hay = norm(`${s.name} ${s.state}`);
    if (!words.every((w) => hay.includes(w))) return null;
    const name = norm(s.name);
    // Exact name first, then prefix, then anything containing all the words.
    const rank = name === q ? 0 : name.startsWith(q) ? 1 : 2;
    return { s, rank };
  })
    .filter((x): x is { s: Station; rank: number } => x !== null)
    .sort((a, b) => a.rank - b.rank || a.s.name.length - b.s.name.length)
    .slice(0, limit)
    .map((x) => x.s);
}
