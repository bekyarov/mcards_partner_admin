import type {
  DataBinding,
  SiteDocument,
} from '../domain/site-document';

export type ExtractedSiteReference =
  | {
      referenceType: 'asset';
      assetId: string;
      pageId?: string;
      sectionId?: string;
      fieldPath: string;
    }
  | {
      referenceType: 'content_entry';
      contentEntryVersionId: string;
      pageId?: string;
      sectionId?: string;
      fieldPath: string;
    }
  | {
      referenceType: 'governed_package';
      governedPackageVersionId: string;
      pageId?: string;
      sectionId?: string;
      fieldPath: string;
    }
  | {
      referenceType: 'binding';
      bindingType: DataBinding['type'];
      bindingReferenceId: string;
      behavior: 'snapshot' | 'dynamic';
      pageId: string;
      sectionId: string;
      fieldPath: string;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function walkDocumentReferences(
  value: unknown,
  path: string,
  location: { pageId?: string; sectionId?: string },
  references: ExtractedSiteReference[]
) {
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      walkDocumentReferences(item, `${path}.${index}`, location, references)
    );
    return;
  }
  if (!isRecord(value)) return;

  if (
    typeof value.assetId === 'string' &&
    Object.keys(value).some((key) =>
      ['assetId', 'alt', 'decorative', 'crop', 'focalPoint'].includes(key)
    )
  ) {
    references.push({
      referenceType: 'asset',
      assetId: value.assetId,
      ...location,
      fieldPath: path,
    });
  }
  if (
    typeof value.entryId === 'string' &&
    typeof value.entryVersionId === 'string'
  ) {
    references.push({
      referenceType: 'content_entry',
      contentEntryVersionId: value.entryVersionId,
      ...location,
      fieldPath: path,
    });
  }
  if (
    value.resourceType === 'governed_site_package' &&
    typeof value.versionId === 'string'
  ) {
    references.push({
      referenceType: 'governed_package',
      governedPackageVersionId: value.versionId,
      ...location,
      fieldPath: path,
    });
  }

  for (const [key, nested] of Object.entries(value)) {
    walkDocumentReferences(
      nested,
      path ? `${path}.${key}` : key,
      location,
      references
    );
  }
}

function bindingReferenceIds(binding: DataBinding): string[] {
  switch (binding.type) {
    case 'card_product':
      return [binding.configurationVersionId];
    case 'published_benefits':
      return [binding.programConfigurationVersionId];
    case 'published_offers':
      return binding.offerVersionIds;
    case 'published_campaigns':
      return binding.campaignVersionIds;
    case 'wallet_availability':
      return [binding.appConfigurationVersionId];
    case 'eligibility_summary':
    case 'signup_flow':
      return [binding.signupFlowVersionId];
    case 'public_impact_metrics':
      return [binding.organizationId];
    case 'contact_flow':
      return [binding.contactFlowVersionId];
  }
}

export function extractSiteReferences(
  document: SiteDocument
): ExtractedSiteReference[] {
  const references: ExtractedSiteReference[] = [];
  walkDocumentReferences(document.theme, 'theme', {}, references);
  walkDocumentReferences(document.seo, 'seo', {}, references);
  walkDocumentReferences(document.footer, 'footer', {}, references);
  walkDocumentReferences(
    document.fieldOwnership,
    'fieldOwnership',
    {},
    references
  );

  for (const page of document.pages) {
    walkDocumentReferences(
      page.seo,
      'seo',
      { pageId: page.id },
      references
    );
    for (const section of page.sections) {
      const location = { pageId: page.id, sectionId: section.id };
      walkDocumentReferences(section.content, 'content', location, references);
      walkDocumentReferences(
        section.appearance,
        'appearance',
        location,
        references
      );
      for (const [bindingKey, binding] of Object.entries(
        section.bindings ?? {}
      )) {
        for (const referenceId of bindingReferenceIds(binding)) {
          references.push({
            referenceType: 'binding',
            bindingType: binding.type,
            bindingReferenceId: referenceId,
            behavior: 'snapshot',
            pageId: page.id,
            sectionId: section.id,
            fieldPath: `bindings.${bindingKey}`,
          });
        }
      }
    }
  }

  const unique = new Map<string, ExtractedSiteReference>();
  for (const reference of references) {
    const target =
      reference.referenceType === 'asset'
        ? reference.assetId
        : reference.referenceType === 'content_entry'
          ? reference.contentEntryVersionId
          : reference.referenceType === 'governed_package'
            ? reference.governedPackageVersionId
            : `${reference.bindingType}:${reference.bindingReferenceId}`;
    unique.set(
      [
        reference.referenceType,
        target,
        reference.pageId ?? '',
        reference.sectionId ?? '',
        reference.fieldPath,
      ].join(':'),
      reference
    );
  }
  return [...unique.values()];
}
