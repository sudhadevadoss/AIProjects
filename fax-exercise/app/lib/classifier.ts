/**
 * Fax Classifier — the "spike" that proves the idea works.
 *
 * This is a weekend exploration, NOT production code.
 * It does three things in a single LLM call:
 *   1. Extract patient info from the fax body
 *   2. Classify the fax into a category
 *   3. Mark it urgent if the LLM thinks it's urgent
 *
 * Works well enough on easy faxes. Production version needs rethinking.
 */

import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "~/lib/db";
import { scoreCandidate, THRESHOLDS, type ExtractedPatient } from "~/lib/match-scoring";

const anthropic = new Anthropic();

const CATEGORIES = [
  "lab_result",
  "referral",
  "prior_auth",
  "informational",
  "other",
] as const;

type Category = (typeof CATEGORIES)[number];

interface ExtractionResult {
  patientName: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  community: string | null;
  zipCode: string | null;
  phone: string | null;
  pcpName: string | null;
  category: Category;
  subType: string | null;
  isUrgent: boolean;
  confidence: number;
  reasoning: string;
}

const PROMPT = `You are a medical fax classifier for a primary care practice that serves seniors in senior living communities.

Extract the following fields from the fax text. Return ONLY valid JSON with this shape:

{
  "patientName": "Patient full name, or null",
  "dateOfBirth": "YYYY-MM-DD or null",
  "gender": "M or F or null",
  "community": "Senior living community or facility name (where patient lives), or null",
  "zipCode": "Patient 5-digit ZIP, or null",
  "phone": "Patient phone digits only, or null",
  "pcpName": "Referring or ordering physician name, or null",
  "category": "lab_result | referral | prior_auth | informational | other",
  "subType": "Specific sub-type description, or null",
  "isUrgent": true | false,
  "confidence": 0.0-1.0,
  "reasoning": "1-2 sentence rationale"
}

Categories:
- lab_result: lab results or lab orders
- referral: consult notes, specialist referrals, discharge summaries
- prior_auth: prior authorization requests, PA approvals, medication PAs
- informational: community photos, change-in-condition notes, weight check-ins
- other: anything that does not fit

Fax text:
---
{FAX_TEXT}
---`;

export async function classifyFax(faxId: string): Promise<ExtractionResult> {
  const fax = await prisma.fax.findUnique({ where: { id: faxId } });
  if (!fax) throw new Error("Fax not found: " + faxId);

  const prompt = PROMPT.replace("{FAX_TEXT}", fax.parsedText);

  // If no API key is configured, fall back to the stub so candidates can still run the prototype.
  const result = process.env.ANTHROPIC_API_KEY
    ? await callAnthropic(prompt)
    : stubExtraction(fax.parsedText);

  // Patient match — find the best candidate by scoring against every patient.
  // This is O(n) per fax and gets slower as the patient table grows.
  const patients = await prisma.patient.findMany();
  const extracted: ExtractedPatient = {
    name: result.patientName ?? "",
    dob: result.dateOfBirth,
    gender: result.gender,
    community: result.community,
    zipCode: result.zipCode,
    phone: result.phone,
    pcpName: result.pcpName,
  };

  let bestPatientId: string | null = null;
  let bestScore = 0;
  let bestBreakdown: any = null;

  for (const p of patients) {
    const breakdown = scoreCandidate(extracted, {
      firstName: p.firstName,
      lastName: p.lastName,
      dob: p.dob,
      sex: p.sex,
      community: p.community,
      zipCode: p.zipCode,
      phone: p.phone,
      pcpName: p.pcpName,
    });
    if (breakdown.total > bestScore) {
      bestScore = breakdown.total;
      bestPatientId = p.id;
      bestBreakdown = breakdown;
    }
  }

  await prisma.fax.update({
    where: { id: faxId },
    data: {
      status: "ready",
      aiExtractionRaw: JSON.stringify(result),
      aiConfidence: result.confidence,
      aiModel: "claude-sonnet-4",
      category: result.category,
      subType: result.subType,
      isUrgent: result.isUrgent,
      patientId: bestScore >= THRESHOLDS.autoFill ? bestPatientId : null,
      matchScore: bestScore,
      matchBreakdown: bestBreakdown ? JSON.stringify(bestBreakdown) : null,
    },
  });

  return result;
}

async function callAnthropic(prompt: string): Promise<ExtractionResult> {
  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    messages: [{ role: "user", content: prompt }],
  });

  const block = response.content[0];
  const raw = "text" in block ? block.text : "";
  const text = raw.replace(/^```(?:json)?\s*\n?/, "").replace(/\n?```\s*$/, "");
  return JSON.parse(text) as ExtractionResult;
}

// Deterministic stub so candidates can run the prototype without an API key.
// Uses simple heuristics on the fax text.
function stubExtraction(faxText: string): ExtractionResult {
  const lower = faxText.toLowerCase();
  let category: Category = "other";
  if (/\blab\b|hemoglobin|\bcbc\b|\btsh\b|glucose/.test(lower)) category = "lab_result";
  else if (/prior auth|pa request|authorization/.test(lower)) category = "prior_auth";
  else if (/consult|referral|discharge summary/.test(lower)) category = "referral";
  else if (/weight check|photo|change in condition/.test(lower)) category = "informational";

  const nameMatch = faxText.match(/Patient(?: Name)?:?\s*([A-Z][a-zA-Z\-',. ]+)/);
  const dobMatch = faxText.match(/(?:DOB|Date of Birth):?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/);

  return {
    patientName: nameMatch ? nameMatch[1].trim() : null,
    dateOfBirth: dobMatch ? normalizeDob(dobMatch[1]) : null,
    gender: null,
    community: null,
    zipCode: null,
    phone: null,
    pcpName: null,
    category,
    subType: null,
    isUrgent: /urgent|stat|asap|emergency/.test(lower),
    confidence: 0.6,
    reasoning: "Stub extraction (no API key configured)",
  };
}

function normalizeDob(raw: string): string | null {
  const parts = raw.split(/[\/\-]/);
  if (parts.length !== 3) return null;
  let [m, d, y] = parts;
  if (y.length === 2) y = (parseInt(y) > 30 ? "19" : "20") + y;
  return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}
