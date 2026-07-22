'use client';

import { createContext, useContext } from 'react';
import type { AccessibleWorkspace } from '@/modules/identity-access/application/accessible-workspaces';
import type { PermissionKey } from '@/modules/identity-access/domain/catalog';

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
