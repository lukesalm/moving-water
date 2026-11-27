import * as SunCalc from "suncalc";

/**
 * Solunar tables from sun and moon positions.
 *
 * Standard solunar convention:
 *   major periods are centred on the moon's upper and lower transit
 *   (moon overhead / underfoot) and last about two hours;
 *   minor periods are centred on moonrise and moonset and last about one hour.
 */

export interface SolunarPeriod {
  kind: "major" | "minor";
  event: "moon overhead" | "moon underfoot" | "moonrise" | "moonset";
  /** Local wall-clock times, "HH:MM". A period can start before or end after midnight. */
  start: string;
  peak: string;
  end: string;
  /** The same period as UTC instants, in epoch milliseconds. */
  startUtcMs: number;
  endUtcMs: number;
}

export interface SolunarDay {
  date: string;
  sunrise: string | null;
  sunset: string | null;
  moonrise: string | null;
  moonset: string | null;
  moonPhase: string;
  /** Illuminated fraction of the moon's disc, 0 to 100. */
  moonIlluminationPct: number;
  periods: SolunarPeriod[];
  /** Sunrise and sunset as UTC instants, or null when the sun does not rise or set. */
  sunriseUtcMs: number | null;
  sunsetUtcMs: number | null;
}

const MIN = 60_000;
const MAJOR_HALF = 60 * MIN;
const MINOR_HALF = 30 * MIN;

const PHASES = [
  "New moon",
  "Waxing crescent",
  "First quarter",
  "Waxing gibbous",
  "Full moon",
  "Waning gibbous",
  "Last quarter",
  "Waning crescent",
];

/**
 * Solunar data for one local calendar day.
 * @param date     Local date, "YYYY-MM-DD".
 * @param offsetAt Local minus UTC, in minutes, at a given UTC instant.
 */
export function solunarDay(
  date: string,
  lat: number,
  lng: number,
  offsetAt: (utcMs: number) => number,
): SolunarDay {
  // Local noon as a UTC instant: safely inside the civil day we want, and
  // well clear of the 02:00 daylight saving switch.
  const approxNoon = Date.parse(date + "T12:00:00Z");
  const utcOffsetMinutes = offsetAt(approxNoon - offsetAt(approxNoon) * MIN);
  const noon = new Date(approxNoon - utcOffsetMinutes * MIN);

  // Each time is shown on the clock that was in force at that instant.
  const hhmm = (ms: number) =>
    new Date(ms + offsetAt(ms) * MIN).toISOString().slice(11, 16);
  const clock = (d: Date | null | undefined) =>
    d && !Number.isNaN(d.getTime()) ? hhmm(d.getTime()) : null;

  const instant = (d: Date | null | undefined) =>
    d && !Number.isNaN(d.getTime()) ? d.getTime() : null;

  const sun = SunCalc.getTimes(noon, lat, lng, 0, utcOffsetMinutes);
  const moon = SunCalc.getMoonTimes(noon, lat, lng, utcOffsetMinutes);
  const illum = SunCalc.getMoonIllumination(noon);

  const raw: { kind: "major" | "minor"; event: SolunarPeriod["event"]; at?: Date }[] = [
    { kind: "major", event: "moon overhead", at: moon.transit },
    { kind: "major", event: "moon underfoot", at: moon.lowerTransit },
    { kind: "minor", event: "moonrise", at: moon.rise },
    { kind: "minor", event: "moonset", at: moon.set },
  ];

  const periods = raw
    .filter((p): p is typeof p & { at: Date } => !!p.at && !Number.isNaN(p.at.getTime()))
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .map((p) => {
      const half = p.kind === "major" ? MAJOR_HALF : MINOR_HALF;
      const ms = p.at.getTime();
      return {
        kind: p.kind,
        event: p.event,
        start: hhmm(ms - half),
        peak: hhmm(ms),
        end: hhmm(ms + half),
        startUtcMs: ms - half,
        endUtcMs: ms + half,
      };
    });

  return {
    date,
    sunrise: clock(sun.sunrise),
    sunset: clock(sun.sunset),
    moonrise: clock(moon.rise),
    moonset: clock(moon.set),
    moonPhase: PHASES[Math.round(illum.phase * 8) % 8],
    moonIlluminationPct: Math.round(illum.fraction * 100),
    periods,
    sunriseUtcMs: instant(sun.sunrise),
    sunsetUtcMs: instant(sun.sunset),
  };
}
