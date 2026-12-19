import { cn } from "@/lib/cn";

/**
 * The NeuroAI symbol: the letter N drawn as a speech waveform — two stems and
 * three bars stepping down its diagonal. Same geometry as brand/neuroai-mark.svg,
 * cropped to the bars and drawn in currentColor so it works on any background.
 */
export function NeuroSymbol({ className }: { className?: string }) {
  return (
    <svg viewBox="25 25 70 70" className={className} fill="none" stroke="currentColor" strokeWidth={10}
      strokeLinecap="round" aria-hidden>
      <path d="M30,30 V90" />
      <path d="M45,30 V54" />
      <path d="M60,44 V76" />
      <path d="M75,66 V90" />
      <path d="M90,30 V90" />
    </svg>
  );
}

/** Symbol on a translucent tile, for the gradient header of the sidebar. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-9 place-items-center rounded-xl bg-white/20 text-white", className)}>
      <NeuroSymbol className="size-[58%]" />
    </span>
  );
}

/** Logo for light backgrounds: gradient tile + wordmark, as in brand/neuroai-logo.svg. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-bold tracking-tight", className)}>
      <span className="grid size-9 place-items-center rounded-[23%] bg-grad-brand text-white shadow-[0_6px_16px_-8px_rgb(224_69_127/0.8)]">
        <NeuroSymbol className="size-[58%]" />
      </span>
      <span className="text-lg">
        Neuro<span className="text-grad-brand">AI</span>
      </span>
    </span>
  );
}
