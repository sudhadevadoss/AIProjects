/**
 * Live Coding Exercise — Patient Matching
 *
 * Your task: implement matchPatientToFax.
 *
 * Given a parsed fax (extracted patient fields) and a list of candidate patients,
 * return either a confident match, a ranked list of candidates, or no match.
 *
 * The shape of the return value is your call — the test harness accepts any of:
 *   - A single Patient object (confident auto-match)
 *   - An array of { patient, confidence } (candidate list)
 *   - null (no match — route to exception queue)
 *
 * Phase 1 (first 10 minutes): AI OFF.
 *   Write a first-pass implementation by hand. It does not need to work end-to-end,
 *   but it should reflect how you'd structure the problem.
 *
 * Phase 2 (remaining 30 minutes): AI ON.
 *   Use Cursor, Claude Code, Copilot, or whatever tool you use day-to-day.
 *   Share your screen including the AI interaction.
 *
 * Run the test harness at any time with:
 *   npm run exercise:test
 */

import type { ExtractedFax, Patient, MatchResult } from "./types";

export function matchPatientToFax(
  fax: ExtractedFax,
  patients: Patient[]
): MatchResult {
  // TODO: implement
  throw new Error("Not implemented");
}
