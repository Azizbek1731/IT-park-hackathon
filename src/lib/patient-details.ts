import type { T } from "@/i18n/format";
import { daysSince } from "@/lib/queries";

type Details = {
  age: number | null;
  region: string | null;
  condition: string | null;
  strokeDate: string | null;
  caregiverName: string | null;
  caregiverRelation: string | null;
};

/**
 * The patient's details for page and report headers, skipping what the family left
 * out at sign-up. Call only in request-time code (it counts days until now).
 */
export function patientDetails(p: Details, t: T): { about: string; care: string } {
  const about = [p.age ? t("{n} yosh", { n: p.age }) : null, p.region, p.condition].filter(Boolean).join(" · ");
  const caregiver = p.caregiverName
    ? `${t("Parvarish")}: ${p.caregiverName}${p.caregiverRelation ? ` (${p.caregiverRelation})` : ""}`
    : null;
  const care = [p.strokeDate ? t("Insultdan beri {n} kun", { n: daysSince(p.strokeDate) }) : null, caregiver]
    .filter(Boolean)
    .join(" · ");
  return { about, care };
}
