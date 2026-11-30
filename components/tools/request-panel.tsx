"use client";

import { useMutation } from "convex/react";
import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { DayPicker, type DateRange } from "react-day-picker";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { LIMITS } from "@/convex/lib/constants";
import { Button } from "@/components/ui/button";
import { Counter, Field, Textarea } from "@/components/ui/form";
import { dayCount, formatRange, fromIsoDate, toIsoDate, todayIso } from "@/lib/dates";
import { useAction } from "@/lib/use-action";

export function RequestPanel({
  toolId,
  ownerName,
  bookings,
}: {
  toolId: Id<"tools">;
  ownerName: string;
  bookings: { startDate: string; endDate: string }[];
}) {
  const request = useMutation(api.loans.request);
  const { run, isPending } = useAction();
  const [range, setRange] = useState<DateRange | undefined>();
  const [note, setNote] = useState("");

  const today = fromIsoDate(todayIso());
  const horizon = new Date(today);
  horizon.setDate(horizon.getDate() + LIMITS.bookingHorizonDays);
  const booked = bookings.map((b) => ({
    from: fromIsoDate(b.startDate),
    to: fromIsoDate(b.endDate),
  }));

  const start = range?.from ? toIsoDate(range.from) : null;
  const end = range?.to ? toIsoDate(range.to) : start;

  async function submit() {
    if (!start || !end) return;
    const result = await run(
      "request",
      () => request({ toolId, startDate: start, endDate: end, note: note.trim() || undefined }),
      `Request sent. We've let ${ownerName} know.`,
    );
    if (result.ok) {
      setRange(undefined);
      setNote("");
    }
  }

  return (
    <div>
      <h2 className="font-display text-lg font-semibold">Borrow it</h2>
      <p className="mt-0.5 text-sm text-ink-2">Pick the first and last day you need it.</p>

      <div className="-mx-2 mt-3 flex justify-center">
        <DayPicker
          mode="range"
          selected={range}
          onSelect={setRange}
          excludeDisabled
          max={LIMITS.loanLengthDays - 1}
          startMonth={today}
          endMonth={horizon}
          disabled={[{ before: today }, { after: horizon }, ...booked]}
          modifiers={{ booked }}
          modifiersClassNames={{ booked: "booked" }}
          weekStartsOn={1}
          showOutsideDays
        />
      </div>

      <div className="mt-2 flex items-center gap-2 rounded-xl bg-sunken/70 px-3.5 py-2.5 text-sm">
        <CalendarDays className="size-4 shrink-0 text-ink-3" />
        {start && end ? (
          <span>
            <span className="font-medium">{formatRange(start, end)}</span>
            <span className="text-ink-3"> · {dayCount(start, end)}</span>
          </span>
        ) : (
          <span className="text-ink-3">No dates picked yet</span>
        )}
      </div>

      <Field
        label={`Anything ${ownerName} should know?`}
        htmlFor="request-note"
        className="mt-5"
        aside={<Counter value={note.length} max={LIMITS.note.max} />}
        hint="Optional. Only the owner sees this."
      >
        <Textarea
          id="request-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="What it's for, when you could pick it up…"
          className="min-h-20"
        />
      </Field>

      <Button
        className="mt-5 w-full"
        size="lg"
        disabled={!start || note.length > LIMITS.note.max}
        loading={isPending("request")}
        onClick={submit}
      >
        Request to borrow
      </Button>
      {bookings.length > 0 && (
        <p className="mt-3 text-center text-[13px] text-ink-3">
          Struck-through days are already booked.
        </p>
      )}
    </div>
  );
}
