"use client";

import { useAuth } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { PlugZap } from "lucide-react";
import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { Logo } from "@/components/brand/logo";
import { EmptyState } from "@/components/layout";
import { Skeleton } from "@/components/ui/misc";

export type Viewer = NonNullable<FunctionReturnType<typeof api.users.me>>;

const ViewerContext = createContext<Viewer | null>(null);

export function useViewer() {
  const viewer = use(ViewerContext);
  if (!viewer) throw new Error("useViewer must be used inside <ViewerGate>");
  return viewer;
}

/**
 * Makes sure the signed-in Clerk user has a Convex row before any page that
 * depends on it renders.
 */
export function ViewerGate({ children }: { children: ReactNode }) {
  const { isSignedIn } = useAuth();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const sync = useMutation(api.users.sync);
  const viewer = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const [syncFailed, setSyncFailed] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    sync().catch(() => setSyncFailed(true));
  }, [isAuthenticated, sync]);

  const disconnected = isSignedIn && !isLoading && !isAuthenticated;
  if (syncFailed || disconnected) {
    return (
      <div className="mx-auto max-w-md px-5 py-24">
        <EmptyState icon={PlugZap} title="We couldn’t connect your account">
          You&rsquo;re signed in, but LendLoop couldn&rsquo;t verify your session with the database.
          Refresh to try again.
        </EmptyState>
      </div>
    );
  }

  if (!viewer) return <ShellSkeleton />;
  return <ViewerContext value={viewer}>{children}</ViewerContext>;
}

function ShellSkeleton() {
  return (
    <div aria-busy aria-label="Loading">
      <div className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Logo />
          <Skeleton className="size-8 rounded-full" />
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-5 pt-10 sm:px-8">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="mt-3 h-9 w-72" />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-52 rounded-2xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
