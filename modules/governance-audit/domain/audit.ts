export const auditActorTypes = ['user', 'system', 'worker', 'support'] as const;
export type AuditActorType = (typeof auditActorTypes)[number];

export const auditAccessPaths = [
  'direct',
  'inherited',
  'platform',
  'system',
] as const;
export type AuditAccessPath = (typeof auditAccessPaths)[number];

export type AuditMetadata = Record<string, unknown>;
