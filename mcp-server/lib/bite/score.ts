import type { WindowConditions } from "./conditions";

/**
 * Bite scoring: NOT PORTED YET.
 *
 * The real scoring lives in the Moving Water iOS app (species tide
 * preferences, current dependence, seasonality and difficulty ratings).
 * Until that logic is ported here, BITE_SCORE_READY stays false and the
 * get_bite_score tool is not exposed by the server.
 *
 * To port it:
 *   1. Fill SPECIES with the app's species list and their parameters.
 *   2. Implement scoreWindow so it returns the same number the app shows
 *      for the same species, spot and time.
 *   3. Add cases to tests/bite.test.ts using values read off the app.
 *   4. Set BITE_SCORE_READY to true.
 */
export const BITE_SCORE_READY = false;

export interface Species {
  /** Stable identifier used in tool input, for example "snook". */
  id: string;
  name: string;
  // Scoring parameters from the app go here once ported.
}

export const SPECIES: Species[] = [];

export interface WindowScore {
  /** 0 to 100: how good this window is for this species relative to that species' own best. */
  score: number;
  /** False when the species is out of season at this spot, which the score already reflects. */
  inSeason: boolean;
}

export interface SpeciesRating {
  /** The app's difficulty tag, from "Forgiving" through "Low-percentage". Shown separately from the score. */
  difficulty: string;
}

export function findSpecies(query: string): Species | undefined {
  const q = query.trim().toLowerCase();
  return SPECIES.find((s) => s.id === q || s.name.toLowerCase() === q);
}

export function scoreWindow(_species: Species, _conditions: WindowConditions): WindowScore {
  throw new Error("Bite scoring has not been ported from the app yet.");
}

export function rateSpecies(_species: Species): SpeciesRating {
  throw new Error("Bite scoring has not been ported from the app yet.");
}
