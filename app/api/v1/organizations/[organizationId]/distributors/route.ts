import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { listAccessibleWorkspaces } from '@/modules/identity-access/application/accessible-workspaces';
import {
  AgencyFeaturePolicyInvariantError,
} from '@/modules/program-config';
import {
  createGovernedDistributor,
  OrganizationInvariantError,
  VerticalInvariantError,
} from '@/modules/organizations';

const createSchema = z.object({
  name: z.string().trim().min(1).max(200),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100).optional(),
  ownerEmail: z.email().max(320),
  verticalKey: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{1,63}$/),
  contactEmail: z.union([z.email().max(320), z.literal(''), z.null()]).optional(),
  contactPhone: z.string().trim().max(32).nullable().optional(),
  websiteUrl: z.union([z.url().max(2048), z.literal(''), z.null()]).optional(),
  brandColor: z.union([z.string().regex(/^#[0-9A-Fa-f]{6}$/), z.literal(''), z.null()]).optional(),
  timeZone: z.string().trim().min(1).max(64).default('UTC'),
  defaultCurrency: z.string().regex(/^[A-Z]{3}$/).default('USD'),
  allowedFeatureKeys: z
    .array(
      z.string().regex(/^(?:app|module)\.[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/)
    )
    .max(200)
    .optional(),
  initialAppComposition: z
    .object({
      modules: z
        .array(
          z.object({
            key: z.string().regex(/^app\.[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/),
            installState: z.enum(['available', 'preinstalled']),
            order: z.number().int().nonnegative(),
          }).strict()
        )
        .max(100),
    })
    .strict()
    .optional(),
  allowedAppFeatureKeys: z
    .array(
      z.string().regex(/^app\.[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/)
    )
    .max(100)
    .optional(),
  initialPreinstalledAppFeatureKeys: z
    .array(
      z.string().regex(/^app\.[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/)
    )
    .max(100)
    .optional(),
  operationalModuleKeys: z
    .array(
      z.string().regex(/^module\.[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/)
    )
    .max(100)
    .optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ organizationId: string }> }
) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { organizationId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(organizationId).success ||
    !z.uuid().safeParse(idempotencyKey).success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_request', issues: parsed.error.issues },
      { status: 400 }
    );
  }
  const partner = (await listAccessibleWorkspaces(db, session.user.id)).find(
    (workspace) =>
      workspace.organizationId === organizationId && workspace.type === 'partner'
  );
  if (!partner) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  try {
    const canonicalAllowed = parsed.data.allowedFeatureKeys;
    const initialModules = parsed.data.initialAppComposition?.modules;
    const {
      allowedFeatureKeys: _allowedFeatureKeys,
      initialAppComposition: _initialAppComposition,
      ...organizationInput
    } = parsed.data;
    void _allowedFeatureKeys;
    void _initialAppComposition;
    const result = await createGovernedDistributor(db, {
      userId: session.user.id,
      partnerOrganizationId: organizationId,
      ...organizationInput,
      allowedAppFeatureKeys: canonicalAllowed
        ? canonicalAllowed.filter((key) => key.startsWith('app.'))
        : parsed.data.allowedAppFeatureKeys ?? [],
      operationalModuleKeys: canonicalAllowed
        ? canonicalAllowed.filter((key) => key.startsWith('module.'))
        : parsed.data.operationalModuleKeys ?? [],
      initialPreinstalledAppFeatureKeys: initialModules
        ? initialModules
            .filter(({ installState }) => installState === 'preinstalled')
            .map(({ key }) => key)
        : parsed.data.initialPreinstalledAppFeatureKeys ?? [],
      initialAppCompositionModules: initialModules,
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const forbidden = error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof OrganizationInvariantError ||
      error instanceof VerticalInvariantError ||
      error instanceof AgencyFeaturePolicyInvariantError ||
      (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : conflict ? 'organization_conflict' : 'internal_error' },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
