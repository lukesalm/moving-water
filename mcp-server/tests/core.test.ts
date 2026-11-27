import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { dayConditions, tideAt } from "../lib/bite/conditions";
import { BITE_SCORE_READY, scoreWindow } from "../lib/bite/score";
import { getTides, offsetLookup, type TideEvent } from "../lib/noaa";
import { solunarDay } from "../lib/solunar";
import { nearestStations, searchStations, STATIONS } from "../lib/stations";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Minutes between two "HH:MM" clock times. */
function minutesApart(a: string | null, b: string): number {
  assert.ok(a, `expected a time near ${b}`);
  const m = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  return Math.abs(m(a) - m(b));
}

test("station list is loaded", () => {
  assert.ok(STATIONS.length > 3000);
});

test("nearest station to Fort De Soto is within a mile", () => {
  const [hit] = nearestStations(27.6153, -82.7365, 1);
  assert.equal(hit.id, "8726364");
  assert.ok(hit.distanceMiles! < 1);
});

test("name search treats Saint and St. the same", () => {
  assert.equal(searchStations("saint petersburg", 1)[0].id, "8726520");
  assert.equal(searchStations("Tierra Verde", 1)[0].id, "8726428");
  assert.deepEqual(searchStations("zzzz", 5), []);
});

// St. Petersburg FL, 28 Nov 2026 (EST). Expected values were cross-checked
// against the PyEphem library; allow two minutes of difference.
test("solunar day matches an independent ephemeris", () => {
  const d = solunarDay("2026-11-28", 27.7606, -82.6269, () => -300);
  assert.ok(minutesApart(d.sunrise, "07:01") <= 2);
  assert.ok(minutesApart(d.sunset, "17:35") <= 2);
  assert.ok(minutesApart(d.moonset, "11:09") <= 2);
  assert.ok(minutesApart(d.moonrise, "22:05") <= 2);
  const majors = d.periods.filter((p) => p.kind === "major");
  assert.equal(majors.length, 2);
  assert.ok(minutesApart(majors[0].peak, "04:06") <= 2);
  assert.ok(minutesApart(majors[1].peak, "16:35") <= 2);
  assert.equal(majors[0].endUtcMs - majors[0].startUtcMs, 2 * 3_600_000);
  assert.equal(d.moonPhase, "Waning gibbous");
});

function event(utc: string, type: "high" | "low", heightFt: number, off: number): TideEvent {
  const local = new Date(Date.parse(utc) + off * 60_000).toISOString().slice(0, 16).replace("T", " ");
  return { utc, local, type, heightFt, utcOffsetMinutes: off };
}

test("offset lookup places a spring-forward switch at 02:00 local", () => {
  // 14 Mar 2027: EST until 07:00Z, EDT after.
  const at = offsetLookup(
    [
      event("2027-03-13T21:17:00.000Z", "high", 2.2, -300),
      event("2027-03-14T05:34:00.000Z", "low", -0.4, -300),
      event("2027-03-14T21:59:00.000Z", "high", 2.2, -240),
    ],
    -300,
  );
  assert.equal(at(Date.parse("2027-03-14T06:59:00Z")), -300);
  assert.equal(at(Date.parse("2027-03-14T07:00:00Z")), -240);
  assert.equal(at(Date.parse("2027-03-14T11:41:00Z")), -240);
});

test("offset lookup places a fall-back switch at 02:00 local", () => {
  // 7 Nov 2027: EDT until 06:00Z, EST after.
  const at = offsetLookup(
    [
      event("2027-11-07T02:59:00.000Z", "high", 2.0, -240),
      event("2027-11-07T07:37:00.000Z", "low", 0.2, -300),
    ],
    -300,
  );
  assert.equal(at(Date.parse("2027-11-07T05:59:00Z")), -240);
  assert.equal(at(Date.parse("2027-11-07T06:00:00Z")), -300);
});

test("offset lookup falls back when there are no events", () => {
  assert.equal(offsetLookup([], -600)(0), -600);
});

test("getTides pairs local and UTC rows to recover the offset", async () => {
  const local = [
    { t: "2026-11-27 01:58", v: "2.830", type: "H" },
    { t: "2026-11-27 10:34", v: "-0.568", type: "L" },
    { t: "2026-11-28 02:56", v: "2.658", type: "H" },
  ];
  const gmt = [
    { t: "2026-11-26 05:55", v: "2.900", type: "H" },
    { t: "2026-11-26 14:40", v: "-0.600", type: "L" },
    { t: "2026-11-27 06:58", v: "2.830", type: "H" },
    { t: "2026-11-27 15:34", v: "-0.568", type: "L" },
    { t: "2026-11-28 07:56", v: "2.658", type: "H" },
    { t: "2026-11-28 16:30", v: "-0.428", type: "L" },
  ];
  globalThis.fetch = (async (url: string | URL) => {
    const zone = new URL(String(url)).searchParams.get("time_zone");
    return new Response(JSON.stringify({ predictions: zone === "gmt" ? gmt : local }));
  }) as typeof fetch;

  const events = await getTides("8726520", "2026-11-27", "2026-11-27");
  assert.equal(events.length, 3);
  assert.deepEqual(events.map((e) => e.utcOffsetMinutes), [-300, -300, -300]);
  assert.equal(events[0].utc, "2026-11-27T06:58:00.000Z");
  assert.equal(events[1].type, "low");
  assert.equal(events[1].heightFt, -0.568);
});

test("getTides surfaces NOAA's own error message", async () => {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: { message: " No Predictions data was found. " } }))) as typeof fetch;
  await assert.rejects(getTides("0000000", "2026-11-27", "2026-11-27"), /No Predictions data was found\./);
});

const SIMPLE: TideEvent[] = [
  event("2026-06-01T00:00:00.000Z", "high", 2, 0),
  event("2026-06-01T06:00:00.000Z", "low", 0, 0),
  event("2026-06-01T12:00:00.000Z", "high", 3, 0),
];

test("tide state halfway through a fall", () => {
  const t = tideAt(SIMPLE, Date.parse("2026-06-01T03:00:00Z"));
  assert.ok(t);
  assert.equal(t.direction, "falling");
  assert.equal(t.stage, 0.5);
  assert.equal(t.estimatedHeightFt, 1);
  assert.equal(t.flowStrength, 1);
  assert.equal(t.rangeFt, 2);
  assert.equal(t.minutesToNextTurn, 180);
});

test("tide state just after a turn is near slack", () => {
  const t = tideAt(SIMPLE, Date.parse("2026-06-01T06:06:00Z"));
  assert.ok(t);
  assert.equal(t.direction, "rising");
  assert.ok(t.flowStrength < 0.1);
  assert.ok(t.estimatedHeightFt < 0.05);
});

test("tide state is null outside the known events", () => {
  assert.equal(tideAt(SIMPLE, Date.parse("2026-05-31T23:00:00Z")), null);
  assert.equal(tideAt(SIMPLE, Date.parse("2026-06-01T13:00:00Z")), null);
});

test("day conditions cover the day in hourly windows", () => {
  const offset = () => -300;
  const day = solunarDay("2026-11-28", 27.7606, -82.6269, offset);
  const windows = dayConditions(day, [], offset);
  assert.equal(windows.length, 24);
  assert.equal(windows[0].start, "00:00");
  assert.equal(windows[23].end, "00:00");
  assert.equal(windows[0].month, 11);
  // 04:00-05:00 sits inside the 03:06-05:06 major period.
  assert.equal(windows[4].solunar, "major");
  // 07:00-08:00 straddles the 07:01 sunrise.
  assert.equal(windows[7].light, "dawn");
  assert.equal(windows[12].light, "day");
  assert.equal(windows[1].light, "night");
  assert.equal(windows[0].tide, null);
});

test("bite scoring stays switched off until it is ported", () => {
  assert.equal(BITE_SCORE_READY, false);
  assert.throws(() => scoreWindow({ id: "x", name: "X" }, {} as never), /not been ported/);
});
