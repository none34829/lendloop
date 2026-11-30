"use client";

import {
  BellRing,
  BellOff,
  Clock,
  MailCheck,
  MailMinus,
  MailWarning,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import type { LoanEvent } from "@/convex/lib/constants";
import type { ActivityItem } from "@/convex/model/activity";
import { RelativeTime } from "@/components/relative-time";
import { cn } from "@/lib/utils";

type Perspective = "owner" | "borrower";

const ABOUT: Record<LoanEvent, string> = {
  "loan.requested": "about the request",
  "loan.approved": "about the approval",
  "loan.declined": "that it was declined",
  "loan.cancelled": "about the cancellation",
  "loan.returned": "that it's back",
};

function describe(
  item: ActivityItem,
  perspective: Perspective,
  names: Record<Perspective, string>,
): { icon: LucideIcon; tone: string; text: string } {
  if (item.kind === "reminder") {
    const who = perspective === "borrower" ? "you" : names.borrower;
    return item.status === "sent"
      ? { icon: BellRing, tone: "text-amber", text: `Overdue reminder sent to ${who}` }
      : {
          icon: BellOff,
          tone: "text-brick",
          text: `Reminder to ${who} failed. It'll retry on the next run`,
        };
  }

  const isViewer = item.audience === perspective;
  const who = isViewer ? "you" : names[item.audience];
  const about = ABOUT[item.event];
  switch (item.status) {
    case "delivered":
      return {
        icon: MailCheck,
        tone: "text-moss",
        text: `${isViewer ? "You were" : `${who} was`} emailed ${about}`,
      };
    case "pending":
      return { icon: Clock, tone: "text-ink-3", text: `Emailing ${who} ${about}…` };
    case "failed":
      return { icon: MailWarning, tone: "text-brick", text: `Couldn't email ${who} ${about}` };
    case "skipped":
      return {
        icon: MailMinus,
        tone: "text-ink-3",
        text: `No email to ${who}${item.detail ? `: ${item.detail.replace(/\.$/, "").toLowerCase()}` : ""}`,
      };
  }
}

export function ActivityFeed({
  items,
  perspective,
  names,
}: {
  items: ActivityItem[];
  perspective: Perspective;
  names: Record<Perspective, string>;
}) {
  const [expanded, setExpanded] = useState(false);
  if (items.length === 0) return null;
  const shown = expanded ? items : items.slice(0, 1);

  return (
    <div className="flex flex-col gap-1.5">
      <ul className="space-y-1.5" aria-label="Automation activity">
        {shown.map((item, index) => {
          const { icon: Icon, tone, text } = describe(item, perspective, names);
          return (
            <li
              key={`${item.kind}-${item.at}-${index}`}
              className="flex items-start gap-2 text-[13px] text-ink-2"
            >
              <Icon className={cn("mt-px size-3.5 shrink-0", tone)} strokeWidth={2} />
              <span>
                {text}{" "}
                <span className="text-ink-3">
                  · <RelativeTime at={item.at} />
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {items.length > 1 && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="self-start text-[13px] font-medium text-cobalt hover:underline"
        >
          {expanded ? "Show less" : `Show all activity (${items.length})`}
        </button>
      )}
    </div>
  );
}
