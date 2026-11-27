# Moving Water MCP server

A remote [Model Context Protocol](https://modelcontextprotocol.io) server that
gives AI assistants tide and solunar timing for US inshore fishing.

It is read-only, needs no account or key, and stores nothing.

## Tools

| Tool | What it returns |
| --- | --- |
| `find_tide_stations` | NOAA tide stations nearest a latitude and longitude, or matching a name |
| `get_tide_predictions` | High and low tides for a station, up to 7 days |
| `get_solunar_periods` | Major and minor solunar periods, sunrise, sunset, moon phase |
| `get_fishing_day` | Tides and solunar periods together for the same days |

Not included yet: the species bite score from the iOS app, and weather. The
bite score tool (`get_bite_score`) is wired up but hidden until the app's
scoring is ported into `lib/bite/score.ts`; that file lists the steps.

## Data

- Tides: [NOAA CO-OPS](https://tidesandcurrents.noaa.gov/) predictions, fetched
  live. `data/stations.json` is a snapshot of NOAA's tide prediction station
  list (3,502 stations) used for nearest-station lookup.
- Solunar: computed with [SunCalc](https://github.com/mourner/suncalc). Major
  periods are two hours centred on the moon's upper and lower transit; minor
  periods are one hour centred on moonrise and moonset.
- Times are station-local. The UTC offset comes from comparing NOAA's local
  and UTC predictions, so daylight saving is handled without a time zone
  database.

## Run locally

```bash
npm install
npm run dev
```

The MCP endpoint is `http://localhost:3000/mcp` (Streamable HTTP).

```bash
npm test
```

runs the unit tests, which need no network.

## Deploy

Deploy this folder to Vercel as a Next.js project with the root directory set
to `mcp-server`. The connector URL is then `https://<your-domain>/mcp`.

Live: https://moving-water-mcp.vercel.app/mcp

`LISTING.md` has draft copy for the Claude connector directory.
