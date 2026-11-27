export const metadata = {
  title: "Privacy Policy — Moving Water connector",
};

export default function Privacy() {
  return (
    <main>
      <h1>Moving Water connector: Privacy Policy</h1>
      <p><em>Last updated 27 November 2026</em></p>

      <p>
        <strong>The short version:</strong> the Moving Water connector has no
        accounts, sets no cookies, runs no analytics or advertising, and does
        not keep a record of what you ask.
      </p>

      <h2>What the connector receives</h2>
      <p>
        When your AI assistant calls a Moving Water tool, it sends only the
        inputs for that tool: a tide station ID or a latitude and longitude, a
        date, and a number of days, or a place name when searching for a
        station. The connector does not receive your conversation, your name,
        your account, or any files.
      </p>

      <h2>What we store</h2>
      <p>
        Nothing. Each request is answered and discarded. There is no database
        and no user profile. Tide predictions for a station may be cached for
        up to a day to keep responses fast; the cache holds NOAA data only and
        is not linked to who asked.
      </p>

      <h2>Third-party services</h2>
      <ul>
        <li>
          <strong>NOAA CO-OPS</strong> (tidesandcurrents.noaa.gov): the
          connector requests tide predictions for a station ID and date range.
          Nothing about you is included.
        </li>
        <li>
          <strong>Vercel</strong>: hosts the connector. Like any web host, it
          keeps short-lived technical logs of requests, which can include the
          IP address the request came from. Requests made through an AI
          assistant come from that assistant&apos;s servers, not from your
          device.
        </li>
      </ul>

      <h2>Location</h2>
      <p>
        A latitude and longitude is used once, to find the nearest tide
        station and to compute sun and moon times, and is not stored. The
        connector never reads your device&apos;s location; it only sees
        coordinates your assistant chooses to send.
      </p>

      <h2>Children</h2>
      <p>
        The connector is not directed at children and collects no personal
        information from anyone.
      </p>

      <h2>Changes</h2>
      <p>
        If this policy changes, the new version will be posted on this page
        with a new date.
      </p>

      <h2>Contact</h2>
      <p>
        Questions: <a href="mailto:lukesalm@icloud.com">lukesalm@icloud.com</a>
      </p>

      <p><a href="/">Back to the connector overview</a></p>
    </main>
  );
}
