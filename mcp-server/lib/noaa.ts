/**
 * NOAA CO-OPS tide predictions. Public service, no key required.
 * https://api.tidesandcurrents.noaa.gov/api/prod/
 */

const BASE = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter";

export interface TideEvent {
  /** Station-local wall-clock time, "YYYY-MM-DD HH:MM". */
  local: string;
  /** Same instant in UTC, ISO 8601. */
  utc: string;
  type: "high" | "low";
  /** Height in feet above MLLW. */
  heightFt: number;
  /** Local minus UTC at this instant, in minutes (includes daylight saving). */
  utcOffsetMinutes: number;
}

interface NoaaRow {
  t: string;
  v: string;
  type: "H" | "L";
}

export class NoaaError extends Error {}

async function fetchHiLo(
  station: string,
  begin: string,
  end: string,
  timeZone: "gmt" | "lst_ldt",
): Promise<NoaaRow[]> {
  const params = new URLSearchParams({
    product: "predictions",
    application: "MovingWaterMCP",
    station,
    begin_date: begin.replaceAll("-", ""),
    end_date: end.replaceAll("-", ""),
    datum: "MLLW",
    units: "english",
    interval: "hilo",
    time_zone: timeZone,
    format: "json",
  });
  let res: Response;
  try {
    res = await fetch(`${BASE}?${params}`, {
      signal: AbortSignal.timeout(15_000),
      // Predictions are deterministic, so a day of caching is safe.
      next: { revalidate: 86_400 },
    } as RequestInit);
  } catch {
    throw new NoaaError("NOAA's tide service did not respond. Try again shortly.");
  }
  if (!res.ok) {
    throw new NoaaError(`NOAA's tide service returned HTTP ${res.status}.`);
  }
  const body = (await res.json()) as {
    predictions?: NoaaRow[];
    error?: { message?: string };
  };
  if (body.error || !body.predictions) {
    throw new NoaaError(
      body.error?.message?.trim() ||
        "NOAA returned no predictions for that station and date range.",
    );
  }
  return body.predictions;
}

/** Parse "YYYY-MM-DD HH:MM" as if it were UTC, returning epoch milliseconds. */
function asUtcMs(t: string): number {
  return Date.parse(t.replace(" ", "T") + ":00Z");
}

/** Add whole days to a "YYYY-MM-DD" date. */
export function addDays(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * High and low tides for a station, in station-local and UTC time.
 *
 * Returns every event from the day before startDate to the day after endDate.
 * The extra days are there so the local UTC offset is known on both sides of
 * the requested range; callers filter by local date for display.
 *
 * The UTC query is padded one day further than the local one and the two are
 * matched by position, which yields the station's true UTC offset for every
 * event without needing a time zone database.
 */
export async function getTides(
  station: string,
  startDate: string,
  endDate: string,
): Promise<TideEvent[]> {
  const [local, gmt] = await Promise.all([
    fetchHiLo(station, addDays(startDate, -1), addDays(endDate, 1), "lst_ldt"),
    fetchHiLo(station, addDays(startDate, -2), addDays(endDate, 2), "gmt"),
  ]);
  if (local.length === 0) return [];

  // Find where the local series sits inside the padded UTC series: every row
  // must agree on type and height, and the local-minus-UTC difference must be
  // a plausible offset that changes by at most an hour (a daylight saving
  // switch) from one event to the next.
  const HOUR = 3_600_000;
  const aligns = (start: number): boolean => {
    if (start + local.length > gmt.length) return false;
    let prevDiff: number | null = null;
    for (let k = 0; k < local.length; k++) {
      const l = local[k];
      const g = gmt[start + k];
      if (g.type !== l.type || g.v !== l.v) return false;
      const diff = asUtcMs(l.t) - asUtcMs(g.t);
      if (Math.abs(diff) > 14 * HOUR) return false;
      if (diff % (15 * 60_000) !== 0) return false;
      if (prevDiff !== null && Math.abs(diff - prevDiff) > HOUR) return false;
      prevDiff = diff;
    }
    return true;
  };

  let start = -1;
  for (let i = 0; i + local.length <= gmt.length; i++) {
    if (aligns(i)) {
      start = i;
      break;
    }
  }
  if (start === -1) {
    throw new NoaaError("Could not determine the station's local time offset.");
  }

  return local.map((row, k) => {
    const localMs = asUtcMs(row.t);
    const utcMs = asUtcMs(gmt[start + k].t);
    return {
      local: row.t,
      utc: new Date(utcMs).toISOString(),
      type: row.type === "H" ? ("high" as const) : ("low" as const),
      heightFt: Number(row.v),
      utcOffsetMinutes: Math.round((localMs - utcMs) / 60_000),
    };
  });
}

/**
 * Build a function giving the station's UTC offset (minutes) at any instant
 * covered by the events.
 *
 * Between two events with the same offset, that offset applies. Where the
 * offset changes between consecutive events, the clocks changed at 02:00
 * local time (the US rule), so the switch instant is placed there.
 */
export function offsetLookup(
  events: TideEvent[],
  fallbackMinutes: number,
): (utcMs: number) => number {
  if (events.length === 0) return () => fallbackMinutes;
  const pts = events.map((e) => ({ ms: Date.parse(e.utc), off: e.utcOffsetMinutes }));
  const switches: { at: number; after: number }[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a.off === b.off) continue;
    // 02:00 on the old clock, on the local date of either event.
    let at = (a.ms + b.ms) / 2;
    for (const p of [a, b]) {
      const localDay = new Date(p.ms + a.off * 60_000).toISOString().slice(0, 10);
      const candidate = Date.parse(localDay + "T02:00:00Z") - a.off * 60_000;
      if (candidate > a.ms && candidate <= b.ms) at = candidate;
    }
    switches.push({ at, after: b.off });
  }
  const first = pts[0].off;
  return (utcMs: number) => {
    let off = first;
    for (const s of switches) if (utcMs >= s.at) off = s.after;
    return off;
  };
}
