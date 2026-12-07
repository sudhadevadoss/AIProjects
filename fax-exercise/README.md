# Fax Intake Exercise

Pine Park Health — Senior Software Engineer interview take-home.

This repo contains a rough prototype ("spike") of AI-assisted fax intake. It's a deliberately unfinished weekend exploration — not production code, not a codebase to extend. Think of it as a thinking tool we handed you so we can discuss the real production system.

## What we're asking you to do

1. Read `docs/CONTEXT.md` for the problem, the users, and the constraints.
2. Skim the prototype code — especially `app/lib/classifier.ts` and `app/lib/match-scoring.ts`.
3. Run it, poke at it, break it.
4. Write a short memo answering `docs/TAKE_HOME.md`. **Timebox: 2 hours.**

Ship us the memo. Use whatever AI tools you use day-to-day — Cursor, Claude, ChatGPT, all of it.
If you do, share the transcript or a brief note on how you used it.
We're not evaluating whether you used AI. We're evaluating how you directed it
and whether your thinking shows up in the output.

## What we're evaluating

We want to see three things in your memo:

- **Systems judgment** — Can you design a production system that Karen (who is currently manually reviewing all incoming faxes) would actually trust?
- **AI product thinking** — Do you know where LLMs help and where they create risk?
- **Pragmatism** — Can you identify the smallest thing that delivers real value in week one?

We are not evaluating code output, polish, or length.

## Setup (should take under 5 minutes)

Requirements: Node 20+

```bash
cp .env.example .env
npm install
npm run setup    # generates Prisma client, creates SQLite DB, seeds data
npm run dev
```

Open [http://localhost:4040](http://localhost:4040). You should see the inbox with 20 sample faxes.

## Running the classifier

The prototype falls back to a regex-based stub when no API key is present,
which is fine for this exercise. You can see the shape of the pipeline,
run the inbox, and poke at the match scoring without any API credentials.

If you have your own Anthropic or OpenAI key, add it to `.env` under
`ANTHROPIC_API_KEY=` and the classifier will use real LLM calls.
Not required. The memo doesn't depend on it.

You don't need any paid AI tools to complete this exercise.
Use whatever you have access to day-to-day.

## What's in here

```
app/
  lib/
    classifier.ts         # the rough spike — single LLM call does extraction + classification
    match-scoring.ts      # patient match scoring (more carefully built than classifier.ts)
    db.ts                 # Prisma client singleton
    elation/              # Elation EHR API client (mock + real)
      types.ts            # API types matching Elation's REST API
      mock.ts             # in-memory mock store, seeded from Prisma patients
      client.ts           # client functions — mock fallback when no API credentials
      index.ts            # public API
  routes/
    _index.tsx            # inbox list
    fax.$id.tsx           # per-fax detail view
prisma/
  schema.prisma           # simplified data model
data/
  sample-faxes.json       # 20 parsed fax samples
  sample-patients.json    # 10 seeded patients
scripts/
  seed.ts
  run-classifier.ts       # batch-run the classifier against all faxes
docs/
  CONTEXT.md              # problem context — read this first
  TAKE_HOME.md            # the memo prompt — your deliverable
exercise/                 # you can ignore this folder — we use it in the onsite
```

## Commands

```bash
npm run dev                 # start the app
npm run setup               # re-seed the DB from scratch
npm run prototype:classify  # batch-run the classifier against every fax, print results
npm run typecheck           # type check
```

## Elation EHR API

The `app/lib/elation/` module wraps the [Elation Health API](https://docs.elationhealth.com/reference/introduction) endpoints used for fax intake. When `ELATION_API_URL` and `ELATION_API_TOKEN` are set in `.env`, the client calls the real API. Otherwise it falls back to an in-memory mock seeded from the Prisma patient table — same pattern as the Anthropic stub in `classifier.ts`.

### Endpoints

#### Find patients — `GET /api/2.0/patients`

Search patients by name, DOB, or sex. Used to verify a patient match in the EHR before filing.

```ts
import { findPatients } from "~/lib/elation";

const results = await findPatients({ last_name: "Chen", dob: "1942-03-14" });
// → { count: 1, next: null, previous: null, results: [ElationPatient] }
```

Query parameters: `first_name`, `last_name`, `dob` (YYYY-MM-DD), `sex` (Male/Female/Other/Unknown).

#### Get patient — `GET /api/2.0/patients/:id`

Fetch a single patient by Elation ID. The local `Patient.externalId` maps to this ID.

```ts
import { getPatient } from "~/lib/elation";

const patient = await getPatient(1001);
// → ElationPatient | null
```

#### Create non-visit note — `POST /api/2.0/non_visit_notes`

File a document on a patient's chart. This is how a classified fax gets pushed into the EHR.

```ts
import { createNonVisitNote } from "~/lib/elation";

const note = await createNonVisitNote({
  patient: 1001,
  document_date: "2026-04-16",
  category: "lab_result",
  bullets: [{ category: "Summary", text: "CBC results from Quest Diagnostics..." }],
  tags: [{ tag: "fax-intake" }],
  document_data: {
    content: "<base64-encoded PDF>",
    file_name: "fax-001.pdf",
    content_type: "application/pdf",
  },
});
// → ElationNonVisitNote (with assigned id, timestamps, etc.)
```

Required fields: `patient` (Elation patient ID), `document_date`, `category`. Optional: `bullets`, `tags`, `document_data`, `physician`, `practice`, `sign_on_save`, `confidential`.

#### Get non-visit note — `GET /api/2.0/non_visit_notes/:id`

Retrieve a previously filed note by ID.

```ts
import { getNonVisitNote } from "~/lib/elation";

const note = await getNonVisitNote(1);
// → ElationNonVisitNote | null
```

#### List non-visit notes — `GET /api/2.0/non_visit_notes?patient=:id`

List all notes filed on a patient's chart.

```ts
import { listNonVisitNotes } from "~/lib/elation";

const notes = await listNonVisitNotes(1001);
// → { count: 2, next: null, previous: null, results: [ElationNonVisitNote, ...] }
```

### Mock data

The mock maps `Patient.externalId` to Elation numeric IDs (e.g., `ext-001` → `1001`). The full mapping is exported as `EXTERNAL_ID_TO_ELATION` for use in filing workflows. Mock patients are seeded lazily on first API call from the Prisma patient table.

### Integration pattern

The intended filing flow:

1. Fax is classified and matched to a local patient (existing `classifier.ts` flow)
2. Look up the patient's `externalId` → Elation ID via `EXTERNAL_ID_TO_ELATION`
3. Call `createNonVisitNote` to file the fax content on the patient's chart in Elation
4. Update the local fax record status to `"filed"` with `filedAt` timestamp

## Notes on what you're looking at

`app/lib/classifier.ts` is the rough spike. We built it in a weekend to test whether the intake idea had legs. It works well enough on easy faxes to have convinced us the idea is real, but not well enough to ship.

`app/lib/match-scoring.ts` is more carefully built. It's been iterated on against some production data and encodes choices we've made about how to balance core fields (name, DOB) against supplementary ones (community, ZIP, phone). If you have opinions about it, we want to hear them.

The 20 sample faxes are engineered — real fax data is messier. They're designed to surface the kinds of edge cases Karen (our PCC) hits every day.

## Time

Two hours. We mean it. If you find yourself at hour three, stop and write up what you've got.

## Questions

Email Shane (shane@pineparkhealth.com). We'll respond fast.
