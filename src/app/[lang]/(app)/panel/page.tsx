import { Activity, CalendarCheck, Check, Info, Mic, Moon, PersonStanding, ShieldCheck, Sun, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AiSummary } from "@/components/ai/ai-summary";
import { ActivityTimeline } from "@/components/dashboard/activity-timeline";
import { AttemptsTable } from "@/components/dashboard/attempts-table";
import { GradientStat, MiniBars, MiniWave } from "@/components/dashboard/gradient-stat";
import { ProgressAreaChart } from "@/components/dashboard/progress-area-chart";
import { VerdictDonut } from "@/components/dashboard/verdict-donut";
import { Badge, buttonClass, Card, CardHeader, IconChip } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { requirePatient } from "@/lib/auth/access";
import { BODY_PARTS } from "@/lib/body/exercises";
import { getBodyOverview } from "@/lib/body/queries";
import { getFaceOverview } from "@/lib/face/queries";
import { getPatientOverview } from "@/lib/overview";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Boshqaruv paneli") };
}

function requestTime() {
  return Date.now();
}

async function Dashboard() {
  await connection();
  const { patientId } = await requirePatient("/panel");
  const { lang, t } = await getI18n();
  const [o, face, body] = await Promise.all([
    getPatientOverview(patientId, lang),
    getFaceOverview(patientId),
    getBodyOverview(patientId),
  ]);
  const now = requestTime();
  const plan = [
    { done: o.today.length > 0, label: t("Nutq mashqi"), hint: o.today.length ? t("{n} ta urinish", { n: o.today.length }) : t("kamida 10 daqiqa"), href: "/bemor", icon: Mic },
    { done: face.doneSlots.has("ertalab"), label: t("Yuz mashqi · ertalab"), hint: t("14:00 gacha"), href: "/yuz", icon: Sun },
    { done: face.doneSlots.has("kechqurun"), label: t("Yuz mashqi · kechqurun"), hint: t("14:00 dan keyin"), href: "/yuz", icon: Moon },
    { done: body.doneToday.size === BODY_PARTS.length, label: t("Tana mashqi"), hint: t("qoʻl, panja, oyoq: {done}/{total}", { done: body.doneToday.size, total: BODY_PARTS.length }), href: "/tana", icon: PersonStanding },
  ];
  const last7 = o.daily.slice(-7);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-[13rem_1fr]">
            <div className="flex flex-col">
              <h2 className="font-semibold">{t("Haftalik natija")}</h2>
              <p className="text-sm text-muted">{o.patient?.fullName}</p>
              {/* Side by side on phones, stacked beside the chart from md up. */}
              <div className="mt-4 flex gap-8 md:mt-6 md:flex-col md:gap-5">
                <div>
                  <div className="text-4xl font-bold tracking-tight tabular-nums">{o.avg7 ?? "—"}</div>
                  <div className="text-sm text-muted">{t("7 kunlik oʻrtacha ball")}</div>
                </div>
                <div>
                  <div className="text-4xl font-bold tabular-nums md:text-3xl">{o.attempts7}</div>
                  <div className="text-sm text-muted">{t("Haftadagi urinishlar")}</div>
                </div>
              </div>
              <Link href="/bemor" className={`${buttonClass("primary")} mt-5 self-start md:mt-6`}>
                <Mic className="size-4" aria-hidden /> {t("Mashqni boshlash")}
              </Link>
            </div>
            <ProgressAreaChart points={o.daily} />
          </div>
          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-5 lg:grid-cols-4">
            {[
              { icon: TrendingUp, tone: "primary" as const, label: t("Oldingi hafta"), value: o.avgPrev7 ?? "—" },
              { icon: CalendarCheck, tone: "violet" as const, label: t("Faol kunlar"), value: `${o.activeDays7} / 7` },
              { icon: ShieldCheck, tone: "sky" as const, label: t("AI–oila mosligi"), value: o.agreement === null ? "—" : `${o.agreement}%` },
              { icon: Activity, tone: "amber" as const, label: t("Bugun"), value: t("{n} urinish", { n: o.today.length }) },
            ].map(({ icon: Icon, tone, label, value }) => (
              <div key={label} className="flex items-center gap-3">
                <IconChip tone={tone}><Icon className="size-4" aria-hidden /></IconChip>
                <div>
                  <div className="text-xs text-muted">{label}</div>
                  <div className="font-semibold tabular-nums">{value}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <CardHeader title={t("Natijalar taqsimoti")} subtitle={t("Oxirgi 7 kun, oila bahosi ustun")} />
          <div className="mt-5">
            <VerdictDonut distribution={o.distribution} />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-4">
        <GradientStat tone="pink" label={t("Rioya")} value={`${o.activeDays7}/7`} caption={t("kun mashq qilingan")}
          graphic={<MiniBars values={last7.map((p) => p.count)} />} />
        <GradientStat tone="violet" label={t("Oʻrtacha ball")} value={o.avg7 ?? "—"} caption={t("oxirgi 7 kun")}
          graphic={<MiniWave values={o.daily.map((p) => p.avgScore)} filled />} />
        <GradientStat tone="sky" label={t("Bugungi ball")} value={o.todayAverage ?? "—"}
          caption={o.today.length ? t("{n} ta urinish", { n: o.today.length }) : t("hali mashq yoʻq")}
          graphic={<MiniWave values={o.today.slice().reverse().map((a) => a.score)} />} />
        <GradientStat tone="amber" label={t("AI–oila mosligi")} value={o.agreement === null ? "—" : `${o.agreement}%`}
          caption={t("{n} ta tasdiqlangan", { n: o.reviewedCount })}
          graphic={<MiniBars values={last7.map((p) => p.avgScore ?? 0)} max={100} />} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-3">
        <Card className="p-5">
          <CardHeader title={t("Soʻnggi faollik")} />
          <div className="mt-5">
            <ActivityTimeline attempts={o.recent.slice(0, 5)} now={now} />
          </div>
        </Card>
        <Card className="p-5 xl:col-span-2">
          <CardHeader title={t("Urinishlar jurnali")} subtitle={t("AI bahosi va oila tasdigʻi")}
            actions={o.hasSample ? <Badge tone="warn"><Info className="size-3.5" aria-hidden /> {t("Namuna maʼlumotlar bilan")}</Badge> : null} />
          <div className="mt-4">
            <AttemptsTable attempts={o.recent.slice(0, 60)} />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Card className="p-5">
          <CardHeader title={t("Bugungi reja")} subtitle={t("{done}/{total} bajarildi", { done: plan.filter((p) => p.done).length, total: plan.length })} />
          <ul className="mt-4 space-y-2.5">
            {plan.map(({ done, label, hint, href, icon: Icon }) => (
              <li key={label}>
                <Link href={href} className="flex items-center gap-3 rounded-lg border border-border p-3 hover:bg-surface-2">
                  <span className={`grid size-9 place-items-center rounded-full text-white ${done ? "bg-good" : "bg-grad-brand"}`}>
                    {done ? <Check className="size-4" aria-hidden /> : <Icon className="size-4" aria-hidden />}
                  </span>
                  <div className="flex-1">
                    <div className="text-sm font-semibold">{label}</div>
                    <div className="text-xs text-muted">{done ? t("Bajarildi") : hint}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <AiSummary audience="family" title={t("Bugungi AI xulosa")} />
        <Card className="p-5">
          <CardHeader title={t("Eʼtibor talab qiladi")} subtitle={t("Qoidalar asosidagi ogohlantirishlar")} />
          {o.alerts.length ? (
            <ul className="mt-4 space-y-2.5">
              {o.alerts.map((a) => (
                <li key={a} className="flex gap-3 rounded-lg bg-warn-soft p-3 text-sm text-warn">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-lg bg-good-soft p-3 text-sm text-good">{t("Hozircha ogohlantirish yoʻq.")}</p>
          )}
        </Card>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy>
      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-3">
        <div className="h-96 animate-pulse rounded-xl bg-surface-2 xl:col-span-2" />
        <div className="h-96 animate-pulse rounded-xl bg-surface-2" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-32 animate-pulse rounded-xl bg-surface-2" />)}
      </div>
    </div>
  );
}

export default async function PanelPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("Boshqaruv paneli")}</h1>
        <p className="mt-1 text-sm text-muted">{t("Bemorning uydagi nutq mashqlari: oxirgi 14 kun.")}</p>
      </div>
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </div>
  );
}
