import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function MetricTile({
  label,
  value,
  detail,
  icon: Icon,
  tone = "teal",
}: {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
  tone?: "teal" | "blue" | "amber" | "slate";
}) {
  const toneStyles = {
    teal: "text-teal-700",
    blue: "text-sky-700",
    amber: "text-amber-700",
    slate: "text-zinc-700",
  };

  return (
    <div className={cn("rounded-lg border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/70", toneStyles[tone])}>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm font-medium leading-5 text-zinc-600">{label}</p>
        <span className="grid size-8 shrink-0 place-items-center rounded-md border border-zinc-200 bg-white shadow-sm">
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-3 font-sans text-3xl font-semibold leading-none tracking-normal text-zinc-950 [font-variant-numeric:tabular-nums_lining-nums]">
        {value}
      </p>
      <p className="mt-2 text-xs leading-4 text-zinc-500">{detail}</p>
    </div>
  );
}
