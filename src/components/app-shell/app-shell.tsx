"use client";

import {
  Bot,
  HeartHandshake,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Mic,
  PersonStanding,
  ScanFace,
  ShieldCheck,
  Stethoscope,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { goTo } from "@/components/auth/fields";
import { BrandLogo, BrandMark } from "@/components/brand";
import { LangSwitcher } from "@/components/lang-switcher";
import { useI18n } from "@/i18n/client";
import { installAudioUnlock } from "@/lib/audio/audio-context";
import { cn } from "@/lib/cn";
import { EngineStatus } from "./engine-status";

/** Which menu the shell shows: the patient's daily pages, a doctor's patients, or the admin panel. */
export type ShellVariant = "patient" | "doctor" | "admin";

const NAVS: Record<ShellVariant, { href: string; label: string; icon: LucideIcon }[]> = {
  patient: [
    { href: "/panel", label: "Boshqaruv paneli", icon: LayoutDashboard },
    { href: "/bemor", label: "Nutq mashqlari", icon: Mic },
    { href: "/yuz", label: "Yuz mashqlari", icon: ScanFace },
    { href: "/tana", label: "Tana mashqlari", icon: PersonStanding },
    { href: "/kartalar", label: "Muloqot kartalari", icon: MessageSquareText },
    { href: "/hamroh", label: "AI hamroh", icon: Bot },
    { href: "/oila", label: "Oila", icon: HeartHandshake },
    { href: "/vrachim", label: "Mening vrachim", icon: Stethoscope },
  ],
  doctor: [{ href: "/vrach", label: "Bemorlarim", icon: UsersRound }],
  admin: [{ href: "/admin", label: "Admin panel", icon: ShieldCheck }],
};

/** A full page load afterwards, so nothing of the account stays in the router's cache. */
async function logout() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
  goTo("/kirish");
}

/** The things a patient does daily sit in the phone's bottom bar; the rest is under "Menyu". */
const TABS = [
  { href: "/panel", label: "Panel", icon: LayoutDashboard },
  { href: "/bemor", label: "Nutq", icon: Mic },
  { href: "/yuz", label: "Yuz", icon: ScanFace },
  { href: "/tana", label: "Tana", icon: PersonStanding },
  { href: "/hamroh", label: "Hamroh", icon: Bot },
] as const;

/** The page path without a language: /ru/panel (a shared link) and /panel are the same menu item. */
const usePagePath = () => usePathname().replace(/^\/(?:uz|ru|en)(?=\/|$)/, "");

function BottomTabs({ onMenu }: { onMenu: () => void }) {
  const pathname = usePagePath();
  const { t } = useI18n();
  const inMenu = !TABS.some((t) => pathname.startsWith(t.href));
  const tab = "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors";
  return (
    <nav
      aria-label={t("Asosiy menyu")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="flex h-16">
        {TABS.map((item) => {
          const active = pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex flex-1">
              <Link href={item.href} aria-current={active ? "page" : undefined}
                className={cn(tab, active ? "text-primary" : "text-muted")}>
                <span className={cn("grid h-7 w-12 place-items-center rounded-full", active && "bg-primary-soft")}>
                  <Icon className="size-5" aria-hidden />
                </span>
                {t(item.label)}
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1">
          <button type="button" onClick={onMenu} className={cn(tab, inMenu ? "text-primary" : "text-muted")}>
            <span className={cn("grid h-7 w-12 place-items-center rounded-full", inMenu && "bg-primary-soft")}>
              <Menu className="size-5" aria-hidden />
            </span>
            {t("Menyu")}
          </button>
        </li>
      </ul>
    </nav>
  );
}

function Sidebar({ variant, onNavigate }: { variant: ShellVariant; onNavigate?: () => void }) {
  const pathname = usePagePath();
  const { t } = useI18n();
  return (
    <div className="flex h-full flex-col bg-surface">
      <Link href="/" onClick={onNavigate} className="flex h-16 shrink-0 items-center gap-2.5 bg-grad-brand px-5 font-bold text-white">
        <BrandMark />
        <span className="text-lg tracking-tight">NeuroAI</span>
      </Link>
      <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label={t("Asosiy menyu")}>
        <ul className="flex flex-col gap-0.5">
          {NAVS[variant].map((item) => {
            const active = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                    active ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2 hover:text-text",
                  )}
                >
                  <Icon className="size-[18px]" aria-hidden />
                  {t(item.label)}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="mt-6 border-t border-border pt-4">
          <Link
            href="/"
            onClick={onNavigate}
            className="flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text"
          >
            <House className="size-[18px]" aria-hidden />
            {t("Bosh sahifa")}
          </Link>
          <button
            type="button"
            onClick={logout}
            className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text"
          >
            <LogOut className="size-[18px]" aria-hidden />
            {t("Chiqish")}
          </button>
        </div>
      </nav>
      <div className="m-3 rounded-xl bg-grad-brand p-4 text-white">
        <div className="text-sm font-semibold">{t("Vrach oʻrnini bosmaydi")}</div>
        <p className="mt-1 text-xs text-white/90">{t("Tashxis qoʻymaydi va davolashni oʻzgartirmaydi.")}</p>
      </div>
    </div>
  );
}

/**
 * The signed-in app around every page. `account` is the header's name badge, rendered on the
 * server behind its own <Suspense>, so the rest of the shell stays in the static page.
 */
export function AppShell({
  variant = "patient",
  account,
  children,
}: {
  variant?: ShellVariant;
  account?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { t } = useI18n();
  const home = NAVS[variant][0].href;
  // Only the patient's pages have the phone's bottom bar; the others open the menu from the header.
  const tabs = variant === "patient";

  // Phones only allow sound after a tap: the first touch anywhere unlocks it for the visit.
  useEffect(() => installAudioUnlock(), []);

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-border lg:block">
        <Sidebar variant={variant} />
      </aside>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal aria-label={t("Menyu")}>
          <button type="button" className="absolute inset-0 bg-black/40" aria-label={t("Menyuni yopish")} onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[min(18rem,85vw)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] bg-surface shadow-2xl">
            <Sidebar variant={variant} onNavigate={() => setOpen(false)} />
            <button type="button" onClick={() => setOpen(false)} aria-label={t("Yopish")}
              className="absolute right-3 top-[calc(env(safe-area-inset-top)+0.75rem)] grid size-10 place-items-center rounded-lg text-white hover:bg-white/15">
              <X className="size-5" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-30 border-b border-border bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="flex h-14 items-center gap-2 px-4 sm:h-16 sm:gap-3 sm:px-6">
          <button type="button" onClick={() => setOpen(true)} aria-label={t("Menyuni ochish")}
            className={cn("size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 lg:hidden", tabs ? "hidden sm:grid" : "grid")}>
            <Menu className="size-5" aria-hidden />
          </button>
          <Link href={home} className="lg:hidden" aria-label={t("NeuroAI — boshqaruv paneli")}>
            <BrandLogo className="[&>span:first-child]:size-8" />
          </Link>
          <div className="flex-1" />
          <LangSwitcher />
          {variant === "patient" ? <EngineStatus /> : null}
          {account}
        </div>
      </header>

      <main
        className={cn(
          "mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6 sm:pt-8 lg:pb-8",
          tabs ? "pb-[calc(6rem+env(safe-area-inset-bottom))]" : "pb-[calc(2rem+env(safe-area-inset-bottom))]",
        )}
      >
        {children}
      </main>

      {tabs ? <BottomTabs onMenu={() => setOpen(true)} /> : null}
    </div>
  );
}
