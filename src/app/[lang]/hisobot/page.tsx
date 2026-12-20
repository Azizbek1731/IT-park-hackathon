import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import type { T } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { accessiblePatientId, requireAccount } from "@/lib/auth/access";
import { localizeExercise } from "@/lib/exercise-i18n";
import { getBodyOverview } from "@/lib/body/queries";
import { getFaceOverview } from "@/lib/face/queries";
import { formatDateTime } from "@/lib/format";
import { getPatientOverview } from "@/lib/overview";
import { patientDetails } from "@/lib/patient-details";
import { getPlan } from "@/lib/plan";
import { NeuroSymbol } from "@/components/brand";
import { PrintButton } from "./print-button";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Vrach uchun hisobot") };
}

const shortDay = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}`;

function Kpi({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="rounded-lg border border-neutral-300 p-3">
      <div className="text-xs text-neutral-600">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
      {note ? <div className="text-xs text-neutral-600">{note}</div> : null}
    </div>
  );
}

/** Daily average score as plain bars: readable on paper and in black-and-white print. */
function DailyBars({ points, t }: { points: { day: string; avgScore: number | null; count: number }[]; t: T }) {
  const w = 680, h = 170, pad = 24, slot = (w - pad) / points.length;
  return (
    <svg viewBox={`0 -16 ${w} ${h + 44}`} className="w-full" role="img" aria-label={t("Kunlik oʻrtacha ball")}>
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line x1={pad} x2={w} y1={h - (v / 100) * h} y2={h - (v / 100) * h} stroke="#ddd" />
          <text x={0} y={h - (v / 100) * h + 4} fontSize="10" fill="#666">{v}</text>
        </g>
      ))}
      {points.map((p, i) => {
        const x = pad + i * slot + slot * 0.2, bw = slot * 0.6;
        const bh = p.avgScore === null ? 0 : (p.avgScore / 100) * h;
        return (
          <g key={p.day}>
            {p.avgScore === null ? (
              <text x={x + bw / 2} y={h - 4} fontSize="9" fill="#999" textAnchor="middle">—</text>
            ) : (
              <>
                <rect x={x} y={h - bh} width={bw} height={bh} rx="3" fill="#c2297a" />
                <text x={x + bw / 2} y={h - bh - 4} fontSize="10" fill="#222" textAnchor="middle">{p.avgScore}</text>
              </>
            )}
            <text x={x + bw / 2} y={h + 14} fontSize="9" fill="#555" textAnchor="middle">{shortDay(p.day)}</text>
            <text x={x + bw / 2} y={h + 25} fontSize="8" fill="#888" textAnchor="middle">{p.count ? t("{n} ta", { n: p.count }) : ""}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** The patient's own report, or (/hisobot?bemor=<id>) a report of a patient who chose this doctor. */
async function Report({ searchParams }: { searchParams: Promise<{ bemor?: string | string[] }> }) {
  await connection();
  const account = await requireAccount(["patient", "doctor"], "/hisobot");
  const { lang, t } = await getI18n();
  const requested = (await searchParams).bemor;
  const patientId = await accessiblePatientId(account, typeof requested === "string" ? requested : null);
  if (!patientId) return <p>{t("Bu bemorning maʼlumotlari sizga ochiq emas.")}</p>;
  const [o, face, body, plan] = await Promise.all([
    getPatientOverview(patientId, lang),
    getFaceOverview(patientId),
    getBodyOverview(patientId),
    getPlan(patientId),
  ]);
  if (!o.patient) return <p>{t("Bemor topilmadi.")}</p>;
  const details = patientDetails(o.patient, t);
  const from = o.daily[0]?.day, to = o.daily.at(-1)?.day;
  const practised = o.exercises.filter((e) => e.attempts > 0);

  return (
    <>
      <header className="flex items-start justify-between gap-4 border-b-2 border-[#c2297a] pb-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-[#c2297a]">
            <span className="grid size-6 place-items-center rounded-[23%] bg-grad-brand text-white [print-color-adjust:exact]">
              <NeuroSymbol className="size-[58%]" />
            </span>
            {t("NeuroAI · vrach uchun hisobot")}
          </div>
          <h1 className="mt-1 text-2xl font-bold">{o.patient.fullName}</h1>
          <p className="text-sm text-neutral-700">
            {details.about}
            {details.about && details.care ? <br /> : null}
            {details.care}
          </p>
        </div>
        <div className="text-right text-sm text-neutral-700">
          {t("Davr")}: {from ? shortDay(from) : "—"} – {to ? shortDay(to) : "—"}<br />
          {t("Tuzilgan")}: {formatDateTime(new Date())}
          {o.hasSample ? <div className="mt-1 font-semibold text-amber-700">{t("Namuna maʼlumotlar bilan (demo)")}</div> : null}
        </div>
      </header>

      <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label={t("7 kunlik oʻrtacha ball")} value={o.avg7 ?? "—"} note={o.avgPrev7 !== null ? t("oldingi hafta: {n}", { n: o.avgPrev7 }) : undefined} />
        <Kpi label={t("Rioya (mashq qilingan kunlar)")} value={`${o.activeDays7}/7`} />
        <Kpi label={t("Nutq urinishlari (7 kun)")} value={o.attempts7} />
        <Kpi label={t("Yuz simmetriyasi (7 kun)")} value={face.symmetry7 === null ? "—" : `${Math.round(face.symmetry7)}%`}
          note={t("{done}/{total} seans", { done: face.weekSessions, total: face.weekTarget })} />
      </section>

      <section className="mt-5 break-inside-avoid">
        <h2 className="font-bold">{t("Nutq mashqlari: kunlik oʻrtacha ball (0–100)")}</h2>
        <DailyBars points={o.daily} t={t} />
      </section>

      {o.alerts.length ? (
        <section className="mt-4 break-inside-avoid rounded-lg border border-amber-300 bg-amber-50 p-3">
          <h2 className="font-bold">{t("Eʼtibor talab qiladi")}</h2>
          <ul className="mt-1 list-disc pl-5 text-sm">{o.alerts.map((a) => <li key={a}>{a}</li>)}</ul>
        </section>
      ) : null}

      <section className="mt-5 grid gap-5 sm:grid-cols-2">
        <div className="break-inside-avoid">
          <h2 className="font-bold">{t("Soʻzlar boʻyicha natija")}</h2>
          <table className="mt-2 w-full text-sm">
            <thead><tr className="border-b border-neutral-300 text-left text-neutral-600"><th className="py-1">{t("Soʻz")}</th><th className="text-right">{t("Urinish")}</th><th className="text-right">{t("Oʻrtacha ball")}</th></tr></thead>
            <tbody>
              {practised.map((e) => (
                <tr key={e.id} className="border-b border-neutral-100">
                  <td className="py-1">{e.emoji} {e.target}</td>
                  <td className="text-right tabular-nums">{e.attempts}</td>
                  <td className="text-right font-semibold tabular-nums">{e.avgScore ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="break-inside-avoid">
          <h2 className="font-bold">{t("Yuz mashqlari (oxirgi 7 kun)")}</h2>
          <table className="mt-2 w-full text-sm">
            <thead><tr className="border-b border-neutral-300 text-left text-neutral-600"><th className="py-1">{t("Mashq")}</th><th className="text-right">{t("Ball")}</th><th className="text-right">{t("Simmetriya")}</th></tr></thead>
            <tbody>
              {face.perExercise.map((e) => (
                <tr key={e.id} className="border-b border-neutral-100">
                  <td className="py-1">{e.emoji} {t(e.title)}</td>
                  <td className="text-right tabular-nums">{e.score === null ? "—" : Math.round(e.score)}</td>
                  <td className="text-right tabular-nums">{e.symmetry === null ? "—" : `${Math.round(e.symmetry)}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-5 break-inside-avoid">
        <h2 className="font-bold">{t("Qoʻl, panja va oyoq: harakat hajmi (oxirgi 7 kun)")}</h2>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-300 text-left text-neutral-600">
              <th className="py-1">{t("Mashq")}</th><th className="text-right">{t("Chap")}</th><th className="text-right">{t("Oʻng")}</th>
              <th className="text-right">{t("Meʼyor")}</th><th className="text-right">{t("Nisbat")}</th>
            </tr>
          </thead>
          <tbody>
            {body.perExercise.map((e) => (
              <tr key={e.id} className="border-b border-neutral-100">
                <td className="py-1">{e.emoji} {t(e.title)}</td>
                {[e.left, e.right].map(({ range, change }, i) => (
                  <td key={i} className="text-right tabular-nums">
                    {range === null ? "—" : `${range}${e.unit}`}{change ? <span className="text-neutral-500"> ({change > 0 ? "+" : "−"}{Math.abs(change)})</span> : null}
                  </td>
                ))}
                <td className="text-right text-neutral-500 tabular-nums">{e.full}{e.unit}</td>
                <td className="text-right font-semibold tabular-nums">{e.symmetry === null ? "—" : `${e.symmetry}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 text-xs text-neutral-600">{t("Qavsda — oldingi haftaga nisbatan oʻzgarish. Burchak telefon kamerasi bilan oʻlchangan, goniometr oʻrnini bosmaydi.")}</p>
      </section>

      <section className="mt-5 break-inside-avoid">
        <h2 className="font-bold">{t("Uydagi mashqlar rejasi")}</h2>
        <p className="text-sm text-neutral-700">
          {plan
            ? <>{t("{who} tavsiya qilgan ({date})", { who: t(plan.prescribedBy), date: formatDateTime(plan.updatedAt) })}: {plan.exercises.map((e) => localizeExercise(e, lang).target).join(", ")}.{plan.note ? ` ${t("Izoh")}: ${plan.note}` : ""}</>
            : t("Logoped rejasi kiritilmagan — standart roʻyxat ishlatilmoqda.")}
        </p>
      </section>

      <footer className="mt-6 border-t border-neutral-300 pt-2 text-xs text-neutral-600">
        {t("Hisobot avtomatik tuzilgan: AI nutqni tanigan ball va oila tasdigʻi asosida. NeuroAI tashxis qoʻymaydi va davolashni oʻzgartirmaydi — qaror vrachniki.")} neuroai.com.uz
      </footer>
    </>
  );
}

export default async function ReportPage({ searchParams }: PageProps<"/[lang]/hisobot">) {
  const { t } = await getI18n();
  return (
    <div className="min-h-dvh bg-neutral-100 py-6 print:bg-white print:py-0">
      <style>{"@page { size: A4; margin: 12mm; } @media print { body { background: #fff !important; } }"}</style>
      <div className="mx-auto mb-4 flex max-w-[210mm] justify-end px-4 print:hidden">
        <PrintButton />
      </div>
      <main className="mx-auto max-w-[210mm] bg-white px-8 py-8 text-neutral-900 shadow print:max-w-none print:p-0 print:shadow-none">
        <Suspense fallback={<p className="text-neutral-500">{t("Hisobot tayyorlanmoqda…")}</p>}>
          <Report searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
