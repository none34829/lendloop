import { Compass } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { EmptyState } from "@/components/layout";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-8 px-5">
      <Link href="/">
        <Logo />
      </Link>
      <EmptyState
        icon={Compass}
        title="This page wandered off"
        action={
          <Button asChild variant="secondary">
            <Link href="/">Back to LendLoop</Link>
          </Button>
        }
      >
        Like a ladder nobody remembers lending. Let&rsquo;s get you back somewhere familiar.
      </EmptyState>
    </div>
  );
}
