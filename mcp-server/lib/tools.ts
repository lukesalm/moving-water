import { addDays, getTides, NoaaError, offsetLookup, type TideEvent } from "./noaa";
import { dayConditions } from "./bite/conditions";
import { findSpecies, rateSpecies, scoreWindow, SPECIES } from "./bite/score";
import { solunarDay, type SolunarDay } from "./solunar";
import {
  getStation,
  nearestStations,
  searchStations,
  type Station,
  type StationHit,
} from "./stations";

export class ToolInputError extends Error {}

const SOURCE = "Tide predictions: NOAA CO-OPS. Solunar periods: computed from sun and moon positions.";

function stationSummary(s: StationHit) {
  return {
    station_id: s.id,
    name: s.name,
    state: s.state || undefined,
    latitude: s.lat,
    longitude: s.lng,
    distance_miles:
      s.distanceMiles === undefined ? undefined : Math.round(s.distanceMiles * 10) / 10,
  };
}

/** Today's date at the station, from its standard-time offset. */
function todayAt(station: Station): string {
  return new Date(Date.now() + station.utcOffsetStd * 3_600_000)
    .toISOString()
    .slice(0, 10);
}

function checkDate(date: string | undefined): void {
  if (date === undefined) return;
  const ok =
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date + "T00:00:00Z")) &&
    new Date(date + "T00:00:00Z").toISOString().slice(0, 10) === date;
  if (!ok) throw new ToolInputError(`"${date}" is not a valid date. Use YYYY-MM-DD.`);
}

function resolveStation(args: {
  station_id?: string;
  latitude?: number;
  longitude?: number;
}): { station: StationHit; lat: number; lng: number } {
  if (args.station_id) {
    const station = getStation(args.station_id);
    if (!station) {
      throw new ToolInputError(
        `No NOAA tide station has the ID "${args.station_id}". Use find_tide_stations to look one up.`,
      );
    }
    return {
      station,
      lat: args.latitude ?? station.lat,
      lng: args.longitude ?? station.lng,
    };
  }
  if (args.latitude !== undefined && args.longitude !== undefined) {
    const [station] = nearestStations(args.latitude, args.longitude, 1);
    return { station, lat: args.latitude, lng: args.longitude };
  }
  throw new ToolInputError(
    "Give either a station_id, or both latitude and longitude.",
  );
}

export function findTideStations(args: {
  query?: string;
  latitude?: number;
  longitude?: number;
  limit?: number;
}) {
  const limit = args.limit ?? 5;
  const hasPoint = args.latitude !== undefined && args.longitude !== undefined;
  if (!hasPoint && !args.query?.trim()) {
    throw new ToolInputError(
      "Give a place name in query, or both latitude and longitude.",
    );
  }
  const hits = hasPoint
    ? nearestStations(args.latitude!, args.longitude!, limit)
    : searchStations(args.query!, limit);
  return {
    stations: hits.map(stationSummary),
    note:
      hits.length === 0
        ? "No station name matched. Try a nearby town, or pass latitude and longitude for the fishing spot instead."
        : hasPoint
          ? "Sorted by distance from the point. The closest gauge to where someone actually fishes is often not the nearest city's headline station."
          : "Matched by name. For a specific fishing spot, searching by latitude and longitude is more accurate.",
  };
}

function tideRow(e: TideEvent) {
  return {
    time_local: e.local,
    type: e.type,
    height_ft: e.heightFt,
  };
}

async function tidesFor(station: Station, start: string, days: number) {
  try {
    return await getTides(station.id, start, addDays(start, days - 1));
  } catch (err) {
    if (err instanceof NoaaError) throw new ToolInputError(err.message);
    throw err;
  }
}

function utcOffsetLabel(minutes: number): string {
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  const h = String(Math.floor(abs / 60)).padStart(2, "0");
  const m = String(abs % 60).padStart(2, "0");
  return `UTC${sign}${h}:${m}`;
}

/** Offset lookup plus a readable label and a note if the clocks change in range. */
function timeInfo(events: TideEvent[], station: Station, start: string, days: number) {
  const offsetAt = offsetLookup(events, station.utcOffsetStd * 60);
  const noonOffset = (date: string) => {
    const approx = Date.parse(date + "T12:00:00Z");
    return offsetAt(approx - offsetAt(approx) * 60_000);
  };
  const first = noonOffset(start);
  let change: string | undefined;
  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    const midnight = Date.parse(date + "T00:00:00Z");
    const before = offsetAt(midnight - first * 60_000 - 3_600_000);
    if (noonOffset(date) !== before) {
      change = `Clocks change on ${date} (to ${utcOffsetLabel(noonOffset(date))}). All times are the local wall-clock time in force at that moment.`;
      break;
    }
  }
  return {
    offsetAt,
    label: `Station local time (${utcOffsetLabel(first)})`,
    change,
  };
}

/** Events whose local date falls inside the requested range. */
function inRange(events: TideEvent[], start: string, days: number): TideEvent[] {
  const end = addDays(start, days - 1);
  return events.filter((e) => {
    const d = e.local.slice(0, 10);
    return d >= start && d <= end;
  });
}

export async function getTidePredictions(args: {
  station_id?: string;
  latitude?: number;
  longitude?: number;
  start_date?: string;
  days?: number;
}) {
  checkDate(args.start_date);
  const { station } = resolveStation(args);
  const days = args.days ?? 1;
  const start = args.start_date ?? todayAt(station);
  const all = await tidesFor(station, start, days);
  const time = timeInfo(all, station, start, days);

  const byDay = new Map<string, ReturnType<typeof tideRow>[]>();
  for (let i = 0; i < days; i++) byDay.set(addDays(start, i), []);
  for (const e of inRange(all, start, days)) byDay.get(e.local.slice(0, 10))?.push(tideRow(e));

  return {
    station: stationSummary(station),
    time_zone: time.label,
    daylight_saving_note: time.change,
    datum: "MLLW (mean lower low water), heights in feet",
    days: [...byDay].map(([date, tides]) => ({ date, tides })),
    source: "NOAA CO-OPS tide predictions",
  };
}

function solunarRow(d: SolunarDay) {
  return {
    date: d.date,
    sunrise: d.sunrise,
    sunset: d.sunset,
    moonrise: d.moonrise,
    moonset: d.moonset,
    moon_phase: d.moonPhase,
    moon_illumination_pct: d.moonIlluminationPct,
    major_periods: d.periods
      .filter((p) => p.kind === "major")
      .map(({ event, start, peak, end }) => ({ event, start, peak, end })),
    minor_periods: d.periods
      .filter((p) => p.kind === "minor")
      .map(({ event, start, peak, end }) => ({ event, start, peak, end })),
  };
}

export async function getSolunarPeriods(args: {
  station_id?: string;
  latitude?: number;
  longitude?: number;
  start_date?: string;
  days?: number;
}) {
  checkDate(args.start_date);
  const { station, lat, lng } = resolveStation(args);
  const days = args.days ?? 1;
  const start = args.start_date ?? todayAt(station);
  // Tide events are fetched only to learn the true local UTC offset per day.
  const time = timeInfo(await tidesFor(station, start, days), station, start, days);

  const out = [];
  for (let i = 0; i < days; i++) {
    out.push(solunarRow(solunarDay(addDays(start, i), lat, lng, time.offsetAt)));
  }
  return {
    location: { latitude: lat, longitude: lng },
    time_zone_from_station: stationSummary(station),
    time_zone: time.label,
    daylight_saving_note: time.change,
    days: out,
    method:
      "Major periods are two hours centred on the moon's upper and lower transit. Minor periods are one hour centred on moonrise and moonset.",
    source: "Computed from sun and moon positions",
  };
}

export async function getFishingDay(args: {
  station_id?: string;
  latitude?: number;
  longitude?: number;
  start_date?: string;
  days?: number;
}) {
  checkDate(args.start_date);
  const { station, lat, lng } = resolveStation(args);
  const days = args.days ?? 1;
  const start = args.start_date ?? todayAt(station);
  const all = await tidesFor(station, start, days);
  const time = timeInfo(all, station, start, days);

  const out = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    const sol = solunarRow(solunarDay(date, lat, lng, time.offsetAt));
    out.push({
      ...sol,
      tides: all.filter((e) => e.local.startsWith(date)).map(tideRow),
    });
  }
  return {
    station: stationSummary(station),
    location: { latitude: lat, longitude: lng },
    time_zone: time.label,
    daylight_saving_note: time.change,
    datum: "MLLW (mean lower low water), heights in feet",
    days: out,
    note: "This is timing data only. It does not include weather, and it is not a species-specific bite score.",
    source: SOURCE,
  };
}

/**
 * Hourly bite score for one species on one day.
 * Only exposed by the server once lib/bite/score.ts is ported from the app.
 */
export async function getBiteScore(args: {
  species: string;
  station_id?: string;
  latitude?: number;
  longitude?: number;
  date?: string;
}) {
  checkDate(args.date);
  const species = findSpecies(args.species);
  if (!species) {
    throw new ToolInputError(
      `"${args.species}" is not a species Moving Water scores. Available: ${SPECIES.map((s) => s.name).join(", ")}.`,
    );
  }
  const { station, lat, lng } = resolveStation(args);
  const date = args.date ?? todayAt(station);
  const all = await tidesFor(station, date, 1);
  const time = timeInfo(all, station, date, 1);
  const day = solunarDay(date, lat, lng, time.offsetAt);

  const windows = dayConditions(day, all, time.offsetAt).map((c) => {
    const { score, inSeason } = scoreWindow(species, c);
    return {
      start: c.start,
      end: c.end,
      score,
      in_season: inSeason,
      tide: c.tide ? `${c.tide.direction}, ${Math.round(c.tide.stage * 100)}% through` : null,
      solunar: c.solunar,
      light: c.light,
    };
  });
  const best = [...windows].sort((a, b) => b.score - a.score).slice(0, 3);

  return {
    species: species.name,
    difficulty: rateSpecies(species).difficulty,
    station: stationSummary(station),
    date,
    time_zone: time.label,
    best_windows: best,
    windows,
    meaning:
      "The score is how good a window is for this species at this spot relative to that species' own best, not the chance of landing one. Difficulty is separate. The species numbers are informed heuristics, not measured data, and weather is not included.",
    source: SOURCE,
  };
}
