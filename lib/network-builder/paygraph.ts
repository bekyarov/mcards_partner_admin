import type { Cardholder } from "./types";

export type PaygraphParticipant = {
  id: string;
  distributorId: string;
  alias: string;
  status: Cardholder["status"];
};

/**
 * Paygraph deliberately receives a reduced participant record. Names, email
 * addresses, phone numbers, and card issue dates never cross the server/client
 * boundary for this visualization.
 */
export function anonymizePaygraphParticipants(
  cardholders: Cardholder[],
): PaygraphParticipant[] {
  return cardholders.map((cardholder) => ({
    id: cardholder.id,
    distributorId: cardholder.distributorId,
    alias: `User ${stableReference(cardholder.id)}`,
    status: cardholder.status,
  }));
}

function stableReference(value: string) {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return (hash >>> 0).toString(36).toUpperCase().padStart(6, "0").slice(0, 6);
}
