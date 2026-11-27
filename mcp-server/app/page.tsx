export default function Home() {
  return (
    <main>
      <h1>Moving Water connector</h1>
      <p>
        Tide and solunar timing for US inshore fishing, for AI assistants that
        support the Model Context Protocol (MCP). It is free, read-only, and
        needs no account.
      </p>

      <h2>Connect</h2>
      <p>
        Add this address to your assistant as a remote MCP server (in Claude,
        as a custom connector):
      </p>
      <p><code>https://moving-water-mcp.vercel.app/mcp</code></p>
      <p>There is nothing to sign in to.</p>

      <h2>What you can ask</h2>
      <ul>
        <li>&ldquo;When are the tides at Fort De Soto this Saturday?&rdquo;</li>
        <li>&ldquo;What are the solunar major periods near Key West tomorrow?&rdquo;</li>
        <li>&ldquo;Plan my week: which mornings have a falling tide at sunrise near Tierra Verde?&rdquo;</li>
      </ul>

      <h2>Tools</h2>
      <ul>
        <li>
          <strong>find_tide_stations</strong>: NOAA tide stations nearest a
          latitude and longitude, or matching a name. Covers 3,502 stations
          across every US coast, Alaska, Hawaii and the territories.
        </li>
        <li>
          <strong>get_tide_predictions</strong>: high and low tide times and
          heights for a station, for up to 7 days.
        </li>
        <li>
          <strong>get_solunar_periods</strong>: major and minor solunar
          periods, sunrise, sunset and moon phase, for up to 7 days.
        </li>
        <li>
          <strong>get_fishing_day</strong>: tides and solunar periods together
          for the same days.
        </li>
      </ul>

      <h2>How the numbers are made</h2>
      <ul>
        <li>
          Tides come live from NOAA CO-OPS. Predictions are harmonic, so a
          date weeks ahead is as accurate as today. Heights are feet above
          MLLW.
        </li>
        <li>
          Solunar major periods are two hours centred on the moon passing
          overhead and underfoot. Minor periods are one hour centred on
          moonrise and moonset.
        </li>
        <li>All times are local to the tide station, including daylight saving.</li>
        <li>Weather is not included.</li>
      </ul>

      <h2>Limits</h2>
      <p>
        US waters only. Tide predictions are astronomical and do not account
        for wind or storm surge. This is timing information for planning a
        fishing trip, not for navigation.
      </p>

      <p>
        <a href="/privacy">Privacy policy</a> ·{" "}
        <a href="mailto:lukesalm@icloud.com">Support</a>
      </p>
    </main>
  );
}
