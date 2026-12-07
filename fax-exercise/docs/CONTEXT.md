# Context

## The business

Pine Park Health delivers primary care to seniors where they live — in senior living communities across the Bay Area, San Diego, Phoenix, Las Vegas, and Riverside. Our clinicians travel to patients. We partner with Medicare and Medicare Advantage plans under a capitated, value-based care model: we're paid a fixed amount per patient per year, and we keep the difference if total medical spend comes in below that. This means we make money by keeping our patients healthy and out of hospitals — and we build software to make that scalable.

## The problem

Every day, we receive **hundreds of inbound faxes** from labs, hospitals, specialists, pharmacies, and senior living communities. Yes, faxes — healthcare still runs on them.

A **Patient Care Coordinator (PCC)** named Karen and her team currently triage these by hand. For each incoming fax, they need to:

1. **Identify the patient** — figure out which patient in our EHR the fax is for, using name, DOB, community, sometimes phone or ZIP. Matches are frequently non-trivial: typos, nicknames, reversed name order, partial DOBs, multiple patients with the same name.
2. **Categorize the fax** — is it a lab result, a referral, a prior authorization, a community note, a billing inquiry, something else? Some categories are urgent.
3. **Take the right action** — route to the PCP, route to a nurse, file against the patient chart, trigger a prior auth workflow, or flag as an exception.

This takes Karen's team roughly **4 combined hours per day**. Misrouted or missed faxes have real clinical consequences — a delayed prior auth can delay care; a missed abnormal lab can delay treatment; a misclassified urgent discharge summary can mean we don't know a patient was hospitalized.

## Why this is an AI problem (and why it's hard)

The decisions look like classification and entity matching, which is what LLMs are good at. But:

- **Patient matching is HIPAA-sensitive.** A false positive match (filing a fax under the wrong patient) leaks PHI from one patient's chart into another's. Precision matters more than recall.
- **Classification has variable stakes.** Misclassifying a community photo is annoying. Misclassifying a prior auth as informational delays care.
- **LLM confidence is self-reported.** When a model says "0.92 confident," that does not mean 92% accuracy.
- **Karen is still the expert.** We're building to accelerate her, not to replace her judgment on edge cases.

## The stack you're looking at

- React + Remix + TypeScript
- Node.js
- Prisma + SQLite for this exercise (Postgres in production)
- Anthropic SDK (we use Claude via Google Vertex AI in production under our Google Cloud BAA)
- HIPAA compliance throughout

## The users

- **Karen** — PCC, power user. Processes faxes all day. Her feedback is the most important signal we have.
- **Karen's team** — other PCCs who use the same tool.
- **PCPs** — doctors who receive faxes filed against their patients. They don't use the tool directly but they experience its outputs.
- **Nurses** — handle med refills, prior authorizations routed to them.

## What "done" looks like for one fax

A fax is "done" when it is either:
- **Filed** — attached to the correct patient chart with the correct category and any required downstream action taken (e.g., prior auth routed to nurse, lab result visible to PCP).
- **Exception** — flagged for human review with a clear reason (unknown patient, ambiguous classification, low confidence, etc.).

The system should never silently do the wrong thing. When it isn't sure, it should say so.

## What we've built so far

See `app/lib/classifier.ts` and `app/lib/match-scoring.ts`. The classifier is rough — a single LLM call does extraction + classification. The scoring module is more considered and reflects real choices we've made under HIPAA constraints.

## What we're asking you

See `docs/TAKE_HOME.md`.
