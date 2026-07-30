import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import {
  parseSiteDocument,
  type SiteDocument,
} from './site-document';

const safePath = z
  .string()
  .min(1)
  .max(500)
  .regex(/^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)*$/)
  .refine(
    (path) =>
      !path
        .split('.')
        .some((segment) =>
          ['__proto__', 'prototype', 'constructor'].includes(segment)
        ),
    { message: 'Unsafe field path' }
  );

const selectorSchema = z.discriminatedUnion('scope', [
  z.object({ scope: z.literal('theme'), path: safePath }).strict(),
  z
    .object({
      scope: z.literal('page'),
      pageType: z.enum([
        'home',
        'card',
        'benefits',
        'about',
        'faq',
        'signup',
        'contact',
        'legal',
        'content',
      ]),
      path: safePath,
    })
    .strict(),
  z
    .object({
      scope: z.literal('section'),
      pageType: z.enum([
        'home',
        'card',
        'benefits',
        'about',
        'faq',
        'signup',
        'contact',
        'legal',
        'content',
      ]),
      sectionType: z.enum([
        'hero',
        'program_introduction',
        'card_showcase',
        'app_showcase',
        'benefits_grid',
        'how_it_works',
        'eligibility',
        'rewards_perks',
        'community_impact',
        'statistics_proof',
        'testimonials',
        'logo_strip',
        'faq',
        'signup_form',
        'lead_contact_form',
        'cta_banner',
        'rich_content',
        'media_text',
        'contact_information',
        'legal_disclosure',
      ]),
      occurrence: z.number().int().min(0).max(20).default(0),
      path: safePath,
    })
    .strict(),
]);

const jsonValueSchema: z.ZodType<unknown> = z.lazy(() =>
  z.union([
    z.string().max(20_000),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema).max(500),
    z.record(z.string().max(120), jsonValueSchema),
  ])
);

export const governedSitePackageDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    fields: z
      .array(
        z
          .object({
            key: z
              .string()
              .min(1)
              .max(120)
              .regex(/^[a-z][a-z0-9_]*$/),
            selector: selectorSchema,
            ownership: z.enum([
              'inherited',
              'overrideable',
              'locked',
            ]),
            value: jsonValueSchema,
          })
          .strict()
      )
      .min(1)
      .max(500)
      .superRefine((fields, context) => {
        const keys = new Set<string>();
        fields.forEach((field, index) => {
          if (keys.has(field.key)) {
            context.addIssue({
              code: 'custom',
              path: [index, 'key'],
              message: 'Governed field keys must be unique',
            });
          }
          keys.add(field.key);
        });
      }),
  })
  .strict();
export type GovernedSitePackageDocument = z.infer<
  typeof governedSitePackageDocumentSchema
>;

type FieldTarget = SiteDocument['fieldOwnership'][number]['target'];

function targetKey(target: FieldTarget) {
  return target.scope === 'theme'
    ? `theme:${target.path}`
    : target.scope === 'page'
      ? `page:${target.pageId}:${target.path}`
      : `section:${target.pageId}:${target.sectionId}:${target.path}`;
}

function setAtPath(
  root: Record<string, unknown>,
  path: string,
  value: unknown
) {
  const segments = path.split('.');
  let cursor = root;
  segments.slice(0, -1).forEach((segment) => {
    const nested = cursor[segment];
    if (
      typeof nested !== 'object' ||
      nested === null ||
      Array.isArray(nested)
    ) {
      throw new Error(`Governed path ${path} does not resolve to an object`);
    }
    cursor = nested as Record<string, unknown>;
  });
  const leaf = segments.at(-1)!;
  if (!(leaf in cursor)) {
    throw new Error(`Governed path ${path} does not exist`);
  }
  cursor[leaf] = structuredClone(value);
}

function valueAtTarget(document: SiteDocument, target: FieldTarget) {
  const root =
    target.scope === 'theme'
      ? document.theme
      : target.scope === 'page'
        ? document.pages.find(({ id }) => id === target.pageId)
        : document.pages
            .find(({ id }) => id === target.pageId)
            ?.sections.find(({ id }) => id === target.sectionId);
  if (!root) return undefined;
  return target.path
    .split('.')
    .reduce<unknown>(
      (value, segment) =>
        typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value)
          ? (value as Record<string, unknown>)[segment]
          : undefined,
      root
    );
}

export function assertGovernedFieldOwnershipTransition(
  current: SiteDocument,
  next: SiteDocument,
  options?: { adoptingPackageId?: string }
) {
  const nextByTarget = new Map(
    next.fieldOwnership.map((entry) => [
      targetKey(entry.target),
      entry,
    ])
  );
  for (const existing of current.fieldOwnership) {
    if (existing.ownership.mode === 'overridden') continue;
    const nextEntry = nextByTarget.get(targetKey(existing.target));
    const valueChanged = !isDeepStrictEqual(
      valueAtTarget(current, existing.target),
      valueAtTarget(next, existing.target)
    );
    const explicitAdoption =
      options?.adoptingPackageId !== undefined &&
      nextEntry?.ownership.mode !== 'overridden' &&
      nextEntry?.ownership.source.resourceId ===
        options.adoptingPackageId;
    if (existing.ownership.mode === 'locked') {
      if (explicitAdoption) continue;
      if (
        !nextEntry ||
        nextEntry.ownership.mode !== 'locked' ||
        !isDeepStrictEqual(
          nextEntry.ownership.source,
          existing.ownership.source
        ) ||
        valueChanged
      ) {
        throw new Error('Locked governed fields cannot be changed');
      }
      continue;
    }
    if (!existing.ownership.allowOverride) {
      if (explicitAdoption) continue;
      if (
        !nextEntry ||
        nextEntry.ownership.mode !== 'inherited' ||
        !isDeepStrictEqual(
          nextEntry.ownership.source,
          existing.ownership.source
        ) ||
        valueChanged
      ) {
        throw new Error('Inherited governed fields cannot be overridden');
      }
      continue;
    }
    if (
      nextEntry?.ownership.mode === 'inherited' &&
      (!isDeepStrictEqual(
        nextEntry.ownership.source,
        existing.ownership.source
      ) ||
        valueChanged)
    ) {
      throw new Error(
        'Overrideable governed fields require an explicit override state'
      );
    }
  }
}

export function overrideGovernedField(
  documentInput: SiteDocument,
  target: FieldTarget,
  value: unknown
) {
  const document = structuredClone(documentInput);
  const index = document.fieldOwnership.findIndex(
    (entry) => targetKey(entry.target) === targetKey(target)
  );
  const current = index >= 0 ? document.fieldOwnership[index] : undefined;
  if (
    !current ||
    current.ownership.mode !== 'inherited' ||
    !current.ownership.allowOverride
  ) {
    throw new Error('The governed field is not overrideable');
  }
  const root =
    target.scope === 'theme'
      ? document.theme
      : target.scope === 'page'
        ? document.pages.find(({ id }) => id === target.pageId)
        : document.pages
            .find(({ id }) => id === target.pageId)
            ?.sections.find(({ id }) => id === target.sectionId);
  if (!root) throw new Error('The governed field target is unavailable');
  setAtPath(
    root as unknown as Record<string, unknown>,
    target.path,
    value
  );
  document.fieldOwnership[index] = {
    target: structuredClone(target),
    ownership: { mode: 'overridden' },
  };
  return parseSiteDocument(document);
}

export function applyGovernedPackageDocument(
  input: {
    document: SiteDocument;
    packageId: string;
    packageVersionId: string;
    packageDocument: GovernedSitePackageDocument;
  }
) {
  const document = structuredClone(input.document);
  const ownershipByTarget = new Map(
    document.fieldOwnership.map((entry) => [
      targetKey(entry.target),
      entry,
    ])
  );
  for (const field of input.packageDocument.fields) {
    const selector = field.selector;
    let target: FieldTarget;
    let root: Record<string, unknown>;
    if (selector.scope === 'theme') {
      target = { scope: 'theme', path: selector.path };
      root = document.theme as unknown as Record<string, unknown>;
    } else {
      const page = document.pages.find(
        ({ pageType }) => pageType === selector.pageType
      );
      if (!page) {
        throw new Error(
          `Governed page ${selector.pageType} is unavailable`
        );
      }
      if (selector.scope === 'page') {
        target = {
          scope: 'page',
          pageId: page.id,
          path: selector.path,
        };
        root = page as unknown as Record<string, unknown>;
      } else {
        const section = page.sections.filter(
          ({ type }) => type === selector.sectionType
        )[selector.occurrence];
        if (!section) {
          throw new Error(
            `Governed section ${selector.sectionType} is unavailable`
          );
        }
        target = {
          scope: 'section',
          pageId: page.id,
          sectionId: section.id,
          path: selector.path,
        };
        root = section as unknown as Record<string, unknown>;
      }
    }
    setAtPath(root, selector.path, field.value);
    ownershipByTarget.set(targetKey(target), {
      target,
      ownership:
        field.ownership === 'locked'
          ? {
              mode: 'locked',
              source: {
                resourceType: 'governed_site_package',
                resourceId: input.packageId,
                versionId: input.packageVersionId,
                sourcePath: `fields.${field.key}.value`,
              },
            }
          : {
              mode: 'inherited',
              allowOverride: field.ownership === 'overrideable',
              source: {
                resourceType: 'governed_site_package',
                resourceId: input.packageId,
                versionId: input.packageVersionId,
                sourcePath: `fields.${field.key}.value`,
              },
            },
    });
  }
  document.fieldOwnership = [...ownershipByTarget.values()];
  return parseSiteDocument(document);
}
