"use client";

import { formatDistanceStrict } from "date-fns";
import { timestamp } from "@/lib/dates";
import { useNow } from "@/lib/use-now";
import { Tooltip } from "./ui/misc";

export function RelativeTime({ at }: { at: number }) {
  const now = useNow();
  const label =
    Math.abs(now - at) < 45_000 ? "just now" : formatDistanceStrict(at, now, { addSuffix: true });

  return (
    <Tooltip content={timestamp(at)}>
      <time dateTime={new Date(at).toISOString()} className="whitespace-nowrap">
        {label}
      </time>
    </Tooltip>
  );
}
