'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { AccessibleWorkspace } from '@/modules/identity-access/application/accessible-workspaces';

export function WorkspaceChooser({
  workspaces,
}: {
  workspaces: AccessibleWorkspace[];
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function selectWorkspace(workspace: AccessibleWorkspace) {
    setPendingId(workspace.organizationId);
    const response = await fetch('/api/v1/session/organization', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: workspace.organizationId,
        organizationType: workspace.type,
      }),
    });

    if (!response.ok) {
      setPendingId(null);
      return;
    }

    const result = (await response.json()) as { redirectTo: string };
    router.replace(result.redirectTo);
    router.refresh();
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {workspaces.map((workspace) => (
        <Button
          className="h-auto justify-start gap-3 p-4 text-left"
          disabled={pendingId !== null}
          key={workspace.organizationId}
          onClick={() => selectWorkspace(workspace)}
          variant="outline"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-md bg-zinc-950 text-white">
            <Building2 className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold">{workspace.name}</span>
            <span className="block truncate text-xs font-normal capitalize text-zinc-500">
              {workspace.type} · {workspace.roleTemplateKeys.join(', ').replaceAll('_', ' ')}
            </span>
          </span>
        </Button>
      ))}
    </div>
  );
}
