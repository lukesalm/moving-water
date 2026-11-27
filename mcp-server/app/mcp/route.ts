import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { BITE_SCORE_READY } from "../../lib/bite/score";
import {
  findTideStations,
  getBiteScore,
  getFishingDay,
  getSolunarPeriods,
  getTidePredictions,
  ToolInputError,
} from "../../lib/tools";

export const runtime = "nodejs";
export const maxDuration = 30;

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

/** Run a tool and turn its result, or a user-fixable error, into MCP content. */
async function respond(run: () => unknown | Promise<unknown>) {
  try {
    const result = await run();
    return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
  } catch (err) {
    if (err instanceof ToolInputError) {
      return { content: [{ type: "text" as const, text: err.message }], isError: true };
    }
    console.error(err);
    return {
      content: [
        {
          type: "text" as const,
          text: "The Moving Water server hit an unexpected error while computing this result. Nothing is wrong with the request; try it again, or try a different station or date.",
        },
      ],
      isError: true,
    };
  }
}

const place = {
  station_id: z
    .string()
    .regex(/^[0-9A-Za-z]{5,10}$/)
    .optional()
    .describe("NOAA tide station ID from find_tide_stations, for example 8726428."),
  latitude: z
    .number()
    .min(-90)
    .max(90)
    .optional()
    .describe("Latitude of the fishing spot in decimal degrees. Use with longitude instead of station_id; the nearest station is chosen automatically."),
  longitude: z
    .number()
    .min(-180)
    .max(180)
    .optional()
    .describe("Longitude of the fishing spot in decimal degrees (negative for the Americas)."),
};

const when = {
  start_date: z
    .string()
    .optional()
    .describe("First day, as YYYY-MM-DD in the station's local time. Defaults to today at the station."),
  days: z
    .number()
    .int()
    .min(1)
    .max(7)
    .optional()
    .describe("How many consecutive days to return, 1 to 7. Defaults to 1."),
};

const handler = createMcpHandler(
  (server) => {
    server.registerTool(
      "find_tide_stations",
      {
        title: "Find tide stations",
        description:
          "Find NOAA tide prediction stations in the US (all coasts, Alaska, Hawaii and territories), either nearest to a latitude and longitude or by station name. For a specific fishing spot, pass its coordinates: the closest gauge is often not the nearest city's main station.",
        inputSchema: z.object({
          query: z
            .string()
            .max(80)
            .optional()
            .describe("Station or town name to search for, for example 'Tierra Verde' or 'Key West FL'."),
          latitude: z.number().min(-90).max(90).optional().describe("Latitude in decimal degrees."),
          longitude: z.number().min(-180).max(180).optional().describe("Longitude in decimal degrees (negative for the Americas)."),
          limit: z.number().int().min(1).max(10).optional().describe("Maximum stations to return. Defaults to 5."),
        }),
        annotations: { title: "Find tide stations", ...READ_ONLY },
      },
      async (args) => respond(() => findTideStations(args)),
    );

    server.registerTool(
      "get_tide_predictions",
      {
        title: "Get tide predictions",
        description:
          "High and low tide times and heights for a NOAA station, for up to 7 days. Times are in the station's local time and heights are feet above MLLW. Predictions are harmonic, so a date weeks ahead is as accurate as today.",
        inputSchema: z.object({ ...place, ...when }),
        annotations: { title: "Get tide predictions", ...READ_ONLY },
      },
      async (args) => respond(() => getTidePredictions(args)),
    );

    server.registerTool(
      "get_solunar_periods",
      {
        title: "Get solunar periods",
        description:
          "Solunar feeding periods for a location, for up to 7 days: major periods (moon overhead and underfoot), minor periods (moonrise and moonset), plus sunrise, sunset and moon phase. Times are local to the nearest tide station.",
        inputSchema: z.object({ ...place, ...when }),
        annotations: { title: "Get solunar periods", ...READ_ONLY },
      },
      async (args) => respond(() => getSolunarPeriods(args)),
    );

    server.registerTool(
      "get_fishing_day",
      {
        title: "Get tides and solunar together",
        description:
          "Tides and solunar periods for the same location and days in one call. Use this to plan when to fish: it returns each day's high and low tides alongside the major and minor solunar periods, sunrise, sunset and moon phase. It does not include weather or a species bite score.",
        inputSchema: z.object({ ...place, ...when }),
        annotations: { title: "Get tides and solunar together", ...READ_ONLY },
      },
      async (args) => respond(() => getFishingDay(args)),
    );

    // Hidden until the app's scoring is ported into lib/bite/score.ts.
    if (BITE_SCORE_READY) {
      server.registerTool(
        "get_bite_score",
        {
          title: "Get bite score",
          description:
            "Hour-by-hour bite score for one species at a location on one day, with the best windows. The score is how good a window is for that species relative to its own best, not the chance of landing a fish; difficulty is reported separately. Based on tide, solunar, light and season. Weather is not included.",
          inputSchema: z.object({
            species: z.string().max(40).describe("Species name, for example 'snook' or 'redfish'."),
            ...place,
            date: z
              .string()
              .optional()
              .describe("Day to score, as YYYY-MM-DD in the station's local time. Defaults to today at the station."),
          }),
          annotations: { title: "Get bite score", ...READ_ONLY },
        },
        async (args) => respond(() => getBiteScore(args)),
      );
    }
  },
  {
    serverInfo: { name: "moving-water", version: "0.1.0" },
    instructions:
      "Moving Water gives tide and solunar timing for US inshore fishing. For a named spot, work out its latitude and longitude and pass those rather than a city name, so the nearest gauge is used. All times are local to the tide station. Nothing here covers weather.",
  },
);

export { handler as GET, handler as POST, handler as DELETE };
