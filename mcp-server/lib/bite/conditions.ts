import type { TideEvent } from "../noaa";
import type { SolunarDay } from "../solunar";

/**
 * The conditions in one time window that a bite score is computed from.
 * Everything here is derived from tide predictions and sun and moon
 * positions; nothing is species-specific.
 */
export interface WindowConditions {
  /** Local wall-clock times, "HH:MM". */
  start: string;
  end: string;
  /** Tide state at the middle of the window, or null if it falls outside the known tide events. */
  tide: {
    direction: "rising" | "falling";
    /** How far through this rise or fall the window is, 0 (just turned) to 1 (about to turn). */
    stage: number;
    /** Estimated height in feet above MLLW, from a cosine curve between the turns. */
    estimatedHeightFt: number;
    /** Relative water movement, 0 at slack to 1 at mid-tide, from the same curve. */
    flowStrength: number;
    /** Height difference between the two turns either side, in feet. */
    rangeFt: number;
    minutesSinceTurn: number;
    minutesToNextTurn: number;
  } | null;
  /** Solunar period overlapping the middle of the window, if any. */
  solunar: "major" | "minor" | null;
  /** Dawn and dusk are the 45 minutes either side of sunrise and sunset. */
  light: "night" | "dawn" | "day" | "dusk";
  moonIlluminationPct: number;
  /** Calendar month, 1 to 12, for seasonality. */
  month: number;
}

const MIN = 60_000;
const TWILIGHT = 45 * MIN;

export function tideAt(events: TideEvent[], utcMs: number): WindowConditions["tide"] {
  let before: TideEvent | undefined;
  let after: TideEvent | undefined;
  for (const e of events) {
    const ms = Date.parse(e.utc);
    if (ms <= utcMs) before = e;
    else {
      after = e;
      break;
    }
  }
  if (!before || !after) return null;
  const a = Date.parse(before.utc);
  const b = Date.parse(after.utc);
  const stage = (utcMs - a) / (b - a);
  const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;
  return {
    direction: after.type === "high" ? "rising" : "falling",
    stage: round(stage, 3),
    estimatedHeightFt: round(
      before.heightFt + ((after.heightFt - before.heightFt) * (1 - Math.cos(Math.PI * stage))) / 2,
      2,
    ),
    flowStrength: round(Math.sin(Math.PI * stage), 3),
    rangeFt: round(Math.abs(after.heightFt - before.heightFt), 2),
    minutesSinceTurn: Math.round((utcMs - a) / MIN),
    minutesToNextTurn: Math.round((b - utcMs) / MIN),
  };
}

function lightAt(day: SolunarDay, utcMs: number): WindowConditions["light"] {
  const { sunriseUtcMs: rise, sunsetUtcMs: set } = day;
  if (rise !== null && Math.abs(utcMs - rise) <= TWILIGHT) return "dawn";
  if (set !== null && Math.abs(utcMs - set) <= TWILIGHT) return "dusk";
  if (rise !== null && set !== null) return utcMs > rise && utcMs < set ? "day" : "night";
  // Polar day or night: no rise or set to compare against.
  return rise === null && set === null ? "night" : "day";
}

/**
 * Split one local day into equal windows and describe the conditions in each.
 * @param events   Tide events covering at least the day before to the day after.
 * @param offsetAt Local minus UTC, in minutes, at a given UTC instant.
 */
export function dayConditions(
  day: SolunarDay,
  events: TideEvent[],
  offsetAt: (utcMs: number) => number,
  windowMinutes = 60,
): WindowConditions[] {
  const approxNoon = Date.parse(day.date + "T12:00:00Z");
  const noonOffset = offsetAt(approxNoon - offsetAt(approxNoon) * MIN);
  const dayStart = Date.parse(day.date + "T00:00:00Z") - noonOffset * MIN;
  const hhmm = (ms: number) => new Date(ms + offsetAt(ms) * MIN).toISOString().slice(11, 16);

  const out: WindowConditions[] = [];
  for (let t = dayStart; t < dayStart + 24 * 60 * MIN; t += windowMinutes * MIN) {
    const mid = t + (windowMinutes * MIN) / 2;
    const period = day.periods.find((p) => mid >= p.startUtcMs && mid < p.endUtcMs);
    out.push({
      start: hhmm(t),
      end: hhmm(t + windowMinutes * MIN),
      tide: tideAt(events, mid),
      solunar: period ? period.kind : null,
      light: lightAt(day, mid),
      moonIlluminationPct: day.moonIlluminationPct,
      month: Number(day.date.slice(5, 7)),
    });
  }
  return out;
}
