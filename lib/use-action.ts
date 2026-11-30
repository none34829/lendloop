"use client";

import { useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "./errors";

type Result<T> = { ok: true; value: T } | { ok: false };

/**
 * Runs a mutation with a pending flag keyed by action, and turns failures into
 * a toast carrying the server's message.
 */
export function useAction() {
  const [pending, setPending] = useState<string | null>(null);

  async function run<T>(key: string, work: () => Promise<T>, success?: string): Promise<Result<T>> {
    setPending(key);
    try {
      const value = await work();
      if (success) toast.success(success);
      return { ok: true, value };
    } catch (error) {
      toast.error(errorMessage(error));
      return { ok: false };
    } finally {
      setPending(null);
    }
  }

  return { pending, run, isPending: (key: string) => pending === key };
}
