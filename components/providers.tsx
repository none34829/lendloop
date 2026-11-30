"use client";

import { useAuth } from "@clerk/nextjs";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "./ui/misc";

const convex = new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
      <TooltipProvider>
        {children}
        <Toaster
          position="bottom-center"
          toastOptions={{
            classNames: {
              toast:
                "!rounded-xl !border !border-line !bg-surface !font-sans !text-ink !shadow-pop data-[type=error]:!border-brick/40",
              description: "!text-ink-2",
            },
          }}
        />
      </TooltipProvider>
    </ConvexProviderWithClerk>
  );
}
