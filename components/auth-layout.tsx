import Link from "next/link";
import type { ReactNode } from "react";
import { Logo, LogoMark } from "./brand/logo";

const DEMO_PEOPLE = [
  { who: "maya", note: "lends power tools, trusted" },
  { who: "priya", note: "has something overdue" },
  { who: "avery", note: "admin" },
];

export function AuthLayout({ children }: { children: ReactNode }) {
  const showDemo = process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS === "true";

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-cobalt p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <LogoMark className="[&_rect]:fill-white/15" />
          <span className="font-display text-[19px] font-semibold tracking-tight">LendLoop</span>
        </Link>
        <div className="relative z-10 max-w-md">
          <p className="font-display text-4xl leading-tight font-semibold tracking-tight">
            Your street already owns everything it needs.
          </p>
          <p className="mt-4 text-[17px] leading-relaxed text-white/75">
            LendLoop just helps it find its way around: one request, one yes, and the ladder comes
            back on Sunday.
          </p>
        </div>
        <p className="eyebrow text-white/55">Borrow what you need · Lend what you don&rsquo;t</p>
        <svg
          className="pointer-events-none absolute -right-24 -bottom-24 size-[420px] text-white/[0.07]"
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden
        >
          <circle cx="12.5" cy="16" r="6.5" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="19.5" cy="16" r="6.5" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </aside>

      <main className="flex flex-col items-center justify-center gap-6 px-4 py-10">
        <Link href="/" className="lg:hidden">
          <Logo />
        </Link>
        {children}
        {showDemo && (
          <div className="w-full max-w-[400px] rounded-2xl border border-dashed border-line-strong bg-surface/70 p-4 text-sm">
            <p className="font-medium">Just looking around?</p>
            <p className="mt-1 text-ink-2">
              Sign in as a demo neighbor with any address below and the password{" "}
              <span className="font-mono font-medium text-ink select-all">LendLoop-demo-2026</span>.
              If Clerk asks for a code, it&rsquo;s{" "}
              <span className="font-mono font-medium text-ink">424242</span>.
            </p>
            <ul className="mt-3 space-y-1.5">
              {DEMO_PEOPLE.map(({ who, note }) => (
                <li key={who} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-mono text-[13px] text-ink select-all">
                    {who}+clerk_test@example.com
                  </span>
                  <span className="text-[13px] text-ink-3">{note}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
    </div>
  );
}
