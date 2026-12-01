import type { HrZoneBounds } from "@/lib/types";

// Where the runner's zones came from, in words.
export const ZONE_SOURCE_LABEL: Record<HrZoneBounds["source"], string> = {
  user: "your settings",
  strava: "Strava",
  max_hr: "% of max HR",
};

/** The Zone 2 floor in bpm: the lowest heart rate that counts as Zone 2. */
export function zone2Floor(zones?: HrZoneBounds | null): number | null {
  return zones?.bounds?.length === 5 ? zones.bounds[1] : null;
}

/** Bpm ranges for the Trends bands: Below Z2 (Z1), Easy (Z2), Moderate (Z3),
 * Hard (Z4+Z5). Null when the bounds are missing. */
export function bandRanges(zones?: HrZoneBounds | null) {
  if (!zones || zones.bounds.length !== 5) return null;
  const [, z2, z3, z4] = zones.bounds;
  return {
    below: `<${z2}`,
    easy: `${z2}-${z3 - 1}`,
    moderate: `${z3}-${z4 - 1}`,
    hard: `${z4}+`,
  };
}
