import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip } from "./ui/misc";

const AVATAR_TONES = [
  "bg-[#e8ecfb] text-[#2a45c2]",
  "bg-[#e3f0e6] text-[#2d744b]",
  "bg-[#f9eed3] text-[#8f610d]",
  "bg-[#fae4db] text-[#b03c1d]",
  "bg-[#ece6f6] text-[#5b3f99]",
];

function toneFor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function Avatar({ id, name, className }: { id: string; name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid size-7 shrink-0 place-items-center rounded-full font-display text-[13px] font-semibold",
        toneFor(id),
        className,
      )}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

export function TrustedBadge({ className }: { className?: string }) {
  return (
    <Tooltip content="Trusted Lender: vouched for by the LendLoop team.">
      <span className={cn("inline-flex items-center text-cobalt", className)}>
        <BadgeCheck className="size-4" strokeWidth={2} aria-label="Trusted Lender" />
      </span>
    </Tooltip>
  );
}

export function NeighborName({
  neighbor,
  isYou = false,
  className,
}: {
  neighbor: { firstName: string; isTrusted: boolean };
  isYou?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1 font-medium text-ink", className)}>
      {isYou ? "You" : neighbor.firstName}
      {neighbor.isTrusted && <TrustedBadge />}
    </span>
  );
}
