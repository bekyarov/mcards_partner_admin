import type { OrganizationType } from '../../organizations/domain/organization';
import type { AccessPath } from './access';

export type WorkspaceSelectionCandidate = {
  organizationId: string;
  type: OrganizationType;
  name: string;
  accessPaths: AccessPath[];
  roleTemplateKeys: string[];
  permissionKeys: string[];
  governingPartnerOrganizationId: string | null;
};

export function selectWorkspace<T extends WorkspaceSelectionCandidate>(
  workspaces: readonly T[],
  input: { organizationId?: string | null; type?: OrganizationType }
): T | null {
  const candidates = input.type
    ? workspaces.filter(({ type }) => type === input.type)
    : [...workspaces];
  if (input.organizationId) {
    return (
      candidates.find(
        ({ organizationId }) => organizationId === input.organizationId
      ) ?? null
    );
  }
  return candidates[0] ?? null;
}
