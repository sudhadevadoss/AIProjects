import { prisma } from "~/lib/db";
import { createNonVisitNote, EXTERNAL_ID_TO_ELATION } from "~/lib/elation";

const CATEGORY_MAP: Record<string, string> = {
  lab_result: "Lab Result",
  referral: "Referral",
  prior_auth: "Prior Authorization",
  informational: "Informational",
  other: "Other",
};

export async function fileFax(faxId: string) {
  const fax = await prisma.fax.findUnique({
    where: { id: faxId },
    include: { patient: true },
  });
  if (!fax) throw new Error("Fax not found: " + faxId);
  if (!fax.patient) throw new Error("No patient matched — cannot file");
  if (fax.status === "filed") throw new Error("Fax already filed");

  const elationPatientId = EXTERNAL_ID_TO_ELATION[fax.patient.externalId];
  if (!elationPatientId) {
    throw new Error(`No Elation ID for patient ${fax.patient.externalId}`);
  }

  const note = await createNonVisitNote({
    patient: elationPatientId,
    document_date: fax.receivedAt.toISOString().slice(0, 10),
    category: CATEGORY_MAP[fax.category ?? "other"] ?? "Other",
    bullets: [
      { category: "Summary", text: fax.parsedText },
    ],
    tags: [{ tag: "fax-intake" }],
  });

  await prisma.fax.update({
    where: { id: faxId },
    data: {
      status: "filed",
      filedAt: new Date(),
    },
  });

  return note;
}
