import { ArrowRight, CalendarCheck, ClipboardCheck, Hand, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AiSummary } from "@/components/ai/ai-summary";
import { AttemptReview } from "@/components/family/attempt-review";
import { buttonClass, Card, CardHeader, IconChip, PageHeader } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { requirePatient } from "@/lib/auth/access";
import { finalVerdict, getPatientOverview } from "@/lib/overview";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Oila") };
}

const TIPS = [
  "Sekin, qisqa va oddiy jumlalarda gapiring.",
  "«Ha» yoki «yoʻq» bilan javob beriladigan savollar bering.",
  "Javob uchun vaqt bering: gapini boʻlmang va uning oʻrniga aytib qoʻymang.",
  "Imo-ishora, rasm va yozuvdan foydalaning, muloqot kartalarini yonida tuting.",
  "Gaplashayotganda televizor va boshqa shovqinni oʻchiring.",
  "Toʻgʻri aytilgan har bir soʻzni maqtang: kayfiyat tiklanishga taʼsir qiladi.",
];

async function Today() {
  await connection();
  const { patientId } = await requirePatient("/oila");
  const { lang, t } = await getI18n();
  const o = await getPatientOverview(patientId, lang);
  const correct = o.today.filter((a) => finalVerdict(a) === "correct").length;
  const unreviewed = o.today.filter((a) => !a.familyVerdict).length;

  const stats = [
    { icon: CalendarCheck, tone: "primary" as const, label: t("Bugungi urinishlar"), value: o.today.length },
    { icon: Hand, tone: "good" as const, label: t("Toʻgʻri aytilgan"), value: correct },
    { icon: TrendingUp, tone: "violet" as const, label: t("Oʻrtacha ball"), value: o.todayAverage ?? "—" },
    { icon: ClipboardCheck, tone: "amber" as const, label: t("Tasdiqlash kutilmoqda"), value: unreviewed },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map(({ icon: Icon, tone, label, value }) => (
          <Card key={label} className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
            <IconChip tone={tone} className="size-10 sm:size-12"><Icon className="size-5" aria-hidden /></IconChip>
            <div className="min-w-0">
              <div className="text-sm leading-tight text-muted">{label}</div>
              <div className="text-2xl font-bold tabular-nums">{value}</div>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <CardHeader title={t("Bugungi mashqlar")} subtitle={t("AI bahosiga qoʻshilsangiz yoki uni tuzatsangiz, vrach aniqroq natijani koʻradi.")} />
          {o.today.length ? (
            <div className="mt-2"><AttemptReview attempts={o.today} /></div>
          ) : (
            <div className="mt-5 flex flex-col items-center gap-4 rounded-xl bg-surface-2 p-8 text-center">
              <p>{t("Bugun hali mashq qilinmagan.")}</p>
              <Link href="/bemor" className={buttonClass("primary", "lg")}>
                {t("Mashqni boshlash")} <ArrowRight className="size-5" aria-hidden />
              </Link>
            </div>
          )}
        </Card>
        <AiSummary audience="family" title={t("Bugungi AI xulosa")} />
      </div>
    </div>
  );
}

function TodaySkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" aria-busy>
      {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-surface-2" />)}
    </div>
  );
}

export default async function FamilyPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("Oila")} description={t("Bugungi mashqlar, AI bahosini tasdiqlash va bemor bilan muloqot boʻyicha maslahatlar.")} />
      <Suspense fallback={<TodaySkeleton />}>
        <Today />
      </Suspense>
      <Card className="p-5">
        <CardHeader title={t("Bemor bilan qanday gaplashish kerak")} />
        <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {TIPS.map((tip, i) => (
            <li key={tip} className="flex gap-3 rounded-lg bg-surface-2 p-4 text-sm">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-grad-brand text-xs font-bold text-white tabular-nums">
                {i + 1}
              </span>
              <span>{t(tip)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
