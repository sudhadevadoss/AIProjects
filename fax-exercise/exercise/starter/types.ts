export type ExtractedFax = {
  /** Patient name as extracted from the fax — may be "First Last", "Last, First", have typos, nicknames, or titles */
  patientName: string | null;
  /** DOB in YYYY-MM-DD format. May be partial (YYYY-MM or YYYY only) or missing. */
  dob: string | null;
  gender: "M" | "F" | null;
  community: string | null;
  zipCode: string | null;
  phone: string | null;
  /** Raw fax body — in case you want to use it */
  rawText: string;
};

export type Patient = {
  id: string;
  firstName: string;
  lastName: string;
  dob: string;           // always YYYY-MM-DD
  sex: "male" | "female";
  community: string | null;
  zipCode: string | null;
  phone: string | null;
};

/**
 * Return shape is your call. The test harness accepts any of:
 *   - A single Patient (confident match)
 *   - An array of { patient, confidence } sorted best-first (candidate list)
 *   - null (no match — route to exception queue)
 *
 * If you return a candidate list, the harness uses confidence >= 0.85 as "auto-match"
 * for scoring purposes — but how you define confidence is up to you.
 */
export type MatchResult =
  | Patient
  | Array<{ patient: Patient; confidence: number }>
  | null;
