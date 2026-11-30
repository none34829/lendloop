"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ArrowLeft, CalendarClock, Inbox, PackageX, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/convex/_generated/api";
import { conditionLabel, CONDITIONS } from "@/convex/lib/constants";
import { Card, EmptyState } from "@/components/layout";
import { Avatar, NeighborName } from "@/components/neighbor";
import { AvailabilityStamp, Stamp } from "@/components/stamp";
import { CategoryTag } from "@/components/tools/category";
import { RequestPanel } from "@/components/tools/request-panel";
import { ToolFormDialog } from "@/components/tools/tool-form-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/misc";
import { dayCount, formatRange, todayIso } from "@/lib/dates";
import { useAction } from "@/lib/use-action";
import { plural } from "@/lib/utils";

type Tool = NonNullable<FunctionReturnType<typeof api.tools.get>>;

export function ToolDetail({ toolId }: { toolId: string }) {
  const tool = useQuery(api.tools.get, { toolId });

  if (tool === undefined) return <DetailSkeleton />;
  if (tool === null) {
    return (
      <EmptyState
        icon={PackageX}
        title="This listing isn't on the board"
        action={
          <Button asChild variant="secondary">
            <Link href="/tools">Back to the board</Link>
          </Button>
        }
      >
        It may have been taken down by its owner, or the link is wrong.
      </EmptyState>
    );
  }

  const condition = CONDITIONS.find((c) => c.value === tool.condition);

  return (
    <div>
      <Link
        href="/tools"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-ink-2 transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-4" />
        The board
      </Link>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
        <article>
          <CategoryTag category={tool.category} />
          <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-balance sm:text-[44px] sm:leading-[1.05]">
            {tool.name}
          </h1>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <AvailabilityStamp availability={tool.availability} />
            <Stamp tone="muted">{conditionLabel(tool.condition)}</Stamp>
          </div>
          <p className="mt-6 max-w-2xl text-[17px] leading-relaxed whitespace-pre-line text-ink-2">
            {tool.description}
          </p>
          {condition && <p className="mt-2 text-sm text-ink-3">Condition: {condition.hint}</p>}

          <div className="mt-8 flex items-center gap-3 rounded-2xl border border-line bg-surface/70 p-4">
            <Avatar id={tool.owner._id} name={tool.owner.firstName} className="size-10 text-base" />
            <div className="text-sm">
              <p>
                Lent by <NeighborName neighbor={tool.owner} isYou={tool.isMine} />
              </p>
              <p className="text-ink-3">
                {tool.owner.isTrusted ? "Trusted Lender · " : ""}On the board since{" "}
                {new Date(tool.listedAt).toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                })}
              </p>
            </div>
          </div>

          {tool.bookings.length > 0 && (
            <section className="mt-8">
              <h2 className="mb-3 eyebrow text-ink-3">Already booked</h2>
              <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
                {tool.bookings.map((booking) => (
                  <li key={booking.startDate} className="flex items-center gap-3 px-4 py-3 text-sm">
                    <CalendarClock className="size-4 text-ink-3" />
                    <span className="font-medium">
                      {formatRange(booking.startDate, booking.endDate)}
                    </span>
                    <span className="text-ink-3">
                      {dayCount(booking.startDate, booking.endDate)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!tool.isMine && (
            <section className="mt-10 max-w-xl">
              <h2 className="mb-4 eyebrow text-ink-3">How borrowing works</h2>
              <ol className="space-y-4">
                {[
                  `Pick your dates and send a request. ${tool.owner.firstName} gets an email right away.`,
                  `You'll get an email too, as soon as ${tool.owner.firstName} says yes or no.`,
                  "Collect it, use it, bring it back by the last day. If it runs late, LendLoop sends a friendly reminder.",
                ].map((step, index) => (
                  <li key={step} className="flex gap-3 text-[15px] leading-relaxed text-ink-2">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full border border-line-strong font-mono text-[11px] text-ink-3">
                      {index + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </article>

        <aside>
          <Card className="p-5 lg:sticky lg:top-24">
            {tool.isMine ? (
              <OwnerPanel tool={tool} />
            ) : tool.viewerLoan ? (
              <ViewerLoanPanel tool={tool} loan={tool.viewerLoan} />
            ) : (
              <RequestPanel
                toolId={tool._id}
                ownerName={tool.owner.firstName}
                bookings={tool.bookings}
              />
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}

function OwnerPanel({ tool }: { tool: Tool }) {
  const router = useRouter();
  const remove = useMutation(api.tools.remove);
  const { run } = useAction();

  return (
    <div>
      <h2 className="font-display text-lg font-semibold">This one&rsquo;s yours</h2>
      <p className="mt-0.5 text-sm text-ink-2">
        Neighbors see everything on this page except the button below.
      </p>

      {tool.pendingCount > 0 && (
        <Link
          href="/incoming"
          className="mt-4 flex items-center gap-3 rounded-xl border border-cobalt/30 bg-cobalt-soft px-4 py-3 text-sm text-cobalt transition-colors hover:border-cobalt/60"
        >
          <Inbox className="size-4" />
          <span className="font-medium">
            {plural(tool.pendingCount, "request")} waiting for you
          </span>
        </Link>
      )}

      <div className="mt-5 grid gap-2">
        <ToolFormDialog
          tool={tool}
          trigger={
            <Button variant="secondary">
              <Pencil />
              Edit listing
            </Button>
          }
        />
        <ConfirmDialog
          title={`Take down the ${tool.name}?`}
          description="It disappears from the board. Anyone waiting on a request is told it's no longer available."
          confirmLabel="Take it down"
          tone="danger"
          onConfirm={async () => {
            const result = await run(
              "remove",
              () => remove({ toolId: tool._id }),
              "Listing taken down.",
            );
            if (result.ok) router.push("/listings");
            return result.ok;
          }}
          trigger={
            <Button variant="danger-ghost">
              <Trash2 />
              Take it down
            </Button>
          }
        />
      </div>
    </div>
  );
}

function ViewerLoanPanel({ tool, loan }: { tool: Tool; loan: NonNullable<Tool["viewerLoan"]> }) {
  const cancel = useMutation(api.loans.cancel);
  const { run } = useAction();
  const upcoming = loan.status === "pending" || loan.startDate > todayIso();

  return (
    <div>
      <Stamp tone={loan.status === "pending" ? "cobalt" : "moss"}>
        {loan.status === "pending" ? "Request sent" : "Approved"}
      </Stamp>
      <h2 className="mt-4 font-display text-xl leading-snug font-semibold">
        {loan.status === "pending"
          ? `Waiting for ${tool.owner.firstName} to answer`
          : `You're borrowing it ${formatRange(loan.startDate, loan.endDate)}`}
      </h2>
      <p className="mt-1.5 text-sm text-ink-2">
        {loan.status === "pending"
          ? `You asked for ${formatRange(loan.startDate, loan.endDate)}. You'll get an email when ${tool.owner.firstName} replies.`
          : `Arrange pick-up with ${tool.owner.firstName}. ${tool.owner.firstName} marks it returned when it's back.`}
      </p>
      <div className="mt-5 grid gap-2">
        <Button asChild variant="secondary">
          <Link href="/requests">See all my requests</Link>
        </Button>
        {upcoming && (
          <ConfirmDialog
            title={loan.status === "pending" ? "Withdraw this request?" : "Cancel this booking?"}
            description={`${tool.owner.firstName} will be told the dates are free again.`}
            confirmLabel={loan.status === "pending" ? "Withdraw request" : "Cancel booking"}
            tone="danger"
            onConfirm={async () =>
              (
                await run(
                  "cancel",
                  () => cancel({ loanId: loan._id }),
                  "Done. The dates are free again.",
                )
              ).ok
            }
            trigger={
              <Button variant="danger-ghost">
                {loan.status === "pending" ? "Withdraw request" : "Cancel booking"}
              </Button>
            }
          />
        )}
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="grid gap-10 pt-10 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div>
        <Skeleton className="h-4 w-24" />
        <Skeleton className="mt-4 h-11 w-3/4" />
        <Skeleton className="mt-6 h-24 w-full" />
      </div>
      <Skeleton className="h-[480px] rounded-2xl" />
    </div>
  );
}
