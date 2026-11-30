"use client";

import { UserButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import {
  HandHelping,
  Inbox,
  LayoutGrid,
  Package,
  Plus,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { Logo } from "@/components/brand/logo";
import { ToolFormDialog } from "@/components/tools/tool-form-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useViewer, ViewerGate } from "./viewer";

type NavItem = { href: string; label: string; short: string; icon: LucideIcon; badge?: number };

function useNav(): NavItem[] {
  const viewer = useViewer();
  const incoming = useQuery(api.loans.pendingIncomingCount) ?? 0;
  const items: NavItem[] = [
    { href: "/tools", label: "Board", short: "Board", icon: LayoutGrid },
    { href: "/listings", label: "My listings", short: "Listings", icon: Package },
    { href: "/requests", label: "My requests", short: "Requests", icon: HandHelping },
    { href: "/incoming", label: "Incoming", short: "Incoming", icon: Inbox, badge: incoming },
  ];
  if (viewer.role === "admin")
    items.push({ href: "/admin", label: "Admin", short: "Admin", icon: ShieldCheck });
  return items;
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Badge({ count, className }: { count?: number; className?: string }) {
  if (!count) return null;
  return (
    <span
      className={cn(
        "grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brick px-1 font-mono text-[10px] font-medium text-white tabular",
        className,
      )}
      aria-label={`${count} waiting`}
    >
      {count}
    </span>
  );
}

function TopBar() {
  const pathname = usePathname();
  const nav = useNav();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-8">
        <Link href="/tools" aria-label="LendLoop board">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(pathname, item.href) ? "page" : undefined}
              className="relative inline-flex h-9 items-center gap-2 rounded-full px-3 text-sm text-ink-2 transition-colors hover:text-ink aria-[current=page]:bg-surface aria-[current=page]:font-medium aria-[current=page]:text-ink aria-[current=page]:shadow-card"
            >
              {item.label}
              <Badge count={item.badge} />
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <ToolFormDialog
            trigger={
              <Button size="sm" className="max-sm:size-9 max-sm:px-0" aria-label="List a tool">
                <Plus />
                <span className="max-sm:sr-only">List a tool</span>
              </Button>
            }
          />
          <UserButton appearance={{ elements: { avatarBox: "size-8" } }} />
        </div>
      </div>
    </header>
  );
}

function TabBar() {
  const pathname = usePathname();
  const nav = useNav();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      aria-label="Main"
    >
      <ul className="mx-auto flex max-w-md">
        {nav.map((item) => (
          <li key={item.href} className="flex-1">
            <Link
              href={item.href}
              aria-current={isActive(pathname, item.href) ? "page" : undefined}
              className="relative flex flex-col items-center gap-1 py-2.5 text-[11px] text-ink-3 aria-[current=page]:text-cobalt"
            >
              <item.icon className="size-5" strokeWidth={1.75} />
              {item.short}
              <Badge count={item.badge} className="absolute top-1.5 left-1/2 ml-2" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ViewerGate>
      <TopBar />
      <main className="mx-auto max-w-6xl px-5 pt-8 pb-28 sm:px-8 sm:pt-10 md:pb-20">
        {children}
      </main>
      <TabBar />
    </ViewerGate>
  );
}
