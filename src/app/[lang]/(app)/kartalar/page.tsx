import type { Metadata } from "next";
import { CommBoard } from "@/components/patient/comm-board";
import { PageHeader } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { COMM_CARDS } from "@/lib/phrases";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Muloqot kartalari") };
}

export default async function CardsPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("Muloqot kartalari")}
        description={t("Bemor kerakli kartani bosadi, ilova uni ovoz chiqarib aytadi va katta harflarda koʻrsatadi.")}
      />
      <CommBoard cards={COMM_CARDS.map((c) => ({ ...c, text: t(c.text) }))} />
    </div>
  );
}
