import { prisma } from "~/lib/db";
import { MockElationStore, EXTERNAL_ID_TO_ELATION } from "./mock";
import type {
  ElationPatient,
  ElationNonVisitNote,
  CreateNonVisitNoteRequest,
  PatientSearchParams,
  ElationPaginatedResponse,
} from "./types";

const mock = new MockElationStore();
let mockSeeded = false;

async function ensureMockSeeded() {
  if (mockSeeded) return;
  const patients = await prisma.patient.findMany();
  mock.seedPatients(patients);
  mockSeeded = true;
}

function isConfigured(): boolean {
  return !!(process.env.ELATION_API_URL && process.env.ELATION_API_TOKEN);
}

async function fetchElation<T>(path: string, init?: RequestInit): Promise<T> {
  const base = process.env.ELATION_API_URL!;
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.ELATION_API_TOKEN}`,
      ...init?.headers,
    },
  });
  if (!res.ok) throw new Error(`Elation API ${res.status}: ${await res.text()}`);
  return res.json() as Promise<T>;
}

export async function findPatients(
  params: PatientSearchParams
): Promise<ElationPaginatedResponse<ElationPatient>> {
  if (!isConfigured()) {
    await ensureMockSeeded();
    return mock.findPatients(params);
  }
  const qs = new URLSearchParams(params as Record<string, string>).toString();
  return fetchElation(`/api/2.0/patients?${qs}`);
}

export async function getPatient(id: number): Promise<ElationPatient | null> {
  if (!isConfigured()) {
    await ensureMockSeeded();
    return mock.getPatient(id);
  }
  return fetchElation(`/api/2.0/patients/${id}`);
}

export async function createNonVisitNote(
  req: CreateNonVisitNoteRequest
): Promise<ElationNonVisitNote> {
  if (!isConfigured()) {
    await ensureMockSeeded();
    return mock.createNonVisitNote(req);
  }
  return fetchElation("/api/2.0/non_visit_notes", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export async function getNonVisitNote(id: number): Promise<ElationNonVisitNote | null> {
  if (!isConfigured()) {
    await ensureMockSeeded();
    return mock.getNonVisitNote(id);
  }
  return fetchElation(`/api/2.0/non_visit_notes/${id}`);
}

export async function listNonVisitNotes(
  patientId: number
): Promise<ElationPaginatedResponse<ElationNonVisitNote>> {
  if (!isConfigured()) {
    await ensureMockSeeded();
    return mock.listNonVisitNotes(patientId);
  }
  return fetchElation(`/api/2.0/non_visit_notes?patient=${patientId}`);
}

export { EXTERNAL_ID_TO_ELATION };
