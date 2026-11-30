"use client";

import { useMutation, useQuery } from "convex/react";
import { HandHelping } from "lucide-react";
import Link from "next/link";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useViewer } from "@/components/app/viewer";
import { EmptyState, PageHeader, Section } from "@/components/layout";
import { LoanCard, type Loan } from "@/components/loans/loan-card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/misc";
import { shortDay } from "@/lib/dates";
import { useAction } from "@/lib/use-action";

export default function RequestsPage() {
  const loans = useQuery(api.loans.mine);
  const viewer = useViewer();
  const cancel = useMutation(api.loans.cancel);
  const { run } = useAction();

  const withdraw = (loan: Loan, label: string) => (
    <ConfirmDialog
      title={loan.status === "pending" ? "Withdraw this request?" : "Cancel this booking?"}
      description={`${loan.owner.firstName} will be told ${formatDates(loan)} are free again.`}
      confirmLabel={label}
      tone="danger"
      onConfirm={async () =>
        (
          await run(
            loan._id,
            () => cancel({ loanId: loan._id as Id<"loans"> }),
            "Done. The dates are free again.",
          )
        ).ok
      }
      trigger={
        <Button size="sm" variant="ghost">
          {label}
        </Button>
      }
    />
  );

  const withYou = loans?.filter((l) => l.status === "approved" && l.isOut) ?? [];
  const upcoming = loans?.filter((l) => l.status === "approved" && !l.isOut) ?? [];
  const waiting = loans?.filter((l) => l.status === "pending") ?? [];
  const history =
    loans?.filter((l) => ["returned", "declined", "cancelled"].includes(l.status)) ?? [];

  return (
    <>
      <PageHeader
        eyebrow="My requests"
        title="Things you're borrowing"
        description="Everything you've asked for, what's with you now, and what's coming up."
      />

      {!viewer.hasEmail && (
        <p className="mb-8 rounded-xl border border-amber/30 bg-amber-soft px-4 py-3 text-sm text-amber">
          Your account has no verified email, so you won&rsquo;t get updates or reminders. Add one
          from your profile menu.
        </p>
      )}

      {loans === undefined ? (
        <ListSkeleton />
      ) : loans.length === 0 ? (
        <EmptyState
          icon={HandHelping}
          title="You haven't borrowed anything yet"
          action={
            <Button asChild>
              <Link href="/tools">Browse the board</Link>
            </Button>
          }
        >
          Find something on the board, pick your dates, and the owner gets a note straight away.
        </EmptyState>
      ) : (
        <>
          {withYou.length > 0 && (
            <Section title="With you now" count={withYou.length}>
              <div className="space-y-3">
                {withYou.map((loan) => (
                  <LoanCard
                    key={loan._id}
                    loan={loan}
                    perspective="borrower"
                    notice={
                      loan.isOverdue ? (
                        <p className="mt-3 rounded-lg bg-brick-soft px-3 py-2 text-sm text-brick">
                          This was due back {shortDay(loan.endDate)}. Please arrange the return with{" "}
                          {loan.owner.firstName}.
                        </p>
                      ) : undefined
                    }
                  />
                ))}
              </div>
            </Section>
          )}
          {upcoming.length > 0 && (
            <Section title="Coming up" count={upcoming.length}>
              <div className="space-y-3">
                {upcoming.map((loan) => (
                  <LoanCard
                    key={loan._id}
                    loan={loan}
                    perspective="borrower"
                    actions={withdraw(loan, "Cancel booking")}
                  />
                ))}
              </div>
            </Section>
          )}
          {waiting.length > 0 && (
            <Section title="Waiting for an answer" count={waiting.length}>
              <div className="space-y-3">
                {waiting.map((loan) => (
                  <LoanCard
                    key={loan._id}
                    loan={loan}
                    perspective="borrower"
                    actions={withdraw(loan, "Withdraw")}
                  />
                ))}
              </div>
            </Section>
          )}
          {history.length > 0 && (
            <Section title="History" count={history.length}>
              <div className="space-y-3">
                {history.map((loan) => (
                  <LoanCard key={loan._id} loan={loan} perspective="borrower" />
                ))}
              </div>
            </Section>
          )}
        </>
      )}
    </>
  );
}

function formatDates(loan: Loan) {
  return loan.startDate === loan.endDate
    ? shortDay(loan.startDate)
    : `${shortDay(loan.startDate)}–${shortDay(loan.endDate)}`;
}

function ListSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-32 rounded-2xl" />
      ))}
    </div>
  );
}
