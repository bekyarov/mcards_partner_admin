const DISABLED_RESPONSE = {
  error: {
    code: 'NOT_FOUND',
    message: 'Resource not found',
  },
};

/**
 * Raw management proxies are disabled until organization membership,
 * permission, and local external-mapping enforcement exist in Phase 1.
 */
export function disabledMCardsProxy(): Response {
  return Response.json(DISABLED_RESPONSE, { status: 404 });
}
