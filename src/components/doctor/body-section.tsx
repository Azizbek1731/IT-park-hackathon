import { CalendarCheck, Clock, PersonStanding, Scale } from "lucide-react";
import { TrendChart } from "@/components/dashboard/trend-chart";
import { Badge, Card, CardHeader, IconChip } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { bodyPart } from "@/lib/body/exercises";
import type { BodyOverview } from "@/lib/body/queries";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";

type SideCell = BodyOverview["perExercise"][number]["left"];

/** Range of one side this week on the exercise's own scale, and the change against the week before. */
function RangeCell({ side, full, unit, tone }: { side: SideCell; full: number; unit: string; tone: string }) {
  if (side.range === null) return <td className="px-4 py-3 text-muted">—</td>;
  return (
    <td className="px-4 py-3">
      <div className="flex items-center gap-2.5">
        <div className="h-2 w-20 overflow-hidden rounded-full bg-surface-2">
          <div className={cn("h-full rounded-full", tone)} style={{ width: `${Math.min(100, (side.range / full) * 100)}%` }} />
        </div>
        <span className="font-semibold tabular-nums">{side.range}{unit}</span>
        {side.change ? (
          <span className={cn("text-xs font-semibold tabular-nums", side.change > 0 ? "text-good" : "text-bad")}>
            {side.change > 0 ? "+" : "−"}{Math.abs(side.change)}{unit}
          </span>
        ) : null}
      </div>
    </td>
  );
}

/** Arm, hand and leg block of the doctor panel: adherence, symmetry trend and the range of each side. */
export async function BodySection({ body }: { body: BodyOverview }) {
  const { t } = await getI18n();
  const stats = [
    { icon: CalendarCheck, tone: "primary" as const, label: t("Rioya (7 kun)"), value: `${body.activeDays7}/7`, hint: t("kun mashq qilingan") },
    { icon: Scale, tone: "violet" as const, label: t("Chap va oʻng nisbati"), value: body.symmetry7 === null ? "—" : `${body.symmetry7}%`,
      hint: body.symmetryPrev7 !== null ? t("oldingi hafta: {n}", { n: `${body.symmetryPrev7}%` }) : undefined },
    { icon: Clock, tone: "sky" as const, label: t("Oxirgi seans"), value: body.latest ? `${t(bodyPart(body.latest.part).title)} · ${body.latest.score}` : "—",
      hint: body.latest ? formatDateTime(body.latest.createdAt) : undefined },
    { icon: PersonStanding, tone: "amber" as const, label: t("Tana tomonlari"),
      value: t(body.weaker === null ? "Sezilarli farq yoʻq" : body.weaker === "left" ? "Chap tomon kuchsizroq" : "Oʻng tomon kuchsizroq"), hint: t("bemorning oʻz tomoni boʻyicha") },
  ];

  return (
    <section id="tana" className="scroll-mt-24">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">{t("Tana mashqlari")}</h2>
        {body.hasSample ? <Badge tone="warn">{t("Namuna maʼlumotlar bilan")}</Badge> : null}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map(({ icon: Icon, tone, label, value, hint }) => (
          <Card key={label} className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
            <IconChip tone={tone} className="size-10 sm:size-11"><Icon className="size-5" aria-hidden /></IconChip>
            <div className="w-full min-w-0">
              <div className="text-sm leading-tight text-muted">{label}</div>
              <div className="text-lg font-bold leading-tight tabular-nums">{value}</div>
              {hint ? <div className="mt-0.5 text-xs text-muted">{hint}</div> : null}
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card className="p-5">
          <CardHeader title={t("Harakat hajmi, 7 kun")} subtitle={t("Ushlab turilgan eng katta burchak; rangli son — oldingi haftaga nisbatan")} />
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead>
                <tr className="bg-ink text-xs uppercase tracking-wide text-on-ink">
                  <th className="rounded-l-lg px-4 py-3 font-semibold">{t("Mashq")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Chap")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Oʻng")}</th>
                  <th className="rounded-r-lg px-4 py-3 text-right font-semibold">{t("Nisbat")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {body.perExercise.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium"><span className="mr-2" aria-hidden>{e.emoji}</span>{t(e.title)}</div>
                      <div className="text-xs text-muted">{t("meʼyor: {n}", { n: `${e.full}${e.unit}` })}</div>
                    </td>
                    <RangeCell side={e.left} full={e.full} unit={e.unit} tone="bg-grad-violet" />
                    <RangeCell side={e.right} full={e.full} unit={e.unit} tone="bg-grad-pink" />
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{e.symmetry === null ? "—" : `${e.symmetry}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card className="p-5">
          <CardHeader title={t("Chap va oʻng nisbati, 14 kun")} subtitle={t("Kuchsiz tomon / kuchli tomon; 100% — teng")} />
          <div className="mt-4">
            <TrendChart points={body.days} label={t("Nisbat")} unit="%" countLabel={t("ta seans")} />
          </div>
        </Card>
      </div>
    </section>
  );
}
