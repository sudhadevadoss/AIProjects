import type {
  ElationPatient,
  ElationNonVisitNote,
  CreateNonVisitNoteRequest,
  PatientSearchParams,
  ElationPaginatedResponse,
} from "./types";

const PRACTICE_ID = 1;
const PHYSICIAN_IDS: Record<string, number> = {
  "Patricia Williams, MD": 101,
  "Marcus Chen, MD": 102,
  "Rebecca Stone, MD": 103,
};

function toElationPatient(
  id: number,
  p: { firstName: string; lastName: string; dob: string; sex?: string | null; community?: string | null; zipCode?: string | null; phone?: string | null; pcpName?: string | null }
): ElationPatient {
  return {
    id,
    first_name: p.firstName,
    last_name: p.lastName,
    dob: p.dob,
    sex: p.sex === "male" ? "Male" : p.sex === "female" ? "Female" : "Unknown",
    primary_physician: PHYSICIAN_IDS[p.pcpName ?? ""] ?? 101,
    caregiver_practice: PRACTICE_ID,
    address: {
      address_line1: "",
      city: "",
      state: "CA",
      zip: p.zipCode ?? "",
    },
    phones: p.phone ? [{ phone: p.phone, phone_type: "Mobile" }] : [],
    emails: [],
    created_date: "2024-01-01T00:00:00Z",
    deleted_date: null,
  };
}

// Maps externalId → Elation numeric ID
const EXTERNAL_ID_MAP: Record<string, number> = {
  "ext-001": 1001, "ext-002": 1002, "ext-003": 1003,
  "ext-004": 1004, "ext-005a": 1005, "ext-005b": 1006,
  "ext-006": 1007, "ext-007": 1008, "ext-008": 1009,
  "ext-009": 1010,
};

export class MockElationStore {
  private patients = new Map<number, ElationPatient>();
  private notes = new Map<number, ElationNonVisitNote>();
  private nextNoteId = 1;

  seedPatients(
    rows: Array<{ externalId: string; firstName: string; lastName: string; dob: string; sex?: string | null; community?: string | null; zipCode?: string | null; phone?: string | null; pcpName?: string | null }>
  ) {
    for (const row of rows) {
      const elationId = EXTERNAL_ID_MAP[row.externalId];
      if (elationId) {
        this.patients.set(elationId, toElationPatient(elationId, row));
      }
    }
  }

  findPatients(params: PatientSearchParams): ElationPaginatedResponse<ElationPatient> {
    let results = Array.from(this.patients.values());
    if (params.first_name) {
      const q = params.first_name.toLowerCase();
      results = results.filter((p) => p.first_name.toLowerCase().includes(q));
    }
    if (params.last_name) {
      const q = params.last_name.toLowerCase();
      results = results.filter((p) => p.last_name.toLowerCase().includes(q));
    }
    if (params.dob) {
      results = results.filter((p) => p.dob === params.dob);
    }
    if (params.sex) {
      const q = params.sex.toLowerCase();
      results = results.filter((p) => p.sex.toLowerCase() === q);
    }
    return { count: results.length, next: null, previous: null, results };
  }

  getPatient(id: number): ElationPatient | null {
    return this.patients.get(id) ?? null;
  }

  createNonVisitNote(req: CreateNonVisitNoteRequest): ElationNonVisitNote {
    if (!this.patients.has(req.patient)) {
      throw new Error(`Patient ${req.patient} not found`);
    }
    const now = new Date().toISOString();
    const note: ElationNonVisitNote = {
      id: this.nextNoteId++,
      patient: req.patient,
      practice: req.practice ?? PRACTICE_ID,
      physician: req.physician ?? 101,
      document_date: req.document_date,
      chart_date: req.chart_date ?? now,
      category: req.category,
      confidential: req.confidential ?? false,
      signed_by: req.sign_on_save ? (req.physician ?? 101) : null,
      signed_date: req.sign_on_save ? now : null,
      bullets: req.bullets ?? [],
      tags: req.tags ?? [],
      documents: req.document_data
        ? [{ id: this.nextNoteId * 100, file_name: req.document_data.file_name, content_type: req.document_data.content_type }]
        : [],
      created_date: now,
      deleted_date: null,
    };
    this.notes.set(note.id, note);
    return note;
  }

  getNonVisitNote(id: number): ElationNonVisitNote | null {
    return this.notes.get(id) ?? null;
  }

  listNonVisitNotes(patientId: number): ElationPaginatedResponse<ElationNonVisitNote> {
    const results = Array.from(this.notes.values()).filter((n) => n.patient === patientId);
    return { count: results.length, next: null, previous: null, results };
  }
}

export const EXTERNAL_ID_TO_ELATION = EXTERNAL_ID_MAP;
