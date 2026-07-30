import { describe, expect, it } from 'vitest';
import {
  applyGovernedPackageDocument,
  assertGovernedFieldOwnershipTransition,
  compileSiteBundle,
  distributorVerticalPresetKeys,
  extractSiteReferences,
  isNormaSitesPublicRuntimeEnabled,
  materializeSitePreset,
  normalizeCustomHostname,
  sectionRegistry,
  sectionTypeKeys,
  siteCapabilityProfiles,
  sitePresets,
  siteSitemapXml,
  validateSiteForPublication,
  validateSiteDocument,
} from '../../modules/sites';

function deterministicIds(start = 1) {
  let value = start;
  return () =>
    `00000000-0000-4000-8000-${String(value++).padStart(12, '0')}`;
}

describe('Norma Sites domain', () => {
  it('normalizes custom hostnames and rejects platform-owned hosts', () => {
    expect(normalizeCustomHostname('WWW.Example.Test.')).toBe(
      'www.example.test'
    );
    expect(() =>
      normalizeCustomHostname('sites.example.test', {
        NEXT_PUBLIC_APP_URL: 'https://sites.example.test',
      })
    ).toThrowError(
      expect.objectContaining({ code: 'site_domain_hostname_invalid' })
    );
    expect(() => normalizeCustomHostname('tenant.vercel.app')).toThrowError(
      expect.objectContaining({ code: 'site_domain_hostname_invalid' })
    );
  });

  it('fails the production public runtime closed and supports exact canary organizations', () => {
    const organizationId = 'a0000000-0000-4000-8000-000000000001';
    expect(
      isNormaSitesPublicRuntimeEnabled(organizationId, {
        NODE_ENV: 'production',
      })
    ).toBe(false);
    expect(
      isNormaSitesPublicRuntimeEnabled(organizationId, {
        NODE_ENV: 'production',
        NORMA_SITES_PUBLIC_ROLLOUT: 'organization_allowlist',
        NORMA_SITES_PUBLIC_ORGANIZATION_IDS: organizationId,
      })
    ).toBe(true);
    expect(
      isNormaSitesPublicRuntimeEnabled(organizationId, {
        NODE_ENV: 'production',
        NORMA_SITES_PUBLIC_ROLLOUT: 'organization_allowlist',
        NORMA_SITES_PUBLIC_ORGANIZATION_IDS:
          'b0000000-0000-4000-8000-000000000001',
      })
    ).toBe(false);
  });

  it('registers the complete immutable section catalog and distinct site profiles', () => {
    expect(sectionTypeKeys).toHaveLength(20);
    expect(Object.keys(sectionRegistry).sort()).toEqual(
      [...sectionTypeKeys].sort()
    );
    expect(
      sectionTypeKeys.every((type) => sectionRegistry[type].version === 1)
    ).toBe(true);
    expect(siteCapabilityProfiles.agency.allowedPageTypes).not.toContain('card');
    expect(siteCapabilityProfiles.distributor.allowedPageTypes).toContain(
      'card'
    );
    expect(siteCapabilityProfiles.agency.requiredPageTypes).toEqual([
      'home',
      'signup',
      'legal',
    ]);
  });

  it.each([
    ['agency', sitePresets.agency_acquisition, 6],
    ['distributor', sitePresets.distributor_general, 8],
  ] as const)(
    'materializes a complete valid %s preset with stable identities',
    (siteType, preset, pageCount) => {
      const document = materializeSitePreset(preset, {
        organizationName:
          siteType === 'agency' ? 'Future Agency' : 'Future Distributor',
        idFactory: deterministicIds(),
      });
      const validation = validateSiteDocument(siteType, document);
      expect(validation.issues.filter(({ severity }) => severity === 'error'))
        .toEqual([]);
      expect(document.pages).toHaveLength(pageCount);
      expect(
        document.pages.filter(({ pageType }) => pageType === 'home')
      ).toHaveLength(1);
      expect(
        new Set(
          document.pages.flatMap((page) =>
            page.sections.map(({ id }) => id)
          )
        ).size
      ).toBe(
        document.pages.reduce(
          (count, page) => count + page.sections.length,
          0
        )
      );
    }
  );

  it('materializes valid, distinct starter content for every Distributor vertical', () => {
    const headings = new Set<string>();
    for (const presetKey of Object.values(distributorVerticalPresetKeys)) {
      const preset = sitePresets[presetKey];
      const document = materializeSitePreset(preset, {
        organizationName: 'Community Organization',
        idFactory: deterministicIds(
          Object.values(distributorVerticalPresetKeys).indexOf(presetKey) *
            10_000 +
            1
        ),
      });
      expect(
        validateSiteDocument('distributor', document).issues.filter(
          ({ severity }) => severity === 'error'
        )
      ).toEqual([]);
      expect(validateSiteForPublication('distributor', document).issues).toEqual(
        []
      );
      const hero = document.pages[0]!.sections.find(
        ({ type }) => type === 'hero'
      )!;
      headings.add(String(hero.content.heading));
    }
    expect(headings.size).toBe(
      Object.keys(distributorVerticalPresetKeys).length
    );
  });

  it('adapts the Ministry church source into structured church starter content', () => {
    const document = materializeSitePreset(sitePresets.distributor_church, {
      organizationName: 'Hope Church',
      idFactory: deterministicIds(),
    });
    const home = document.pages.find(({ pageType }) => pageType === 'home')!;
    const hero = home.sections.find(({ type }) => type === 'hero')!;
    const howItWorks = home.sections.find(
      ({ type }) => type === 'how_it_works'
    )!;
    const card = home.sections.find(({ type }) => type === 'card_showcase')!;
    const benefits = document.pages.find(
      ({ pageType }) => pageType === 'benefits'
    )!;
    const impact = benefits.sections.find(
      ({ type }) => type === 'community_impact'
    )!;

    expect(hero.content).toMatchObject({
      heading: 'One card. One community. One mission.',
      supportingPoints: expect.arrayContaining([
        expect.objectContaining({ text: 'Keep your existing bank' }),
        expect.objectContaining({ text: 'Free for members' }),
      ]),
    });
    expect(card.content).toMatchObject({
      heading: 'The community rewards card that gives back',
    });
    expect(howItWorks.content).toMatchObject({
      heading: 'Simple. Powerful. Seamless.',
      steps: expect.arrayContaining([
        expect.objectContaining({ title: 'Link an existing bank' }),
        expect.objectContaining({
          title: 'Let every transaction give back',
        }),
      ]),
    });
    expect(impact.content).toMatchObject({
      heading: 'Every purchase can create community impact',
    });
  });

  it('rejects invalid page profiles, duplicate paths, and malformed typed content', () => {
    const document = materializeSitePreset(sitePresets.agency_acquisition, {
      organizationName: 'Future Agency',
      idFactory: deterministicIds(),
    });
    const distributor = materializeSitePreset(
      sitePresets.distributor_general,
      {
        organizationName: 'Future Distributor',
        idFactory: deterministicIds(10_000),
      }
    );
    document.pages.push(
      structuredClone(
        distributor.pages.find(({ pageType }) => pageType === 'card')!
      )
    );
    document.pages[1]!.path = '/';
    const hero = document.pages[0]!.sections.find(
      ({ type }) => type === 'hero'
    )!;
    hero.content = { heading: '' };

    const validation = validateSiteDocument('agency', document);
    expect(validation.issues.map(({ code }) => code)).toEqual(
      expect.arrayContaining([
        'site.section_content.invalid',
        'site.page_type.disallowed',
        'site.page_path.duplicate',
      ])
    );
  });

  it('requires pinned flow bindings only when an executable form is enabled', () => {
    const document = materializeSitePreset(
      sitePresets.distributor_general,
      {
        organizationName: 'Future Distributor',
        idFactory: deterministicIds(),
      }
    );
    const signup = document.pages.find(
      ({ pageType }) => pageType === 'signup'
    )!;
    signup.sections.push({
      id: deterministicIds(90_000)(),
      type: 'signup_form',
      definitionVersion: 1,
      variant: 'card',
      enabled: true,
      content: {
        heading: 'Sign up',
        submitLabel: 'Continue',
        successHeading: 'Thank you',
        successMessage: 'Your submission was received.',
      },
      appearance: {},
    });

    expect(
      validateSiteDocument('distributor', document).issues.map(
        ({ code }) => code
      )
    ).toContain('site.signup_form.binding_missing');

    signup.sections.at(-1)!.bindings = {
      primary: {
        type: 'signup_flow',
        signupFlowVersionId: 'f0000000-0000-4000-8000-000000000001',
        emptyState: 'show_message',
      },
    };
    expect(
      validateSiteDocument('distributor', document).issues.filter(
        ({ severity }) => severity === 'error'
      )
    ).toEqual([]);
  });

  it('compiles deterministic render content independently of publication metadata', async () => {
    const document = materializeSitePreset(
      sitePresets.distributor_general,
      {
        organizationName: 'Future Distributor',
        idFactory: deterministicIds(),
      }
    );
    const shared = {
      siteId: 'a0000000-0000-4000-8000-000000000001',
      ownerOrganizationId: 'd0000000-0000-4000-8000-000000000001',
      siteType: 'distributor' as const,
      document,
      preset: { key: 'distributor_general', version: 1 },
      sourceDraftId: 'b0000000-0000-4000-8000-000000000001',
      sourceDraftRevision: 1,
    };
    const first = await compileSiteBundle({
      ...shared,
      versionId: 'c0000000-0000-4000-8000-000000000001',
      versionNumber: 1,
      compiledAt: '2026-07-29T00:00:00.000Z',
    });
    const republished = await compileSiteBundle({
      ...shared,
      versionId: 'c0000000-0000-4000-8000-000000000002',
      versionNumber: 2,
      compiledAt: '2026-07-30T00:00:00.000Z',
    });

    expect(first.contentHash).toBe(republished.contentHash);
    expect(first.pagesByPath['/']?.pageType).toBe('home');
    expect(first.metadataManifest.sitemapPaths).toContain('/sign-up');
    expect(first.rendererManifest.length).toBeGreaterThan(10);
    expect(first.provenance.sourceDraftRevision).toBe(1);
  });

  it('extracts asset, library, governed-package, and binding references', () => {
    const document = materializeSitePreset(sitePresets.agency_acquisition, {
      organizationName: 'Future Agency',
      idFactory: deterministicIds(),
    });
    document.seo.defaultSocialImage = {
      assetId: 'a0000000-0000-4000-8000-000000000001',
      alt: 'Future Agency',
    };
    document.footer.supportContentEntry = {
      entryId: 'b0000000-0000-4000-8000-000000000001',
      entryVersionId: 'b0000000-0000-4000-8000-000000000002',
    };
    document.fieldOwnership.push({
      target: { scope: 'theme', path: '/colors/primary' },
      ownership: {
        mode: 'locked',
        source: {
          resourceType: 'governed_site_package',
          resourceId: 'c0000000-0000-4000-8000-000000000001',
          versionId: 'c0000000-0000-4000-8000-000000000002',
          sourcePath: '/theme/colors/primary',
        },
      },
    });
    const eligibility = document.pages
      .flatMap(({ sections }) => sections)
      .find(({ type }) => type === 'eligibility')!;
    eligibility.bindings = {
      eligibility: {
        type: 'eligibility_summary',
        signupFlowVersionId: 'd0000000-0000-4000-8000-000000000001',
        emptyState: 'show_message',
      },
    };

    const references = extractSiteReferences(document);
    expect(references.map(({ referenceType }) => referenceType)).toEqual(
      expect.arrayContaining([
        'asset',
        'content_entry',
        'governed_package',
        'binding',
      ])
    );
  });

  it.each([
    ['agency', sitePresets.agency_acquisition, 'Future Agency'],
    [
      'distributor',
      sitePresets.distributor_general,
      'Future Distributor',
    ],
  ] as const)(
    'materializes publication-ready %s starter content',
    (siteType, preset, organizationName) => {
      const document = materializeSitePreset(preset, {
        organizationName,
        idFactory: deterministicIds(),
      });
      expect(validateSiteForPublication(siteType, document).issues).toEqual(
        []
      );
      const signupPage = document.pages.find(
        ({ pageType }) => pageType === 'signup'
      )!;
      const signupHero = signupPage.sections.find(
        ({ type }) => type === 'hero'
      )!;
      expect(signupHero.content).toEqual(
        expect.objectContaining({
          primaryCta: expect.objectContaining({
            destination: {
              type: 'external',
              url: 'https://www.mcards.com/getstarted',
            },
          }),
        })
      );
    }
  );

  it('materializes inherited, overrideable, and locked governed fields without mutating the source', () => {
    const document = materializeSitePreset(
      sitePresets.distributor_general,
      {
        organizationName: 'Governed Distributor',
        idFactory: deterministicIds(),
      }
    );
    const adopted = applyGovernedPackageDocument({
      document,
      packageId: 'c0000000-0000-4000-8000-000000000010',
      packageVersionId: 'c0000000-0000-4000-8000-000000000011',
      packageDocument: {
        schemaVersion: 1,
        fields: [
          {
            key: 'primary',
            selector: { scope: 'theme', path: 'colors.primary' },
            ownership: 'overrideable',
            value: '#111827',
          },
          {
            key: 'attribution_color',
            selector: { scope: 'theme', path: 'colors.secondary' },
            ownership: 'locked',
            value: '#1f2937',
          },
        ],
      },
    });
    expect(adopted.theme.colors.primary).toBe('#111827');
    expect(document.theme.colors.primary).not.toBe('#111827');
    expect(adopted.fieldOwnership).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          ownership: expect.objectContaining({
            mode: 'inherited',
            allowOverride: true,
          }),
        }),
        expect.objectContaining({
          ownership: expect.objectContaining({ mode: 'locked' }),
        }),
      ])
    );
    const illegal = structuredClone(adopted);
    illegal.theme.colors.secondary = '#000000';
    expect(() =>
      assertGovernedFieldOwnershipTransition(adopted, illegal)
    ).toThrow('Locked governed fields');
  });

  it('generates escaped sitemap output from the compiled manifest', async () => {
    const document = materializeSitePreset(
      sitePresets.agency_acquisition,
      {
        organizationName: 'Agency & Partners',
        idFactory: deterministicIds(),
      }
    );
    const bundle = await compileSiteBundle({
      siteId: 'a0000000-0000-4000-8000-000000000020',
      ownerOrganizationId: 'a0000000-0000-4000-8000-000000000021',
      siteType: 'agency',
      versionId: 'a0000000-0000-4000-8000-000000000022',
      versionNumber: 1,
      compiledAt: '2026-07-29T00:00:00.000Z',
      document,
      sourceDraftId: 'a0000000-0000-4000-8000-000000000023',
      sourceDraftRevision: 1,
    });
    const sitemap = siteSitemapXml(
      bundle,
      'https://agency.example',
      '/networks/agency'
    );
    expect(sitemap).toContain(
      '<loc>https://agency.example/networks/agency</loc>'
    );
    expect(sitemap).toContain(
      '<loc>https://agency.example/networks/agency/legal</loc>'
    );
  });
});
