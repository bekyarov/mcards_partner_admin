import type { Permission, Role } from "./types";

const permissionsByRole: Record<Role, Permission[]> = {
  group_admin: [
    "analytics:read",
    "distributor:read",
    "distributor:create",
    "distributor:update",
    "feature:update",
    "network:update",
    "moderation:moderate",
    "transaction:read",
    "transaction:export",
    "signup:manage",
    "card:update",
    "app_config:update",
    "cardholder:read",
    "cardholder:create",
    "cardholder:update",
    "history:read",
  ],
  network_staff: [
    "analytics:read",
    "distributor:read",
    "moderation:moderate",
    "transaction:read",
    "history:read",
  ],
  distributor_admin: [
    "analytics:read",
    "transaction:read",
    "transaction:export",
    "card:update",
    "feature:update",
    "app_config:update",
    "cardholder:read",
    "cardholder:create",
    "cardholder:update",
    "history:read",
  ],
  distributor_staff: [
    "analytics:read",
    "transaction:read",
    "cardholder:read",
    "cardholder:create",
    "cardholder:update",
    "history:read",
  ],
  cardholder: [],
  prospect: [],
};

export function can(role: Role, permission: Permission) {
  return permissionsByRole[role].includes(permission);
}

export function roleLabel(role: Role) {
  return role
    .split("_")
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}
