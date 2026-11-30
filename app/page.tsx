import { preloadQuery } from "convex/nextjs";
import { BellRing, CalendarCheck, PackagePlus } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { AuthCta } from "@/components/landing/auth-cta";
import { PublicBoard } from "@/components/landing/public-board";
import { TagStack } from "@/components/landing/tag-stack";
import { api } from "@/convex/_generated/api";

const STEPS = [
  {
    icon: PackagePlus,
    title: "List what's in your shed",
    body: "A name, a category, its condition and a line about it. Takes about a minute.",
  },
  {
    icon: CalendarCheck,
    title: "Ask for the days you need",
    body: "Pick dates on the listing. The owner gets an email and says yes or no.",
  },
  {
    icon: BellRing,
    title: "Bring it back",
    body: "The owner marks it returned. Running late? LendLoop sends a friendly nudge so nobody has to.",
  },
];

export default async function HomePage() {
  const tools = await preloadQuery(api.tools.listPublic, {});

  return (
    <div className="overflow-x-clip">
      <header className="mx-auto flex h-20 max-w-6xl items-center justify-between px-5 sm:px-8">
        <Logo />
        <AuthCta size="md" compact />
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-8 pb-16 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-14 lg:pb-24">
          <div>
            <p className="mb-5 eyebrow text-cobalt">A tool library for your street</p>
            <h1 className="font-display text-[44px] leading-[1.02] font-semibold tracking-[-0.03em] text-balance sm:text-6xl lg:text-[68px]">
              Borrow what you need. <span className="text-ink-3">Lend what you don&rsquo;t.</span>
            </h1>
            <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-ink-2">
              LendLoop is a shared shelf for the neighborhood. List the drill you use twice a year,
              borrow the ladder you need once, and let the requests, approvals and reminders take
              care of themselves.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
              <AuthCta />
              <span className="text-sm text-ink-3">Free between neighbors. No deposits.</span>
            </div>
          </div>
          <TagStack preloaded={tools} />
        </section>

        <section className="border-y border-line bg-surface/60">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
            <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <p className="mb-2 eyebrow text-cobalt">On the shelf right now</p>
                <h2 className="font-display text-3xl font-semibold tracking-tight">
                  Ready to borrow today
                </h2>
              </div>
              <p className="max-w-xs text-sm text-ink-3 sm:text-right">
                Sign in to see who&rsquo;s lending, check dates and send a request.
              </p>
            </div>
            <PublicBoard preloaded={tools} />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
          <p className="mb-2 eyebrow text-cobalt">How it works</p>
          <h2 className="max-w-xl font-display text-3xl font-semibold tracking-tight">
            Three steps, and most of them happen on their own.
          </h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="rounded-2xl border border-line bg-surface p-6 shadow-card"
              >
                <div className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-xl bg-cobalt-soft text-cobalt">
                    <step.icon className="size-5" strokeWidth={1.75} />
                  </span>
                  <span className="font-mono text-sm text-ink-3">0{index + 1}</span>
                </div>
                <h3 className="mt-6 font-display text-lg font-semibold">{step.title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-sm text-ink-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <Logo className="scale-90 opacity-80" />
          <p>LendLoop is a fictional company. The neighbors are real enough.</p>
        </div>
      </footer>
    </div>
  );
}
