import { and, eq, isNull } from "drizzle-orm";
import { DEMO_DOCTOR_USER_ID, DEMO_PATIENT_USER_ID } from "@/lib/auth/demo";
import type { Db } from "./index";
import { patients, users } from "./schema";
import { DEMO_PATIENT_ID } from "./seed";

/**
 * The demo accounts (see lib/auth/demo.ts): the sample patient's family and their doctor.
 * Their "phone numbers" cannot be typed on the site, so only the demo buttons open them.
 */
export async function seedDemoAccounts(db: Db) {
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.id, DEMO_PATIENT_USER_ID)).limit(1);
  if (!existing) {
    await db
      .insert(users)
      .values([
        {
          id: DEMO_PATIENT_USER_ID,
          phone: "demo-bemor",
          role: "patient",
          fullName: "Dilnoza",
        },
        {
          id: DEMO_DOCTOR_USER_ID,
          phone: "demo-vrach",
          role: "doctor",
          fullName: "Demo vrach",
          specialty: "Nevrolog",
        },
      ])
      .onConflictDoNothing();
  }
  // The sample patient belongs to the demo family account and has chosen the demo doctor.
  await db
    .update(patients)
    .set({ ownerId: DEMO_PATIENT_USER_ID, doctorId: DEMO_DOCTOR_USER_ID })
    .where(and(eq(patients.id, DEMO_PATIENT_ID), isNull(patients.ownerId)));
}
