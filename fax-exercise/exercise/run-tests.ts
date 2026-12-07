/**
 * Test harness for the patient matching exercise.
 *
 * Usage: npm run exercise:test
 *
 * Runs matchPatientToFax against 20 test cases and prints results.
 * Tolerates the three return shapes documented in types.ts:
 *   - single Patient → treated as confident match
 *   - Patient[] with confidence → top match >= 0.85 treated as auto-match, else ambiguous
 *   - null → no match
 */

import { readFileSync } from "fs";
import { join } from "path";
import { matchPatientToFax } from "./starter/matchPatientToFax";
import type { ExtractedFax, Patient } from "./starter/types";

type Outcome = "match" | "no_match" | "ambiguous" | "match_or_ambiguous";
type TestCase = {
  name: string;
  category: string;
  fax: Omit<ExtractedFax, "rawText">;
  expected: { outcome: Outcome; patientId?: string };
  notes?: string;
};

const data = JSON.parse(
  readFileSync(join(process.cwd(), "exercise", "starter", "test-cases.json"), "utf-8")
);
const patients: Patient[] = data.patients;
const cases: TestCase[] = data.testCases;

function interpretResult(result: any, expected: TestCase["expected"]): {
  actual: Outcome;
  chosenId?: string;
  candidates?: Array<{ id: string; confidence: number }>;
} {
  if (result === null || result === undefined) {
    return { actual: "no_match" };
  }
  if (Array.isArray(result)) {
    if (result.length === 0) return { actual: "no_match" };
    const sorted = [...result].sort((a, b) => b.confidence - a.confidence);
    const top = sorted[0];
    const candidates = sorted.map((r) => ({ id: r.patient.id, confidence: r.confidence }));
    if (top.confidence >= 0.85) {
      return { actual: "match", chosenId: top.patient.id, candidates };
    }
    return { actual: "ambiguous", chosenId: top.patient.id, candidates };
  }
  // Single patient object
  return { actual: "match", chosenId: result.id };
}

function check(expected: TestCase["expected"], actual: Outcome, chosenId?: string): boolean {
  if (expected.outcome === "match") {
    return actual === "match" && chosenId === expected.patientId;
  }
  if (expected.outcome === "no_match") {
    return actual === "no_match" || actual === "ambiguous";
  }
  if (expected.outcome === "ambiguous") {
    return actual === "ambiguous" || actual === "no_match";
  }
  if (expected.outcome === "match_or_ambiguous") {
    return (actual === "match" && chosenId === expected.patientId) || actual === "ambiguous";
  }
  return false;
}

const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";
const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

let passed = 0;
let failed = 0;
let errored = 0;
const byCategory: Record<string, { pass: number; fail: number }> = {};

console.log("\n=== Patient Matching — Test Harness ===\n");

for (const tc of cases) {
  const fax: ExtractedFax = { ...tc.fax, rawText: "" };
  let result: any;
  let threw = false;
  let errMsg = "";
  try {
    result = matchPatientToFax(fax, patients);
  } catch (e: any) {
    threw = true;
    errMsg = e?.message ?? String(e);
  }

  const cat = tc.category;
  byCategory[cat] ??= { pass: 0, fail: 0 };

  if (threw) {
    errored++;
    byCategory[cat].fail++;
    console.log(`${RED}ERROR${RESET}  ${tc.name}  ${DIM}(${errMsg})${RESET}`);
    continue;
  }

  const { actual, chosenId, candidates } = interpretResult(result, tc.expected);
  const ok = check(tc.expected, actual, chosenId);

  if (ok) {
    passed++;
    byCategory[cat].pass++;
    console.log(`${GREEN}PASS${RESET}   ${tc.name}`);
  } else {
    failed++;
    byCategory[cat].fail++;
    const exp = tc.expected.outcome === "match" ? `${tc.expected.outcome} → ${tc.expected.patientId}` : tc.expected.outcome;
    const act = actual === "match" || actual === "ambiguous" ? `${actual} → ${chosenId ?? "?"}` : actual;
    console.log(`${RED}FAIL${RESET}   ${tc.name}  ${DIM}expected: ${exp}  got: ${act}${RESET}`);
    if (candidates && candidates.length > 1) {
      console.log(`       ${DIM}candidates: ${candidates.slice(0, 3).map((c) => `${c.id}@${c.confidence.toFixed(2)}`).join(", ")}${RESET}`);
    }
    if (tc.notes) {
      console.log(`       ${YELLOW}note:${RESET} ${DIM}${tc.notes}${RESET}`);
    }
  }
}

console.log(`\n=== Summary ===`);
console.log(`${GREEN}${passed} passed${RESET} · ${RED}${failed} failed${RESET} · ${errored} errored · ${passed + failed + errored} total\n`);

console.log("By category:");
for (const [cat, { pass, fail }] of Object.entries(byCategory)) {
  const total = pass + fail;
  const color = fail === 0 ? GREEN : pass === 0 ? RED : YELLOW;
  console.log(`  ${color}${pass}/${total}${RESET}  ${cat}`);
}
console.log("");
