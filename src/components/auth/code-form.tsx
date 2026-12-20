"use client";

import { Check, KeyRound, LoaderCircle, RotateCw, Send } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { encode } from "uqr";
import { Button } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { FormSkeleton } from "./auth-card";
import { Field, FormError, FormNote, goTo, postJson, safeNext } from "./fields";

/** What GET /api/auth/flow says about the flow this browser began. */
type Flow = {
  step: "none" | "open" | "number" | "code" | "taken";
  purpose?: "signup" | "login" | "reset";
  bot?: string | null;
  link?: string | null;
  waitSeconds?: number;
};

const loadFlow = (): Promise<Flow | null> =>
  fetch("/api/auth/flow", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<Flow>) : null))
    .catch(() => null);

/** Follows the flow while the person is in Telegram: every 2 s, and at once when they come back to this page. */
function useFlow() {
  const [flow, setFlow] = useState<Flow | null>(null);
  const waiting = !flow || flow.step === "open" || flow.step === "number";
  useEffect(() => {
    if (!waiting) return;
    let stopped = false;
    const refresh = async () => {
      if (document.hidden) return;
      const latest = await loadFlow();
      if (latest && !stopped) setFlow(latest);
    };
    void refresh();
    const timer = window.setInterval(refresh, 2000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [waiting]);
  return flow;
}

/** The same link for a phone's camera, for people who sit at a computer. */
function Qr({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const code = encode(text, { ecc: "M", border: 2 });
    const cells = code.data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : [])));
    return { size: code.size, path: cells.join("") };
  }, [text]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="size-36 rounded-lg border border-border bg-white" shapeRendering="crispEdges" aria-hidden>
      <path d={path} fill="#1d2130" />
    </svg>
  );
}

function OpenBot({ link, bot }: { link: string; bot: string }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-5">
      <div className="min-w-0 flex-1">
        <a href={link} target="_blank" rel="noopener"
          className="inline-flex h-12 w-full items-center justify-center gap-2.5 whitespace-nowrap rounded-xl bg-[#229ed9] px-6 font-semibold text-white transition-all hover:brightness-110 sm:w-auto">
          <Send className="size-5" aria-hidden /> {t("Telegram'da ochish")}
        </a>
        <p className="mt-2 text-xs text-muted">
          {t("Bot: @{bot}. Ochilgach, «START» ni bosing.", { bot })}
        </p>
      </div>
      <div className="hidden shrink-0 text-center sm:block">
        <Qr text={link} />
        <p className="mt-1.5 text-xs text-muted">{t("yoki telefon bilan skanerlang")}</p>
      </div>
    </div>
  );
}

function Step({ n, state, title, children }: { n: number; state: "done" | "now" | "later"; title: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3.5" aria-current={state === "now" ? "step" : undefined}>
      <span
        className={cn(
          "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold",
          state === "done" ? "bg-good text-white" : state === "now" ? "bg-primary text-white" : "bg-surface-2 text-muted",
        )}
      >
        {state === "done" ? <Check className="size-4" aria-hidden /> : n}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <div className={cn("font-semibold", state === "later" && "text-muted")}>{title}</div>
        {state === "now" && children ? <div className="mt-3">{children}</div> : null}
      </div>
    </li>
  );
}

/** The code, and for "reset" the new password with it. Six digits are sent by themselves. */
function CodeEntry({ purpose, waitSeconds }: { purpose: "signup" | "login" | "reset"; waitSeconds: number }) {
  const { t } = useI18n();
  const next = safeNext(useSearchParams().get("keyin"));
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(waitSeconds);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<HTMLDivElement>(null);
  const offline = t("Ulanib boʻlmadi. Internetni tekshirib, qayta urinib koʻring.");

  useEffect(() => input.current?.querySelector("input")?.focus(), []);
  useEffect(() => {
    if (left <= 0) return;
    const timer = window.setTimeout(() => setLeft(left - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [left]);

  const send = useCallback(
    async (digits: string) => {
      setBusy(true);
      setError(null);
      setNote(null);
      const { ok, data } = await postJson("/api/auth/verify", { code: digits, password: purpose === "reset" ? password : undefined });
      if (ok && data.home) return goTo(next ?? data.home);
      setError(data.error ?? offline);
      setCode("");
      setBusy(false);
    },
    [next, offline, password, purpose],
  );

  function typeCode(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    if (digits.length === 6 && purpose !== "reset" && !busy) void send(digits);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (purpose === "reset" && password !== repeat) return setError(t("Parollar bir xil emas."));
    if (code.length === 6 && !busy) void send(code);
  }

  async function resend() {
    setError(null);
    const { ok, data } = await postJson("/api/auth/resend");
    if (!ok) return setError(data.error ?? offline);
    setLeft(data.waitSeconds ?? 60);
    setNote(t("Yangi kod soʻraldi: Telegram'ni tekshiring."));
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div ref={input}>
        <Field label={t("Telegram'dagi 6 xonali kod")} inputMode="numeric" autoComplete="one-time-code" required pattern="\d{6}" maxLength={12}
          value={code} readOnly={busy} onChange={(e) => typeCode(e.target.value)}
          className="[&_input]:h-14 [&_input]:text-center [&_input]:text-2xl [&_input]:font-bold [&_input]:tracking-[0.5em]" />
      </div>
      {purpose === "reset" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("Yangi parol")} type="password" autoComplete="new-password" required minLength={8} maxLength={200}
            hint={t("Kamida 8 ta belgi.")} value={password} onChange={(e) => setPassword(e.target.value)} />
          <Field label={t("Parolni takrorlang")} type="password" autoComplete="new-password" required minLength={8} maxLength={200}
            value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        </div>
      ) : null}
      {note ? <FormNote>{note}</FormNote> : null}
      <FormError message={error} />
      <Button type="submit" size="lg" disabled={busy || code.length !== 6}>
        {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <KeyRound className="size-5" aria-hidden />}
        {purpose === "reset" ? t("Parolni saqlash") : t("Tasdiqlash")}
      </Button>
      <Button type="button" variant="ghost" className="self-center" disabled={busy || left > 0} onClick={resend}>
        <RotateCw className="size-4" aria-hidden />
        {left > 0 ? t("Kodni qayta yuborish ({n} s)", { n: left }) : t("Kodni qayta yuborish")}
      </Button>
    </form>
  );
}

const textLink = "font-medium text-primary hover:underline";

/** The page after /royxat, "Telegram kodi bilan kirish" and /parol. */
export function CodeForm() {
  const { t } = useI18n();
  const flow = useFlow();

  if (!flow) return <FormSkeleton rows={2} />;
  if (flow.step === "none" || !flow.purpose) {
    return (
      <p className="text-sm text-muted">
        {t("Kod kutayotgan soʻrov yoʻq yoki uning vaqti tugagan.")}{" "}
        <Link href="/kirish" className={textLink}>{t("Kirish")}</Link> · <Link href="/royxat" className={textLink}>{t("Roʻyxatdan oʻtish")}</Link>
      </p>
    );
  }
  if (flow.step === "taken") {
    return (
      <div className="flex flex-col gap-4">
        <p className="rounded-lg bg-warn-soft p-3 text-sm text-warn">{t("Bu Telegram raqami bilan hisob allaqachon bor. Kirish sahifasidan kiring.")}</p>
        <Link href="/kirish" className={textLink}>{t("Kirish")}</Link>
      </div>
    );
  }

  const bot = flow.link && flow.bot ? <OpenBot link={flow.link} bot={flow.bot} /> : <FormError message={t("Telegram javob bermayapti. Sahifani birozdan keyin yangilang.")} />;
  const wait = flow.waitSeconds ?? 0;

  if (flow.purpose === "signup") {
    const at = flow.step === "open" ? 1 : flow.step === "number" ? 2 : 3;
    const state = (n: number) => (n < at ? "done" : n === at ? "now" : "later");
    return (
      <ol className="flex flex-col gap-6">
        <Step n={1} state={state(1)} title={t("Telegram botimizni oching")}>{bot}</Step>
        <Step n={2} state={state(2)} title={t("Botda «Raqamimni yuborish» tugmasini bosing")}>
          <p className="flex items-center gap-2 text-sm text-muted">
            <LoaderCircle className="size-4 animate-spin" aria-hidden /> {t("Raqamingiz kutilmoqda. Bu raqam saytga kirish uchun loginingiz boʻladi.")}
          </p>
        </Step>
        <Step n={3} state={state(3)} title={t("Bot yuborgan kodni kiriting")}>
          <CodeEntry purpose="signup" waitSeconds={wait} />
        </Step>
      </ol>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="rounded-lg bg-surface-2 p-3 text-sm">
        {t("Bu raqam roʻyxatdan oʻtgan boʻlsa, kod Telegram'ga keldi. Kelmadimi? Botni oching va raqamingizni tasdiqlang.")}
      </p>
      <CodeEntry purpose={flow.purpose} waitSeconds={wait} />
      <div className="border-t border-border pt-6">{bot}</div>
    </div>
  );
}
