"use client";

import { ShieldAlert } from "lucide-react";
import { Tabs } from "radix-ui";
import { useViewer } from "@/components/app/viewer";
import { EmptyState, PageHeader } from "@/components/layout";
import { AutomationPanel } from "./automation-panel";
import { ListingsPanel } from "./listings-panel";
import { LoansPanel } from "./loans-panel";
import { MembersPanel } from "./members-panel";

const TABS = [
  { value: "loans", label: "Loans", panel: LoansPanel },
  { value: "listings", label: "Listings", panel: ListingsPanel },
  { value: "members", label: "Members", panel: MembersPanel },
  { value: "automation", label: "Automation", panel: AutomationPanel },
];

export default function AdminPage() {
  const viewer = useViewer();

  if (viewer.role !== "admin") {
    return (
      <EmptyState icon={ShieldAlert} title="Admins only">
        This part of LendLoop is for the people who keep the board tidy.
      </EmptyState>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Keeping the board healthy"
        description="Every loan on LendLoop, moderation, trusted lenders, and how the automations are doing."
      />
      <Tabs.Root defaultValue="loans">
        <Tabs.List
          aria-label="Admin sections"
          className="mb-6 flex [scrollbar-width:none] gap-1 overflow-x-auto rounded-full border border-line bg-surface p-1 shadow-card sm:inline-flex"
        >
          {TABS.map((tab) => (
            <Tabs.Trigger
              key={tab.value}
              value={tab.value}
              className="h-9 shrink-0 rounded-full px-4 text-sm text-ink-2 transition-colors hover:text-ink data-[state=active]:bg-ink data-[state=active]:text-paper"
            >
              {tab.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {TABS.map(({ value, panel: Panel }) => (
          <Tabs.Content key={value} value={value} className="focus-visible:outline-none">
            <Panel />
          </Tabs.Content>
        ))}
      </Tabs.Root>
    </>
  );
}
