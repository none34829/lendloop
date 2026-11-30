import { cn } from "@/lib/utils";

/** Two interlocking loops: something goes out, something comes back. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--color-cobalt, #2a45c2)" />
      <g fill="none" strokeLinecap="round">
        <circle cx="12.5" cy="16" r="6.5" stroke="#fff" strokeWidth="2.6" />
        <circle cx="19.5" cy="16" r="6.5" stroke="#fff" strokeWidth="2.6" />
        <path
          d="M17.48 20.18A6.5 6.5 0 0 1 14.18 22.28"
          stroke="var(--color-cobalt, #2a45c2)"
          strokeWidth="5.4"
        />
        <path d="M17.48 20.18A6.5 6.5 0 0 1 14.18 22.28" stroke="#fff" strokeWidth="2.6" />
      </g>
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="font-display text-[19px] font-semibold tracking-tight">LendLoop</span>
    </span>
  );
}
