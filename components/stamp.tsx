import type { ReactNode } from "react";
import type { Availability } from "@/convex/model/availability";
import { shortDay } from "@/lib/dates";
import { cn } from "@/lib/utils";

const TONES = {
  moss: "border-moss/45 bg-moss-soft text-moss",
  amber: "border-amber/40 bg-amber-soft text-amber",
  brick: "border-brick/45 bg-brick-soft text-brick",
  cobalt: "border-cobalt/35 bg-cobalt-soft text-cobalt",
  muted: "border-line-strong bg-sunken/70 text-ink-2",
} as const;

export type StampTone = keyof typeof TONES;

/** The library-card date stamp used for every status in the app. */
export function Stamp({
  tone,
  children,
  className,
}: {
  tone: StampTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-md border-[1.5px] px-2 font-mono text-[11px] font-medium tracking-[0.08em] whitespace-nowrap uppercase tabular",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function AvailabilityStamp({ availability }: { availability: Availability }) {
  switch (availability.state) {
    case "available":
      return <Stamp tone="moss">Available</Stamp>;
    case "on_loan":
      return <Stamp tone="amber">Out · back {shortDay(availability.until)}</Stamp>;
    case "overdue":
      return <Stamp tone="brick">Overdue</Stamp>;
  }
}
