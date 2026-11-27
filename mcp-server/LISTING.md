# Directory listing copy

Draft text for the Claude connector directory submission. Edit freely.

**Name:** Moving Water

**Tagline (short description):**
Tide and solunar timing for US inshore fishing.

**Description:**
Moving Water gives Claude live tide predictions and solunar periods for any
spot on the US coast, so you can ask when to fish in plain language. It finds
the NOAA tide station closest to where you actually fish, returns high and low
tides for up to a week, and lists the major and minor solunar periods with
sunrise, sunset and moon phase. Tides come from NOAA CO-OPS across 3,502
stations covering every US coast, Alaska, Hawaii and the territories. It is
read-only, needs no account, and stores nothing. Weather is not included.

**Category:** Lifestyle / Sports and outdoors (pick the closest available)

**Server URL:** https://moving-water-mcp.vercel.app/mcp

**Authentication:** None

**Example prompts:**
1. When are the high and low tides at Fort De Soto this Saturday?
2. What are the solunar major and minor periods near Key West tomorrow?
3. Which mornings this week have a falling tide around sunrise near Tierra Verde?

**Tools (all read-only):**
- `find_tide_stations` (Find tide stations)
- `get_tide_predictions` (Get tide predictions)
- `get_solunar_periods` (Get solunar periods)
- `get_fishing_day` (Get tides and solunar together)

**Documentation:** https://moving-water-mcp.vercel.app/

**Privacy policy:** https://moving-water-mcp.vercel.app/privacy

**Support contact:** lukesalm@icloud.com

**Test credentials:** Not applicable. The server has no accounts or login.

## Notes for the reviewer field

- Every tool is read-only and idempotent and carries a title and
  `readOnlyHint: true`.
- The server calls one external service, NOAA CO-OPS, a free public US
  government API that needs no key. Solunar values are computed on the server.
- No conversation data, memory or files are requested or stored.
