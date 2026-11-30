import type { Metadata } from "next";
import { Suspense } from "react";
import { Board } from "./board";

export const metadata: Metadata = { title: "Board" };

export default function BoardPage() {
  return (
    <Suspense>
      <Board />
    </Suspense>
  );
}
