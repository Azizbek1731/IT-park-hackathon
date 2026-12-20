"use client";

import { ClipboardList, LoaderCircle, Plus, RotateCcw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, CardHeader } from "@/components/ui";
import type { Exercise } from "@/db/schema";
import { cn } from "@/lib/cn";
import { useI18n } from "@/i18n/client";

/**
 * The speech therapist (or neurologist) picks the patient's home-practice words
 * and can add the patient's own words; the patient's "Nutq" page follows this list.
 */
export function TherapyPlanEditor({
  patientId,
  library,
  plan,
  prescriber,
}: {
  /** The patient whose plan this is (one who chose this doctor). */
  patientId: string;
  library: Exercise[];
  plan: { exerciseIds: string[]; prescribedBy: string; note: string | null; updatedLabel: string } | null;
  /** Who signs a new plan unless changed: the signed-in doctor. */
  prescriber?: string;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [selected, setSelected] = useState<string[]>(plan?.exerciseIds ?? library.slice(0, 8).map((e) => e.id));
  const [newWords, setNewWords] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [prescribedBy, setPrescribedBy] = useState(plan?.prescribedBy ?? prescriber ?? t("Logoped"));
  const [note, setNote] = useState(plan?.note ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  function addWord() {
    const word = draft.trim();
    if (!word || newWords.includes(word) || newWords.length >= 10) return;
    setNewWords((w) => [...w, word]);
    setDraft("");
  }

  async function save() {
    setState("saving");
    setError(null);
    const response = await fetch("/api/plan", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientId, exerciseIds: selected, newWords, prescribedBy, note }),
    }).catch(() => null);
    const data = await response?.json().catch(() => null);
    if (!response?.ok) {
      setError(data?.error ?? t("Saqlab boʻlmadi."));
      setState("error");
      return;
    }
    setNewWords([]);
    setSelected((data.plan?.exercises ?? []).map((e: Exercise) => e.id));
    setState("saved");
    router.refresh();
  }

  async function reset() {
    setState("saving");
    await fetch(`/api/plan?patientId=${encodeURIComponent(patientId)}`, { method: "DELETE" }).catch(() => null);
    setSelected(library.slice(0, 8).map((e) => e.id));
    setNewWords([]);
    setState("idle");
    router.refresh();
  }

  const count = selected.length + newWords.length;
  return (
    <Card className="p-5">
      <CardHeader
        title={t("Logoped rejasi — uydagi mashqlar")}
        subtitle={
          plan
            ? t("{who} tavsiya qilgan · {date}. Bemor «Nutq» boʻlimida shu roʻyxatni mashq qiladi.", { who: plan.prescribedBy, date: plan.updatedLabel })
            : t("Hozir standart roʻyxat. Soʻzlarni tanlang yoki bemorning oʻz soʻzlarini qoʻshing.")
        }
        actions={<ClipboardList className="size-5 text-primary" aria-hidden />}
      />

      <div className="mt-4 flex flex-wrap gap-2">
        {library.map((e) => {
          const on = selected.includes(e.id);
          return (
            <button key={e.id} type="button" onClick={() => toggle(e.id)} aria-pressed={on}
              className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                on ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface text-muted hover:text-text")}>
              <span aria-hidden>{e.emoji}</span> {e.target}
            </button>
          );
        })}
        {newWords.map((w) => (
          <span key={w} className="inline-flex items-center gap-1.5 rounded-full border border-primary bg-primary-soft px-3 py-1.5 text-sm font-medium text-primary">
            🗣️ {w}
            <button type="button" aria-label={t("{word} ni olib tashlash", { word: w })} onClick={() => setNewWords((ws) => ws.filter((x) => x !== w))}>
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="block">
          <span className="sr-only">{t("Yangi soʻz yoki ibora")}</span>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={60}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addWord(); } }}
            placeholder={t("Bemorning oʻz soʻzi: masalan, «nabiram», «Dilnoza»")}
            className="h-11 w-full rounded-lg border border-border bg-surface px-3 outline-none focus:border-primary" />
        </label>
        <Button variant="secondary" onClick={addWord} disabled={!draft.trim()}>
          <Plus className="size-4" aria-hidden /> {t("Soʻz qoʻshish")}
        </Button>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-[14rem_1fr]">
        <label className="block text-sm">
          <span className="text-muted">{t("Kim tavsiya qildi")}</span>
          <input value={prescribedBy} onChange={(e) => setPrescribedBy(e.target.value)} maxLength={60}
            className="mt-1 h-11 w-full rounded-lg border border-border bg-surface px-3 outline-none focus:border-primary" />
        </label>
        <label className="block text-sm">
          <span className="text-muted">{t("Izoh bemor va oilaga (ixtiyoriy)")}</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300}
            placeholder={t("Masalan: kuniga 2 marta, shoshilmasdan")}
            className="mt-1 h-11 w-full rounded-lg border border-border bg-surface px-3 outline-none focus:border-primary" />
        </label>
      </div>

      {error ? <p role="alert" className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p> : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button onClick={save} disabled={state === "saving" || count === 0 || !prescribedBy.trim()}>
          {state === "saving" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <ClipboardList className="size-4" aria-hidden />}
          {t("Rejani saqlash ({n} ta)", { n: count })}
        </Button>
        {plan ? (
          <Button variant="ghost" onClick={reset} disabled={state === "saving"}>
            <RotateCcw className="size-4" aria-hidden /> {t("Standart roʻyxatga qaytarish")}
          </Button>
        ) : null}
        {state === "saved" ? <span className="text-sm font-semibold text-good">{t("Saqlandi — bemor ilovasida yangilandi")}</span> : null}
      </div>
    </Card>
  );
}
