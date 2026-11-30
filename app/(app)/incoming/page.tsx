"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Check, Inbox, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { EmptyState, PageHeader, Section } from "@/components/layout";
import { LoanCard } from "@/components/loans/loan-card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/misc";
import { useAction } from "@/lib/use-action";
import { plural } from "@/lib/utils";

type IncomingLoan = FunctionReturnType<typeof api.loans.incoming>[number];

export default function IncomingPage() {
  const loans = useQuery(api.loans.incoming);
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const { run, isPending } = useAction();

  async function onApprove(loan: IncomingLoan) {
    const result = await run(`approve-${loan._id}`, () => approve({ loanId: loan._id }));
    if (!result.ok) return;
    toast.success(`Approved. ${loan.borrower.firstName} is getting an email now.`, {
      description: result.value.autoDeclined
        ? `${plural(result.value.autoDeclined, "overlapping request")} declined automatically.`
        : undefined,
    });
  }

  const pending = loans?.filter((l) => l.status === "pending") ?? [];
  const out = (loans?.filter((l) => l.status === "approved" && l.isOut) ?? []).sort(
    (a, b) => Number(b.isOverdue) - Number(a.isOverdue),
  );
  const upcoming = loans?.filter((l) => l.status === "approved" && !l.isOut) ?? [];
  const history =
    loans?.filter((l) => ["returned", "declined", "cancelled"].includes(l.status)) ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Incoming"
        title="Requests for your things"
        description="Say yes or no, see what's out, and mark things returned when they come home."
      />

      {loans === undefined ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : loans.length === 0 ? (
        <EmptyState icon={Inbox} title="No requests yet">
          When a neighbor asks to borrow one of your listings, it shows up here and you get an
          email.
        </EmptyState>
      ) : (
        <>
          <Section title="Needs your answer" count={pending.length}>
            {pending.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line-strong px-5 py-6 text-center text-sm text-ink-3">
                You&rsquo;re all caught up.
              </p>
            ) : (
              <div className="space-y-3">
                {pending.map((loan) => (
                  <LoanCard
                    key={loan._id}
                    loan={loan}
                    perspective="owner"
                    notice={
                      loan.clashesWithBooking ? (
                        <Warning>
                          These dates clash with a loan you&rsquo;ve already approved.
                        </Warning>
                      ) : loan.overlappingRequests > 0 ? (
                        <Warning>
                          Approving this declines{" "}
                          {plural(loan.overlappingRequests, "other request")} for the same days.
                        </Warning>
                      ) : undefined
                    }
                    actions={
                      <>
                        <ConfirmDialog
                          title={`Decline ${loan.borrower.firstName}'s request?`}
                          description={`${loan.borrower.firstName} gets a short, polite email. No reason needed.`}
                          confirmLabel="Decline"
                          tone="danger"
                          onConfirm={async () =>
                            (
                              await run(
                                `decline-${loan._id}`,
                                () => decline({ loanId: loan._id }),
                                "Request declined.",
                              )
                            ).ok
                          }
                          trigger={
                            <Button size="sm" variant="ghost">
                              Decline
                            </Button>
                          }
                        />
                        <Button
                          size="sm"
                          disabled={loan.clashesWithBooking}
                          loading={isPending(`approve-${loan._id}`)}
                          onClick={() => onApprove(loan)}
                        >
                          <Check />
                          Approve
                        </Button>
                      </>
                    }
                  />
                ))}
              </div>
            )}
          </Section>

          {out.length > 0 && (
            <Section title="Out on loan" count={out.length}>
              <div className="space-y-3">
                {out.map((loan) => (
                  <LoanCard
                    key={loan._id}
                    loan={loan}
                    perspective="owner"
                    actions={
                      <ConfirmDialog
                        title={`Got the ${loan.tool.name} back?`}
                        description={`This closes the loan and thanks ${loan.borrower.firstName}. The tool shows as available again.`}
                        confirmLabel="Mark returned"
                        onConfirm={async () =>
                          (
                            await run(
                              `return-${loan._id}`,
                              () => markReturned({ loanId: loan._id }),
                              "Marked returned.",
                            )
                          ).ok
                        }
                        trigger={
                          <Button size="sm" variant={loan.isOverdue ? "primary" : "secondary"}>
                            Mark returned
                          </Button>
                        }
                      />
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
                  <LoanCard key={loan._id} loan={loan} perspective="owner" />
                ))}
              </div>
            </Section>
          )}

          {history.length > 0 && (
            <Section title="History" count={history.length}>
              <div className="space-y-3">
                {history.map((loan) => (
                  <LoanCard key={loan._id} loan={loan} perspective="owner" />
                ))}
              </div>
            </Section>
          )}
        </>
      )}
    </>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-soft px-3 py-2 text-sm text-amber">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}
