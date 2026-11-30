"use client";

import { useMutation, useQuery } from "convex/react";
import {
  Activity,
  ArrowUpRight,
  BellRing,
  Mail,
  PlugZap,
  RotateCw,
  TriangleAlert,
} from "lucide-react";
import type { ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import type { LoanEvent } from "@/convex/lib/constants";
import { Card } from "@/components/layout";
import { RelativeTime } from "@/components/relative-time";
import { Stamp, type StampTone } from "@/components/stamp";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { shortDay } from "@/lib/dates";
import { useAction } from "@/lib/use-action";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

const STALE_AFTER_MS = 26 * 60 * 60 * 1000;

const EVENT_LABEL: Record<LoanEvent, string> = {
  "loan.requested": "New request",
  "loan.approved": "Approved",
  "loan.declined": "Declined",
  "loan.cancelled": "Cancelled",
  "loan.returned": "Returned",
};

const DELIVERY_TONE: Record<string, StampTone> = {
  delivered: "moss",
  pending: "cobalt",
  failed: "brick",
  skipped: "muted",
};

export function AutomationPanel() {
  const data = useQuery(api.admin.automation);
  const retry = useMutation(api.admin.retryNotification);
  const resolve = useMutation(api.admin.resolveFailure);
  const { run, isPending } = useAction();
  const now = useNow();

  if (data === undefined) {
    return (
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
    );
  }

  const sweepStale = !data.heartbeat || now - data.heartbeat.lastSeenAt > STALE_AFTER_MS;

  return (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-3">
        <HealthCard
          icon={data.outboundConnected ? Mail : PlugZap}
          title="Loan notifications"
          tone={data.outboundConnected ? (data.counts.failed ? "warn" : "ok") : "warn"}
          status={data.outboundConnected ? "Connected to n8n" : "Not connected"}
        >
          <span className="tabular">{data.counts.delivered}</span> sent ·{" "}
          <span className="tabular">{data.counts.pending}</span> in flight ·{" "}
          <span className={cn("tabular", data.counts.failed > 0 && "font-medium text-brick")}>
            {data.counts.failed}
          </span>{" "}
          failed
        </HealthCard>
        <HealthCard
          icon={BellRing}
          title="Overdue sweep"
          tone={sweepStale ? "warn" : "ok"}
          status={
            data.heartbeat ? (
              <>
                Last ran <RelativeTime at={data.heartbeat.lastSeenAt} />
              </>
            ) : (
              "Hasn't run yet"
            )
          }
        >
          {sweepStale
            ? "Expected every morning. If this stays stale, the n8n schedule isn't running."
            : data.heartbeat?.detail}
        </HealthCard>
        <HealthCard
          icon={TriangleAlert}
          title="Workflow failures"
          tone={data.failures.length ? "warn" : "ok"}
          status={data.failures.length ? `${data.failures.length} unresolved` : "All clear"}
        >
          Reported by the n8n error workflow, with a link to each failed run.
        </HealthCard>
      </div>

      {data.failures.length > 0 && (
        <Block title="Failed workflow runs">
          {data.failures.map((failure) => (
            <Row key={failure._id}>
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {failure.workflow}
                  {failure.node && (
                    <span className="font-normal text-ink-3"> · {failure.node}</span>
                  )}
                </p>
                <p className="mt-0.5 text-[13px] break-words text-brick">{failure.message}</p>
                <p className="mt-0.5 text-[13px] text-ink-3">
                  <RelativeTime at={failure.occurredAt} />
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                {failure.executionUrl && (
                  <Button asChild size="sm" variant="ghost">
                    <a href={failure.executionUrl} target="_blank" rel="noreferrer">
                      Open run
                      <ArrowUpRight />
                    </a>
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  loading={isPending(failure._id)}
                  onClick={() =>
                    run(failure._id, () => resolve({ failureId: failure._id }), "Marked resolved.")
                  }
                >
                  Resolve
                </Button>
              </div>
            </Row>
          ))}
        </Block>
      )}

      <Block title="Recent loan notifications" empty="No notifications yet.">
        {data.notifications.map((n) => (
          <Row key={n._id}>
            <div className="min-w-0 flex-1">
              <p>
                <span className="font-medium">{EVENT_LABEL[n.event]}</span>
                <span className="text-ink-3">
                  {" "}
                  · {n.tool} · to {n.recipient}
                </span>
              </p>
              <p className="mt-0.5 text-[13px] text-ink-3">
                <RelativeTime at={n.at} />
                {n.attempts > 1 && ` · ${n.attempts} attempts`}
                {n.lastError && (
                  <span className={cn(n.status !== "delivered" && "text-brick")}>
                    {" "}
                    · {n.lastError}
                  </span>
                )}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Stamp tone={DELIVERY_TONE[n.status]}>
                {n.status === "pending" && n.attempts > 0 ? "retrying" : n.status}
              </Stamp>
              {(n.status === "failed" || n.status === "skipped") && (
                <Button
                  size="sm"
                  variant="ghost"
                  loading={isPending(n._id)}
                  onClick={() =>
                    run(n._id, () => retry({ notificationId: n._id }), "Queued again.")
                  }
                >
                  <RotateCw />
                  Retry
                </Button>
              )}
            </div>
          </Row>
        ))}
      </Block>

      <Block title="Recent overdue reminders" empty="No reminders sent yet.">
        {data.reminders.map((r) => (
          <Row key={r._id}>
            <div className="min-w-0 flex-1">
              <p>
                <span className="font-medium">{r.tool}</span>
                <span className="text-ink-3">
                  {" "}
                  · to {r.borrower} · for {shortDay(r.forDate)}
                </span>
              </p>
              <p className="mt-0.5 text-[13px] text-ink-3">
                <RelativeTime at={r.at} />
                {r.reports > 1 && ` · ${r.reports} reports`}
                {r.error && <span className="text-brick"> · {r.error}</span>}
              </p>
            </div>
            <Stamp tone={r.status === "sent" ? "moss" : "brick"}>{r.status}</Stamp>
          </Row>
        ))}
      </Block>
    </div>
  );
}

function HealthCard({
  icon: Icon,
  title,
  status,
  tone,
  children,
}: {
  icon: typeof Activity;
  title: string;
  status: ReactNode;
  tone: "ok" | "warn";
  children: ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <span className="eyebrow text-ink-3">{title}</span>
        <Icon className={cn("size-4", tone === "ok" ? "text-moss" : "text-amber")} />
      </div>
      <p className="mt-3 flex items-center gap-2 font-display text-lg font-semibold">
        <span
          className={cn("size-2 rounded-full", tone === "ok" ? "bg-moss" : "bg-amber")}
          aria-hidden
        />
        {status}
      </p>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{children}</p>
    </Card>
  );
}

function Block({
  title,
  empty,
  children,
}: {
  title: string;
  empty?: string;
  children: ReactNode[];
}) {
  return (
    <section>
      <h2 className="mb-3 eyebrow text-ink-3">{title}</h2>
      {children.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-strong px-5 py-8 text-center text-sm text-ink-3">
          {empty}
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface shadow-card">
          {children}
        </ul>
      )}
    </section>
  );
}

function Row({ children }: { children: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 px-4 py-3.5 text-sm sm:flex-row sm:items-center">
      {children}
    </li>
  );
}
