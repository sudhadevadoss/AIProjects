export interface ElationPatient {
  id: number;
  first_name: string;
  last_name: string;
  dob: string;
  sex: "Male" | "Female" | "Other" | "Unknown";
  primary_physician: number;
  caregiver_practice: number;
  address: {
    address_line1: string;
    address_line2?: string;
    city: string;
    state: string;
    zip: string;
  };
  phones: Array<{ phone: string; phone_type: string }>;
  emails: Array<{ email: string }>;
  metadata?: Record<string, unknown>;
  created_date: string;
  deleted_date: string | null;
}

export interface ElationNonVisitNote {
  id: number;
  patient: number;
  practice: number;
  physician: number;
  document_date: string;
  chart_date: string;
  category: string;
  confidential: boolean;
  signed_by: number | null;
  signed_date: string | null;
  bullets: Array<{ category: string; text: string }>;
  tags: Array<{ tag: string }>;
  documents: Array<{
    id: number;
    file_name: string;
    content_type: string;
  }>;
  created_date: string;
  deleted_date: string | null;
}

export interface CreateNonVisitNoteRequest {
  patient: number;
  document_date: string;
  category: string;
  practice?: number;
  physician?: number;
  chart_date?: string;
  confidential?: boolean;
  sign_on_save?: boolean;
  bullets?: Array<{ category: string; text: string }>;
  tags?: Array<{ tag: string }>;
  document_data?: {
    content: string;
    file_name: string;
    content_type: string;
  };
}

export interface PatientSearchParams {
  first_name?: string;
  last_name?: string;
  dob?: string;
  sex?: string;
}

export interface ElationPaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
