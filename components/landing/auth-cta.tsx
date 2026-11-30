import { auth } from "@clerk/nextjs/server";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

// Resolved on the server so the call to action is in the first paint, rather
// than appearing once Clerk's client script has loaded.
export async function AuthCta({
  size = "lg",
  compact = false,
}: {
  size?: "md" | "lg";
  compact?: boolean;
}) {
  const { userId } = await auth();

  return (
    <Button asChild size={size}>
      {userId ? (
        <Link href="/tools">
          Open the board
          <ArrowRight />
        </Link>
      ) : (
        <Link href="/sign-in">
          {compact ? "Sign in" : "Sign in to lend or borrow"}
          <ArrowRight />
        </Link>
      )}
    </Button>
  );
}
