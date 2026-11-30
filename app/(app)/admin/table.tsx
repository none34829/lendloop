import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr className="border-b border-line">
            {head.map((label) => (
              <th key={label} scope="col" className="px-4 py-3 eyebrow font-medium text-ink-3">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export function Cell({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn("px-4 py-3 align-middle", className)}>{children}</td>;
}

export function Person({
  name,
  email,
  badge,
}: {
  name: string;
  email: string | null;
  badge?: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1 truncate font-medium">
        {name}
        {badge}
      </p>
      <p className="truncate text-[13px] text-ink-3">{email ?? "No verified email"}</p>
    </div>
  );
}

export function TableSkeleton() {
  return <Skeleton className="h-72 rounded-2xl" />;
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-line-strong px-5 py-10 text-center text-sm text-ink-3">
      {children}
    </p>
  );
}
