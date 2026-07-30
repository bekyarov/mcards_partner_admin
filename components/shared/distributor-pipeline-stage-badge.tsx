import {
  Archive,
  CheckCircle2,
  PauseCircle,
  Send,
  ShieldCheck,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { DistributorPipelineStage } from '@/modules/organizations';
import { cn } from '@/lib/utils';

const stagePresentation: Record<
  DistributorPipelineStage,
  { icon: LucideIcon; label: string; className: string }
> = {
  provisioned: {
    icon: Wrench,
    label: 'provisioned',
    className: 'border-sky-300 bg-sky-50 text-sky-800',
  },
  invited: {
    icon: Send,
    label: 'invited',
    className: 'border-indigo-300 bg-indigo-50 text-indigo-800',
  },
  ready: {
    icon: ShieldCheck,
    label: 'ready',
    className: 'border-violet-300 bg-violet-50 text-violet-800',
  },
  active: {
    icon: CheckCircle2,
    label: 'live',
    className: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  },
  suspended: {
    icon: PauseCircle,
    label: 'suspended',
    className: 'border-rose-300 bg-rose-50 text-rose-800',
  },
  archived: {
    icon: Archive,
    label: 'archived',
    className: 'border-zinc-300 bg-zinc-100 text-zinc-700',
  },
};

export function DistributorPipelineStageBadge({
  className,
  stage,
}: {
  className?: string;
  stage: DistributorPipelineStage;
}) {
  const presentation = stagePresentation[stage];
  const Icon = presentation.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium',
        presentation.className,
        className
      )}
    >
      <Icon className="size-3.5" />
      {presentation.label}
    </span>
  );
}
