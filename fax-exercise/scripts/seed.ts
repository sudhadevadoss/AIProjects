import { PrismaClient } from "@prisma/client";
import { readFileSync } from "fs";
import { join } from "path";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  // Clear existing
  await prisma.fax.deleteMany();
  await prisma.patient.deleteMany();

  // Patients
  const patients = JSON.parse(
    readFileSync(join(process.cwd(), "data", "sample-patients.json"), "utf-8")
  );

  for (const p of patients) {
    const { _note: _ignored, ...data } = p;
    await prisma.patient.create({ data });
  }
  console.log(`  Created ${patients.length} patients`);

  // Faxes
  const faxes = JSON.parse(
    readFileSync(join(process.cwd(), "data", "sample-faxes.json"), "utf-8")
  );

  for (const f of faxes) {
    const { _notes: _ignored, id: _id, ...data } = f;
    await prisma.fax.create({ data });
  }
  console.log(`  Created ${faxes.length} faxes`);

  console.log("Done. Run `npm run dev` to start the app.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
