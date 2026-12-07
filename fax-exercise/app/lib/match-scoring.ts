/**
 * Patient Match Scoring
 *
 * Produces a composite score for how well an extracted fax patient matches
 * a candidate from the patient DB.
 *
 * Core fields: name + DOB + gender
 * Supplementary fields: community, ZIP, PCP, phone, prior sender history
 *
 * TODO: tune thresholds against production data
 * TODO: figure out what to do about reversed-name cases (Last, First vs First Last)
 */

import { compareTwoStrings } from "string-similarity";

const WEIGHTS = {
  lastName: 30,
  firstName: 25,
  dob: 40,
  gender: 5,
  community: { bonus: 8, discount: -4 },
  zip: { bonus: 8, partialBonus: 4, discount: -3 },
  pcp: { bonus: 8, discount: -3 },
  phone: { bonus: 10, discount: -5 },
  priorSender: { bonus: 12 },
};

const THRESHOLDS = {
  autoFill: 85,   // auto-suggest this patient
  candidate: 50,  // include in candidate list
};

const TITLES = new Set(["mr", "mrs", "ms", "miss", "dr", "prof", "rev"]);
const SUFFIXES = new Set([
  "jr", "sr", "ii", "iii", "iv", "v", "esq", "md", "do", "np", "rn", "phd",
]);

export function canonicalizeName(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[.,;:'"!?()]/g, "")
    .split(/\s+/)
    .filter((t) => t.length > 1)
    .filter((t) => !TITLES.has(t))
    .filter((t) => !SUFFIXES.has(t));
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export type MatchBreakdown = {
  firstNameScore: number;
  lastNameScore: number;
  dobScore: number;
  genderScore: number;
  communityScore: number;
  zipScore: number;
  pcpScore: number;
  phoneScore: number;
  priorSenderScore: number;
  coreTotal: number;
  supplementaryTotal: number;
  total: number;
};

export type ExtractedPatient = {
  name: string;
  dob?: string | null;
  gender?: string | null;
  community?: string | null;
  zipCode?: string | null;
  pcpName?: string | null;
  phone?: string | null;
};

export type CandidatePatient = {
  firstName: string;
  lastName: string;
  dob?: string | null;
  sex?: string | null;
  community?: string | null;
  zipCode?: string | null;
  pcpName?: string | null;
  phone?: string | null;
  hasPriorSenderAssociation?: boolean;
};

export function scoreCandidate(
  extracted: ExtractedPatient,
  candidate: CandidatePatient
): MatchBreakdown {
  const extractedTokens = canonicalizeName(extracted.name);
  const candidateFirst = candidate.firstName.toLowerCase();
  const candidateLast = candidate.lastName.toLowerCase();

  // --- Name scoring ---
  // Pick the best-matching token for last name, then the best *other* token for first name.
  // If the order seems reversed (Last, First), try swapping and keep whichever total is higher.
  let firstNameScore = 0;
  let lastNameScore = 0;

  if (extractedTokens.length > 0) {
    const sims = extractedTokens.map((t) => ({
      firstSim: compareTwoStrings(t, candidateFirst),
      lastSim: compareTwoStrings(t, candidateLast),
    }));

    let bestLastIdx = -1;
    let bestLast = 0;
    for (let i = 0; i < sims.length; i++) {
      if (sims[i].lastSim > bestLast) {
        bestLast = sims[i].lastSim;
        bestLastIdx = i;
      }
    }

    let bestFirstIdx = -1;
    let bestFirst = 0;
    for (let i = 0; i < sims.length; i++) {
      if (i === bestLastIdx) continue;
      if (sims[i].firstSim > bestFirst) {
        bestFirst = sims[i].firstSim;
        bestFirstIdx = i;
      }
    }

    if (bestLastIdx >= 0 && bestFirstIdx >= 0) {
      const swappedFirst = sims[bestLastIdx].firstSim;
      const swappedLast = sims[bestFirstIdx].lastSim;
      const current = bestFirst * WEIGHTS.firstName + bestLast * WEIGHTS.lastName;
      const swapped = swappedFirst * WEIGHTS.firstName + swappedLast * WEIGHTS.lastName;

      if (swapped > current) {
        firstNameScore = swappedFirst;
        lastNameScore = swappedLast;
      } else {
        firstNameScore = bestFirst;
        lastNameScore = bestLast;
      }
    } else if (bestLastIdx >= 0) {
      lastNameScore = bestLast;
      firstNameScore = sims[bestLastIdx].firstSim;
    }
  }

  // --- DOB scoring ---
  // Full match > month+year match > year-only match.
  let dobScore = 0;
  if (extracted.dob && candidate.dob) {
    if (extracted.dob === candidate.dob) {
      dobScore = 1.0;
    } else if (extracted.dob.slice(0, 7) === candidate.dob.slice(0, 7)) {
      dobScore = 0.5;
    } else if (extracted.dob.slice(0, 4) === candidate.dob.slice(0, 4)) {
      dobScore = 0.25;
    }
  }

  // --- Gender ---
  let genderScore = 0;
  if (extracted.gender && candidate.sex) {
    const e = extracted.gender.toLowerCase();
    const c = candidate.sex.toLowerCase();
    if (((e === "m" || e === "male") && c === "male") ||
        ((e === "f" || e === "female") && c === "female")) {
      genderScore = 1.0;
    }
  }

  const coreTotal =
    firstNameScore * WEIGHTS.firstName +
    lastNameScore * WEIGHTS.lastName +
    dobScore * WEIGHTS.dob +
    genderScore * WEIGHTS.gender;

  // --- Supplementary: community ---
  let communityScore = 0;
  if (extracted.community && candidate.community) {
    const sim = compareTwoStrings(
      extracted.community.toLowerCase(),
      candidate.community.toLowerCase()
    );
    if (sim > 0.6) communityScore = WEIGHTS.community.bonus;
    else if (sim < 0.3) communityScore = WEIGHTS.community.discount;
  }

  // --- Supplementary: ZIP ---
  let zipScore = 0;
  if (extracted.zipCode && candidate.zipCode) {
    const e = extracted.zipCode.replace(/\D/g, "").slice(0, 5);
    const c = candidate.zipCode.replace(/\D/g, "").slice(0, 5);
    if (e.length >= 5 && c.length >= 5) {
      if (e === c) zipScore = WEIGHTS.zip.bonus;
      else if (e.slice(0, 3) === c.slice(0, 3)) zipScore = WEIGHTS.zip.partialBonus;
      else zipScore = WEIGHTS.zip.discount;
    }
  }

  // --- Supplementary: PCP ---
  let pcpScore = 0;
  if (extracted.pcpName && candidate.pcpName) {
    const et = canonicalizeName(extracted.pcpName);
    const ct = canonicalizeName(candidate.pcpName);
    if (et.length > 0 && ct.length > 0) {
      let best = 0;
      for (const a of et) for (const b of ct) {
        best = Math.max(best, compareTwoStrings(a, b));
      }
      if (best > 0.8) pcpScore = WEIGHTS.pcp.bonus;
      else if (best < 0.3) pcpScore = WEIGHTS.pcp.discount;
    }
  }

  // --- Supplementary: phone ---
  let phoneScore = 0;
  if (extracted.phone && candidate.phone) {
    const e = normalizePhone(extracted.phone);
    const c = normalizePhone(candidate.phone);
    if (e.length >= 7 && c.length >= 7) {
      if (e === c) phoneScore = WEIGHTS.phone.bonus;
      else if (e.slice(-7) === c.slice(-7)) phoneScore = WEIGHTS.phone.bonus - 2;
      else phoneScore = WEIGHTS.phone.discount;
    }
  }

  const priorSenderScore = candidate.hasPriorSenderAssociation
    ? WEIGHTS.priorSender.bonus
    : 0;

  const supplementaryTotal = communityScore + zipScore + pcpScore + phoneScore + priorSenderScore;
  const total = coreTotal + supplementaryTotal;

  return {
    firstNameScore: Math.round(firstNameScore * WEIGHTS.firstName),
    lastNameScore: Math.round(lastNameScore * WEIGHTS.lastName),
    dobScore: Math.round(dobScore * WEIGHTS.dob),
    genderScore: Math.round(genderScore * WEIGHTS.gender),
    communityScore,
    zipScore,
    pcpScore,
    phoneScore,
    priorSenderScore,
    coreTotal: Math.round(coreTotal),
    supplementaryTotal,
    total: Math.round(total),
  };
}

export { THRESHOLDS, WEIGHTS };
