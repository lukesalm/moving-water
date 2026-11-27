export default function Home() {
  return (
    <main>
      <h1>Moving Water MCP server</h1>
      <p>
        Tide and solunar timing for US inshore fishing, for AI assistants that
        support the Model Context Protocol.
      </p>
      <p>
        Connect your assistant to <code>/mcp</code> on this site. No account or
        key is needed, and nothing about you is stored.
      </p>
      <h2>Tools</h2>
      <ul>
        <li><strong>find_tide_stations</strong>: nearest NOAA stations to a spot, or search by name</li>
        <li><strong>get_tide_predictions</strong>: high and low tides for up to 7 days</li>
        <li><strong>get_solunar_periods</strong>: major and minor periods, sun and moon times</li>
        <li><strong>get_fishing_day</strong>: tides and solunar together</li>
      </ul>
      <p>
        Tide predictions come from NOAA CO-OPS. Solunar periods are computed
        from sun and moon positions. Weather is not included.
      </p>
    </main>
  );
}
