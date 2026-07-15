import { cn } from "@/lib/utils";
import type { DistributorStatus } from "@/lib/network-builder/types";
import type { LucideIcon } from "lucide-react";
import { CheckCircle2, Clock3, Eye, Send, ShieldCheck, XCircle } from "lucide-react";

const statusStyles: Record<DistributorStatus, string> = {
  draft: "border-slate-300 bg-slate-50 text-slate-700",
  pending_review: "border-amber-300 bg-amber-50 text-amber-800",
  provisioned: "border-sky-300 bg-sky-50 text-sky-800",
  invited: "border-indigo-300 bg-indigo-50 text-indigo-800",
  active: "border-emerald-300 bg-emerald-50 text-emerald-800",
  suspended: "border-rose-300 bg-rose-50 text-rose-800",
  rejected: "border-zinc-300 bg-zinc-100 text-zinc-700",
};

const statusIcons: Record<DistributorStatus, LucideIcon> = {
  draft: Clock3,
  pending_review: Eye,
  provisioned: ShieldCheck,
  invited: Send,
  active: CheckCircle2,
  suspended: XCircle,
  rejected: XCircle,
};

export function StatusBadge({ status, className }: { status: DistributorStatus; className?: string }) {
  const Icon = statusIcons[status];

  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium", statusStyles[status], className)}>
      <Icon className="size-3.5" />
      {status.replace("_", " ")}
    </span>
  );
}
