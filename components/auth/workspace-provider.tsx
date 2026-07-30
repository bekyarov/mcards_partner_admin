'use client';

import { createContext, useContext, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AccessibleWorkspace } from '@/modules/identity-access/application/accessible-workspaces';
import type { PermissionKey } from '@/modules/identity-access/domain/catalog';
import { adminQueryKeys } from '@/lib/client/admin-query';

type WorkspaceContextValue = {
  user: { id: string; name: string | null; email: string };
  selectedWorkspace: AccessibleWorkspace;
  workspaces: AccessibleWorkspace[];
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  value,
  children,
}: {
  value: WorkspaceContextValue;
  children: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const cacheScope = `${value.user.id}:${value.selectedWorkspace.type}:${value.selectedWorkspace.organizationId}`;
  useEffect(() => {
    const markerKey = ['admin-workspace-cache-scope'] as const;
    const previous = queryClient.getQueryData<string>(markerKey);
    if (previous && previous !== cacheScope) {
      queryClient.removeQueries({ queryKey: adminQueryKeys.all });
    }
    queryClient.setQueryData(markerKey, cacheScope);
  }, [cacheScope, queryClient]);

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}

export function useHasPermission(permission: PermissionKey) {
  const workspace = useWorkspace();
  return workspace?.selectedWorkspace.permissionKeys.includes(permission) ?? false;
}

export function PermissionGate({
  permission,
  children,
  fallback = null,
}: {
  permission: PermissionKey;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  return useHasPermission(permission) ? children : fallback;
}
