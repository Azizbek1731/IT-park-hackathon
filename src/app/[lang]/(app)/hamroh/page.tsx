import { AudioLines, Bot, ShieldCheck, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { CompanionChat } from "@/components/ai/companion-chat";
import { Card, CardHeader, IconChip, PageHeader } from "@/components/ui";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("AI hamroh") };
}

const FLOW = [
  { icon: AudioLines, tone: "primary" as const, title: "Siz gapirasiz yoki yozasiz", text: "Mikrofon ovozingizni matnga oʻgiradi." },
  { icon: Sparkles, tone: "violet" as const, title: "GPT javob yozadi", text: "Qisqa, sodda jumlalar bemorning tilida, 1–2 gap." },
  { icon: Bot, tone: "sky" as const, title: "Ovoz bilan oʻqiladi", text: "Gemini sekin va aniq ovozda aytadi: oʻzbek, rus yoki ingliz tilida (oʻzbekcha uchun lokal muqobil: Navoiy)." },
];

const RULES = [
  "Tashxis qoʻymaydi, dori va dozani maslahat bermaydi.",
  "Tibbiy savollarda vrach yoki logopedga yoʻnaltiradi.",
  "Insult belgilari, yiqilish yoki xavfli holatda 103 ga qoʻngʻiroq qilishni aytadi.",
  "Har bir javob qisqa: afaziyali bemor uchun tushunarli boʻlishi uchun.",
];

export default async function CompanionPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("AI hamroh")} description={t("24/7 sabrli suhbatdosh: bemor bilan uning tilida — oʻzbek, rus yoki ingliz tilida, qisqa va sekin gaplashadi.")} />
      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[1fr_20rem]">
        <CompanionChat />
        <div className="flex flex-col gap-6">
          <Card className="p-5">
            <CardHeader title={t("Qanday ishlaydi")} />
            <ol className="mt-4 space-y-4">
              {FLOW.map(({ icon: Icon, tone, title, text }) => (
                <li key={title} className="flex gap-3">
                  <IconChip tone={tone}><Icon className="size-4" aria-hidden /></IconChip>
                  <div>
                    <div className="text-sm font-semibold">{t(title)}</div>
                    <div className="text-sm text-muted">{t(text)}</div>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-good" aria-hidden />
              <h2 className="font-semibold">{t("Xavfsizlik qoidalari")}</h2>
            </div>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              {RULES.map((r) => <li key={r} className="flex gap-2"><span className="text-good">•</span>{t(r)}</li>)}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
