import {
  CookingPot,
  Drill,
  Hammer,
  Package,
  PaintRoller,
  PartyPopper,
  Shovel,
  SprayCan,
  Tent,
  Truck,
  type LucideIcon,
} from "lucide-react";
import type { Category } from "@/convex/lib/constants";
import { categoryLabel } from "@/convex/lib/constants";
import { cn } from "@/lib/utils";

const ICONS: Record<Category, LucideIcon> = {
  "power-tools": Drill,
  "hand-tools": Hammer,
  garden: Shovel,
  kitchen: CookingPot,
  camping: Tent,
  cleaning: SprayCan,
  painting: PaintRoller,
  moving: Truck,
  events: PartyPopper,
  other: Package,
};

export function CategoryIcon({ category, className }: { category: Category; className?: string }) {
  const Icon = ICONS[category];
  return <Icon className={cn("size-4", className)} strokeWidth={1.75} aria-hidden />;
}

export function CategoryTag({ category, className }: { category: Category; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 eyebrow text-ink-3", className)}>
      <CategoryIcon category={category} className="size-3.5" />
      {categoryLabel(category)}
    </span>
  );
}
