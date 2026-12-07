/**
 * Runs the prototype classifier against every seeded fax in the DB.
 * Useful for seeing where the spike's approach breaks down.
 *
 * Usage: npm run prototype:classify
 */

import { PrismaClient } from "@prisma/client";
import { classifyFax } from "../app/lib/classifier";

const prisma = new PrismaClient();

async function main() {
  const faxes = await prisma.fax.findMany({ orderBy: { createdAt: "asc" } });
  console.log(`Classifying ${faxes.length} faxes...\n`);

  for (const fax of faxes) {
    const header = fax.senderName ?? "(unknown sender)";
    try {
      const result = await classifyFax(fax.id);
      const refreshed = await prisma.fax.findUnique({
        where: { id: fax.id },
        include: { patient: true },
      });
      const matchedTo = refreshed?.patient
        ? `${refreshed.patient.firstName} ${refreshed.patient.lastName}`
        : refreshed?.matchScore
        ? `(best score ${refreshed.matchScore}, below threshold)`
        : "none";
      console.log(
        `[${fax.id.slice(0, 8)}] ${header} → ${result.category}` +
        (result.isUrgent ? " URGENT" : "") +
        `  patient: ${matchedTo}`
      );
    } catch (e: any) {
      console.log(`[${fax.id.slice(0, 8)}] ${header} → ERROR: ${e?.message ?? e}`);
    }
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
