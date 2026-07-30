import type { CSSProperties, ReactNode } from 'react';
import { MarketplacePhonePreview } from '@/components/distributor/features-editor';
import { CardPreview } from '@/components/shared/card-preview';
import type {
  AppConfig,
  CardProduct,
  Distributor,
} from '@/lib/network-builder/types';
import type {
  CompiledBindingReference,
  CompiledPage,
  PublishedSiteBundle,
} from '@/modules/sites';

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : {};
}

function items(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function string(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function contentValue(value: unknown) {
  const container = record(value);
  return container.mode === 'local' ? container.value : undefined;
}

function richText(value: unknown): ReactNode {
  const blocks = items(record(value).blocks);
  return blocks.map((candidate, blockIndex) => {
    const block = record(candidate);
    const inline = (values: unknown) =>
      items(values).map((entry, inlineIndex) => {
        const node = record(entry);
        if (node.type === 'line_break') return <br key={inlineIndex} />;
        const copy = string(node.text);
        const marked = items(node.marks).reduce<ReactNode>(
          (child, mark) =>
            mark === 'strong' ? (
              <strong>{child}</strong>
            ) : mark === 'emphasis' ? (
              <em>{child}</em>
            ) : mark === 'code' ? (
              <code>{child}</code>
            ) : (
              child
            ),
          copy
        );
        return node.type === 'link' && typeof node.href === 'string' ? (
          <a key={inlineIndex} href={node.href} rel="noreferrer">
            {marked}
          </a>
        ) : (
          <span key={inlineIndex}>{marked}</span>
        );
      });
    if (block.type === 'heading') {
      return (
        <h3 key={blockIndex} className="text-2xl font-semibold">
          {inline(block.children)}
        </h3>
      );
    }
    if (block.type === 'bullet_list' || block.type === 'ordered_list') {
      const List = block.type === 'ordered_list' ? 'ol' : 'ul';
      return (
        <List key={blockIndex} className="ml-5 list-disc space-y-2">
          {items(block.items).map((entry, index) => (
            <li key={index}>{inline(entry)}</li>
          ))}
        </List>
      );
    }
    if (block.type === 'blockquote') {
      return (
        <blockquote
          key={blockIndex}
          className="border-l-4 border-[var(--site-primary)] pl-5 text-xl"
        >
          {inline(block.children)}
        </blockquote>
      );
    }
    return (
      <p key={blockIndex} className="leading-7">
        {inline(block.children)}
      </p>
    );
  });
}

function richTextPlain(value: unknown) {
  return items(record(value).blocks)
    .flatMap((block) => {
      const candidate = record(block);
      const groups =
        candidate.type === 'bullet_list' ||
        candidate.type === 'ordered_list'
          ? items(candidate.items)
          : [candidate.children];
      return groups.map((group) =>
        items(group)
          .map((inline) => string(record(inline).text))
          .join('')
      );
    })
    .filter(Boolean)
    .join(' ');
}

function faqStructuredData(page: CompiledPage) {
  const entries = page.sections
    .filter(({ enabled, type }) => enabled && type === 'faq')
    .flatMap((section) => {
      const content = record(section.content);
      return items(contentValue(content.items)).flatMap((item) => {
        const faq = record(item);
        const question = string(faq.question);
        const answer = richTextPlain(faq.answer);
        return question && answer
          ? [
              {
                '@type': 'Question',
                name: question,
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: answer,
                },
              },
            ]
          : [];
      });
    });
  return entries.length
    ? JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: entries,
      }).replaceAll('<', '\\u003c')
    : null;
}

function asset(
  value: unknown,
  assetBasePath: string,
  assetUrlSuffix: string
) {
  const assetId = string(record(value).assetId);
  return assetId
    ? `${assetBasePath}/${assetId}${assetUrlSuffix}`
    : null;
}

function SiteImage({
  reference,
  className,
  assetBasePath,
  assetUrlSuffix,
}: {
  reference: unknown;
  className?: string;
  assetBasePath: string;
  assetUrlSuffix: string;
}) {
  const source = asset(reference, assetBasePath, assetUrlSuffix);
  if (!source) return null;
  const image = record(reference);
  return (
    // The asset endpoint owns dimensions, immutable caching, and content type.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={source}
      alt={image.decorative ? '' : string(image.alt)}
      className={className}
    />
  );
}

function destinationHref(
  destination: unknown,
  bundle: PublishedSiteBundle,
  basePath: string
) {
  const target = record(destination);
  if (target.type === 'external') return string(target.url, '#');
  if (target.type === 'page') {
    const page = Object.values(bundle.pagesByPath).find(
      ({ id }) => id === target.pageId
    );
    return page
      ? `${basePath}${page.canonicalPath === '/' ? '' : page.canonicalPath}`
      : '#';
  }
  if (target.type === 'action') {
    const pageType =
      target.action === 'signup'
        ? 'signup'
        : target.action === 'contact'
          ? 'contact'
          : null;
    const page = pageType
      ? Object.values(bundle.pagesByPath).find(
          (candidate) => candidate.pageType === pageType
        )
      : null;
    return page
      ? `${basePath}${page.canonicalPath === '/' ? '' : page.canonicalPath}`
      : target.action === 'login'
        ? '/'
        : '#';
  }
  return '#';
}

function Cta({
  value,
  bundle,
  basePath,
}: {
  value: unknown;
  bundle: PublishedSiteBundle;
  basePath: string;
}) {
  const cta = record(value);
  if (!string(cta.label)) return null;
  return (
    <a
      href={destinationHref(cta.destination, bundle, basePath)}
      className={
        cta.style === 'secondary'
          ? 'inline-flex min-h-11 items-center rounded-[var(--site-button-radius)] border border-current px-6 py-3 font-semibold'
          : 'inline-flex min-h-11 items-center rounded-[var(--site-button-radius)] bg-[var(--site-primary)] px-6 py-3 font-semibold text-white shadow-sm'
      }
    >
      {string(cta.label)}
    </a>
  );
}

function Cards({
  values,
  render,
}: {
  values: unknown;
  render: (item: JsonRecord, index: number) => ReactNode;
}) {
  return (
    <div className="grid gap-5 @3xl:grid-cols-2 @5xl:grid-cols-3">
      {items(values).map((item, index) => (
        <article
          key={string(record(item).id, String(index))}
          className="rounded-[var(--site-radius)] border-[length:var(--site-card-border-width)] border-[var(--site-border)] bg-[var(--site-surface)] p-6 shadow-[var(--site-card-shadow)]"
        >
          {render(record(item), index)}
        </article>
      ))}
    </div>
  );
}

type ProgramPreview = {
  distributor: Distributor;
  card: CardProduct;
  appConfig: AppConfig;
};

function programPreview(bundle: PublishedSiteBundle): ProgramPreview {
  const home = Object.values(bundle.pagesByPath).find(
    ({ pageType }) => pageType === 'home'
  );
  const brandDocument = record(
    bundle.programPresentation?.brand?.document
  );
  const brandColors = record(brandDocument.colors);
  const boundCard = bundle.bindingManifest.find(
    ({ binding, snapshotValue }) =>
      binding.type === 'card_product' && snapshotValue !== undefined
  )?.snapshotValue;
  const cardDocument = Object.keys(
    record(bundle.programPresentation?.cardProduct?.document)
  ).length
    ? record(bundle.programPresentation?.cardProduct?.document)
    : record(boundCard);
  const appDocument = record(
    bundle.programPresentation?.appComposition?.document
  );
  const providerStyling = record(cardDocument.providerStyling);
  const presentation = record(cardDocument.presentation);
  const organizationName =
    string(brandDocument.displayName) ||
    string(home?.metadata.title) ||
    'Your Community';
  const primary = string(
    brandColors.primary,
    bundle.theme.colors.primary
  );
  const secondary = string(
    providerStyling.gradientEnd,
    bundle.theme.colors.secondary
  );
  const accent = string(
    brandColors.accent,
    bundle.theme.colors.accent
  );
  const card: CardProduct = {
    id: `${bundle.ownerOrganizationId}-public-card`,
    distributorId: bundle.ownerOrganizationId,
    name: string(cardDocument.name, `${organizationName} Card`),
    design: {
      label: string(
        cardDocument.networkLabel,
        `${organizationName} Rewards`
      ),
      numberPreview: `4821  7710  ${string(
        presentation.lastFour,
        '9024'
      )}`,
      gradientFrom: string(
        providerStyling.gradientStart ?? presentation.cardBase,
        primary
      ),
      gradientTo: string(
        providerStyling.gradientEnd ?? presentation.cardGlow,
        secondary
      ),
      textColor: '#FFFFFF',
    },
    terms: {
      expiry: 'Program terms apply.',
      redemption: string(
        cardDocument.description,
        'Earn and redeem card benefits.'
      ),
      notes: 'Published configuration controls the live card experience.',
    },
  };
  const distributor: Distributor = {
    id: bundle.ownerOrganizationId,
    networkId: 'mcards-partner-network',
    name: organizationName,
    slug: bundle.ownerOrganizationId,
    status: 'active',
    type: 'membership',
    ownerEmail: '',
    brand: {
      primary,
      secondary,
      accent,
      ink: bundle.theme.colors.text,
      surface: string(
        brandColors.background,
        bundle.theme.colors.surface
      ),
    },
    createdAt: bundle.compiledAt.slice(0, 10),
  };
  return {
    distributor,
    card,
    appConfig: {
      distributorId: bundle.ownerOrganizationId,
      theme: distributor.brand,
      landing: {
        siteType: 'distributor',
        audience: 'Cardholders and supporters',
        goal: 'Launch the branded card program',
        eyebrow: `${organizationName} card program`,
        title: string(appDocument.homeTitle, `Join ${organizationName}`),
        description:
          bundle.metadataManifest.defaultDescription ?? '',
        ctaLabel: 'Sign up',
        heroImage: '',
        sections: [],
      },
      signupFields: ['name', 'email'],
      walletAssets: { appleWallet: true, googleWallet: true },
    },
  };
}

function PhoneVisual({
  preview,
  size = 'hero',
}: {
  preview: ProgramPreview;
  size?: 'hero' | 'section';
}) {
  return (
    <div
      className={
        size === 'section'
          ? 'h-[520px] w-[252px] overflow-hidden'
          : 'h-[455px] w-[220px] overflow-hidden sm:h-[545px] sm:w-[260px]'
      }
      // This is a product preview, not a second interactive application.
      inert
    >
      <div
        className={
          size === 'section'
            ? 'w-[370px] origin-top-left scale-[.68]'
            : 'w-[370px] origin-top-left scale-[.59] sm:scale-[.7]'
        }
      >
        <MarketplacePhonePreview
          distributor={preview.distributor}
          appConfig={preview.appConfig}
          card={preview.card}
        />
      </div>
    </div>
  );
}

function HeroProgramVisual({ preview }: { preview: ProgramPreview }) {
  return (
    <div
      aria-label={`${preview.distributor.name} card and member app preview`}
      className="relative mx-auto min-h-[485px] w-full max-w-[600px] sm:min-h-[575px]"
    >
      <div className="absolute right-0 top-0 z-20 sm:right-[8%]">
        <PhoneVisual preview={preview} />
      </div>
      <div className="absolute bottom-10 left-0 z-10 w-[min(78%,400px)] drop-shadow-[0_24px_30px_rgb(0_0_0_/_24%)] sm:left-[2%] sm:bottom-12">
        <CardPreview card={preview.card} />
      </div>
      <div className="absolute bottom-5 left-[5%] z-0 h-8 w-[72%] rounded-full bg-black/15 blur-2xl sm:bottom-7" />
    </div>
  );
}

function formHandoff(
  binding: CompiledBindingReference | undefined
) {
  const snapshot = record(binding?.snapshotValue);
  const handoffUrl = string(snapshot.handoffUrl);
  return /^https:\/\//.test(handoffUrl) ? handoffUrl : null;
}

function Section({
  section,
  bundle,
  basePath,
  assetBasePath,
  assetUrlSuffix,
  preview,
}: {
  section: CompiledPage['sections'][number];
  bundle: PublishedSiteBundle;
  basePath: string;
  assetBasePath: string;
  assetUrlSuffix: string;
  preview: ProgramPreview;
}) {
  if (!section.enabled) return null;
  const content = record(section.content);
  const sectionBindings = bundle.bindingManifest.filter(
    (binding) => binding.sectionId === section.id
  );
  const bindingFor = (type: string) =>
    sectionBindings.find(({ binding }) => binding.type === type);
  const snapshotFor = (type: string) =>
    record(bindingFor(type)?.snapshotValue);
  const boundItemsFor = (type: string) =>
    items(snapshotFor(type).items);
  const heading = string(content.heading);
  const description = string(content.description);
  const standardHeading = heading ? (
    <div className="mb-8 max-w-3xl">
      <h2 className="text-3xl font-bold tracking-tight @3xl:text-4xl">
        {heading}
      </h2>
      {description ? (
        <p className="mt-4 text-lg text-[var(--site-muted)]">
          {description}
        </p>
      ) : null}
    </div>
  ) : null;
  let body: ReactNode;

  switch (section.type) {
    case 'hero': {
      const media = record(content.media);
      const hasMedia = Boolean(string(record(media.asset).assetId));
      body = (
        <div
          className={[
            'grid items-center gap-10',
            hasMedia || bundle.siteType === 'distributor'
              ? '@5xl:grid-cols-2'
              : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <div>
            {string(content.eyebrow) ? (
              <p className="mb-4 font-semibold uppercase tracking-widest text-[var(--site-primary)]">
                {string(content.eyebrow)}
              </p>
            ) : null}
            <h1 className="text-4xl font-bold tracking-tight @3xl:text-6xl">
              {heading}
            </h1>
            <p className="mt-6 max-w-2xl text-xl leading-8 text-[var(--site-muted)]">
              {description}
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Cta value={content.primaryCta} bundle={bundle} basePath={basePath} />
              <Cta value={content.secondaryCta} bundle={bundle} basePath={basePath} />
            </div>
          </div>
          {hasMedia ? (
            <SiteImage
              reference={record(media.asset)}
              className="aspect-[4/3] w-full rounded-[var(--site-radius)] object-cover"
              assetBasePath={assetBasePath}
              assetUrlSuffix={assetUrlSuffix}
            />
          ) : bundle.siteType === 'distributor' ? (
            <HeroProgramVisual preview={preview} />
          ) : null}
        </div>
      );
      break;
    }
    case 'program_introduction':
      body = (
        <>
          {standardHeading}
          <div className="max-w-3xl space-y-5 text-lg">
            {richText(contentValue(content.body))}
          </div>
        </>
      );
      break;
    case 'card_showcase': {
      const card = snapshotFor('card_product');
      body = (
        <>
          {standardHeading}
          {string(card.name) ? (
            <div className="mb-6 rounded-[var(--site-radius)] bg-[var(--site-surface)] p-6">
              <h3 className="text-2xl font-semibold">{string(card.name)}</h3>
              <p className="mt-2 text-[var(--site-muted)]">
                {string(card.description)}
              </p>
            </div>
          ) : null}
          <div className="grid items-center gap-10 @5xl:grid-cols-[minmax(280px,420px)_minmax(0,1fr)]">
            <div className="mx-auto w-full max-w-[420px] drop-shadow-[0_24px_34px_rgb(0_0_0_/_20%)]">
              <CardPreview card={preview.card} />
            </div>
            <Cards
              values={content.featureLabels}
              render={(item) => (
                <>
                  <h3 className="font-semibold">
                    {string(item.label)}
                  </h3>
                  <p className="mt-2 text-[var(--site-muted)]">
                    {string(item.description)}
                  </p>
                </>
              )}
            />
          </div>
        </>
      );
      break;
    }
    case 'app_showcase': {
      body = (
        <>
          {standardHeading}
          <div className="grid items-center gap-10 @5xl:grid-cols-[minmax(0,1fr)_300px]">
            <Cards
              values={content.features}
              render={(item) => (
                <>
                  <h3 className="font-semibold">
                    {string(item.title)}
                  </h3>
                  <p className="mt-2 text-[var(--site-muted)]">
                    {string(item.description)}
                  </p>
                </>
              )}
            />
            <div className="mx-auto drop-shadow-[0_24px_34px_rgb(0_0_0_/_18%)]">
              <PhoneVisual preview={preview} size="section" />
            </div>
          </div>
        </>
      );
      break;
    }
    case 'benefits_grid': {
      const boundItems = boundItemsFor('published_benefits');
      body = (
        <>
          {standardHeading}
          <Cards
            values={
              boundItems.length
                ? boundItems
                : contentValue(content.items)
            }
            render={(item) => (
              <>
                <SiteImage
                  reference={item.image ?? item.icon}
                  className="mb-4 h-14 w-14 rounded-xl object-cover"
                  assetBasePath={assetBasePath}
                  assetUrlSuffix={assetUrlSuffix}
                />
                <h3 className="text-xl font-semibold">{string(item.title)}</h3>
                <p className="mt-2 text-[var(--site-muted)]">
                  {string(item.description)}
                </p>
              </>
            )}
          />
        </>
      );
      break;
    }
    case 'how_it_works':
      body = (
        <>
          {standardHeading}
          <Cards
            values={content.steps}
            render={(item, index) => (
              <>
                <span className="text-sm font-bold text-[var(--site-primary)]">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-3 text-xl font-semibold">{string(item.title)}</h3>
                <p className="mt-2 text-[var(--site-muted)]">
                  {string(item.description)}
                </p>
              </>
            )}
          />
        </>
      );
      break;
    case 'eligibility':
      body = (
        <>
          {standardHeading}
          <div className="grid gap-8 @3xl:grid-cols-2">
            {[
              ['Requirements', content.requirements],
              ['Important exceptions', content.exclusions],
            ].map(([label, values]) => (
              <div key={String(label)} className="rounded-[var(--site-radius)] bg-[var(--site-surface)] p-6">
                <h3 className="font-semibold">{String(label)}</h3>
                <ul className="mt-4 space-y-3">
                  {items(values).map((item, index) => (
                    <li key={index}>✓ {string(record(item).text)}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </>
      );
      break;
    case 'rewards_perks': {
      const boundItems = boundItemsFor('published_benefits');
      const values = boundItems.length
        ? boundItems
        : items(content.manualFallback);
      const binding = bindingFor('published_benefits');
      if (
        binding &&
        values.length === 0 &&
        binding.degradedBehavior === 'hide_section'
      ) {
        return null;
      }
      body = (
        <>
          {standardHeading}
          <Cards
            values={values}
            render={(item) => (
              <>
                <h3 className="text-xl font-semibold">{string(item.title)}</h3>
                <p className="mt-2 text-[var(--site-muted)]">{string(item.description)}</p>
              </>
            )}
          />
          {!values.length && string(content.unavailableMessage) ? (
            <p>{string(content.unavailableMessage)}</p>
          ) : null}
        </>
      );
      break;
    }
    case 'community_impact':
      body = (
        <>
          {standardHeading}
          <div className="max-w-3xl space-y-5">{richText(content.narrative)}</div>
        </>
      );
      break;
    case 'statistics_proof':
      body = (
        <>
          {standardHeading}
          <div className="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-4">
            {items(content.items).map((value, index) => {
              const item = record(value);
              return (
                <div key={index} className="rounded-[var(--site-radius)] bg-[var(--site-surface)] p-6">
                  <p className="text-4xl font-bold text-[var(--site-primary)]">{string(item.value)}</p>
                  <p className="mt-2">{string(item.label)}</p>
                </div>
              );
            })}
          </div>
        </>
      );
      break;
    case 'testimonials':
      body = (
        <>
          {standardHeading}
          <Cards
            values={contentValue(content.items)}
            render={(item) => (
              <>
                <blockquote className="text-lg">“{string(item.quote)}”</blockquote>
                <p className="mt-5 font-semibold">{string(item.author)}</p>
                <p className="text-sm text-[var(--site-muted)]">
                  {[string(item.role), string(item.organization)]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </>
            )}
          />
        </>
      );
      break;
    case 'logo_strip':
      body = (
        <>
          {standardHeading}
          <div className="flex flex-wrap items-center gap-8">
            {items(content.logos).map((value, index) => {
              const logo = record(value);
              return (
                <SiteImage
                  key={index}
                  reference={logo.asset}
                  className="h-12 w-auto object-contain"
                  assetBasePath={assetBasePath}
                  assetUrlSuffix={assetUrlSuffix}
                />
              );
            })}
          </div>
        </>
      );
      break;
    case 'faq':
      body = (
        <>
          {standardHeading}
          <div className="mx-auto max-w-3xl divide-y divide-[var(--site-border)]">
            {items(contentValue(content.items)).map((value, index) => {
              const item = record(value);
              return (
                <details key={index} className="py-5">
                  <summary className="cursor-pointer text-lg font-semibold">
                    {string(item.question)}
                  </summary>
                  <div className="mt-4 space-y-4 text-[var(--site-muted)]">
                    {richText(item.answer)}
                  </div>
                </details>
              );
            })}
          </div>
        </>
      );
      break;
    case 'signup_form':
    case 'lead_contact_form': {
      const handoff = formHandoff(
        sectionBindings.find(({ binding }) =>
          section.type === 'signup_form'
            ? binding.type === 'signup_flow'
            : binding.type === 'contact_flow'
        )
      );
      body = (
        <div className="mx-auto max-w-2xl rounded-[var(--site-radius)] border border-[var(--site-border)] bg-[var(--site-surface)] p-8">
          {standardHeading}
          {handoff ? (
            <a
              className="inline-flex min-h-11 items-center rounded-[var(--site-button-radius)] bg-[var(--site-primary)] px-6 py-3 font-semibold text-white"
              href={handoff}
            >
              {string(content.submitLabel, 'Continue securely')}
            </a>
          ) : (
            <p role="status">This secure flow is temporarily unavailable.</p>
          )}
        </div>
      );
      break;
    }
    case 'cta_banner':
      body = (
        <div className="rounded-[var(--site-radius)] bg-[var(--site-secondary)] p-8 text-white @3xl:p-12">
          <h2 className="text-3xl font-bold">{heading}</h2>
          {string(content.body) ? <p className="mt-4 text-lg">{string(content.body)}</p> : null}
          <div className="mt-7 flex flex-wrap gap-4">
            <Cta value={content.primaryCta} bundle={bundle} basePath={basePath} />
            <Cta value={content.secondaryCta} bundle={bundle} basePath={basePath} />
          </div>
        </div>
      );
      break;
    case 'rich_content':
      body = (
        <article className="mx-auto max-w-3xl space-y-5 text-lg">
          {richText(contentValue(content.content))}
        </article>
      );
      break;
    case 'media_text': {
      const media = record(content.media);
      body = (
        <div className="grid items-center gap-10 @5xl:grid-cols-2">
          <SiteImage
            reference={media.asset}
            className="aspect-[4/3] w-full rounded-[var(--site-radius)] object-cover"
            assetBasePath={assetBasePath}
            assetUrlSuffix={assetUrlSuffix}
          />
          <div>
            {standardHeading}
            <div className="space-y-5">{richText(content.body)}</div>
          </div>
        </div>
      );
      break;
    }
    case 'contact_information': {
      const profile = record(contentValue(content.profile));
      body = (
        <>
          {standardHeading}
          <address className="not-italic">
            {string(profile.email) ? <p><a href={`mailto:${string(profile.email)}`}>{string(profile.email)}</a></p> : null}
            {string(profile.phone) ? <p><a href={`tel:${string(profile.phone)}`}>{string(profile.phone)}</a></p> : null}
            {string(profile.address) ? <p>{string(profile.address)}</p> : null}
            {string(profile.hours) ? <p>{string(profile.hours)}</p> : null}
          </address>
        </>
      );
      break;
    }
    case 'legal_disclosure': {
      const legal = record(contentValue(content.document));
      body = (
        <article className="mx-auto max-w-3xl">
          <h2 className="text-3xl font-bold">{string(legal.title)}</h2>
          <p className="mt-2 text-sm text-[var(--site-muted)]">
            Effective {string(legal.effectiveDate)} · Version {string(legal.documentVersion)}
          </p>
          <div className="mt-7 space-y-5">{richText(legal.body)}</div>
        </article>
      );
      break;
    }
  }

  const spacingClass =
    section.appearance.spacing === 'none'
      ? 'py-0'
      : section.appearance.spacing === 'compact'
        ? 'py-8'
        : section.appearance.spacing === 'spacious'
          ? 'py-20 @3xl:py-28'
          : bundle.theme.spacing.density === 'compact'
            ? 'py-8 @3xl:py-12'
            : bundle.theme.spacing.density === 'spacious'
              ? 'py-16 @3xl:py-24'
              : section.type === 'hero'
                ? 'py-16 @3xl:py-24'
                : 'py-12 @3xl:py-20';
  const widthClass =
    section.appearance.width === 'full'
      ? 'max-w-none'
      : section.appearance.width === 'wide'
        ? 'max-w-[90rem]'
        : 'max-w-7xl';
  const toneClass =
    section.appearance.tone === 'subtle'
      ? 'bg-[var(--site-surface)]'
      : section.appearance.tone === 'brand'
        ? 'bg-[var(--site-primary)] text-white'
        : section.appearance.tone === 'contrast'
          ? 'bg-[var(--site-text)] text-[var(--site-background)]'
          : '';
  const backgroundSource = asset(
    section.appearance.backgroundAsset,
    assetBasePath,
    assetUrlSuffix
  );
  return (
    <section
      id={section.appearance.anchorId}
      data-section-type={section.type}
      data-section-variant={section.variant}
      data-site-section-id={section.id}
      style={
        backgroundSource
          ? {
              backgroundImage: `linear-gradient(rgb(0 0 0 / 45%), rgb(0 0 0 / 45%)), url("${backgroundSource}")`,
              backgroundPosition: 'center',
              backgroundSize: 'cover',
            }
          : undefined
      }
      className={[
        'mx-auto px-5 @3xl:px-8',
        spacingClass,
        widthClass,
        toneClass,
        section.appearance.alignment === 'center' ? 'text-center' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {body}
    </section>
  );
}

export function PublicSite({
  bundle,
  page,
  basePath,
  assetBasePath = '/api/v1/public/site-assets',
  assetUrlSuffix = '',
}: {
  bundle: PublishedSiteBundle;
  page: CompiledPage;
  basePath: string;
  assetBasePath?: string;
  assetUrlSuffix?: string;
}) {
  const colors = bundle.theme.colors;
  const fontFamily = (font: string) =>
    font === 'merriweather'
      ? 'Merriweather, Georgia, serif'
      : font === 'source_sans_3'
        ? '"Source Sans 3", Arial, sans-serif'
        : font === 'geist'
          ? 'Geist, Arial, sans-serif'
          : 'Inter, Arial, sans-serif';
  const style = {
    '--site-primary': colors.primary,
    '--site-secondary': colors.secondary,
    '--site-accent': colors.accent,
    '--site-background': colors.background,
    '--site-surface': colors.surface,
    '--site-text': colors.text,
    '--site-muted': colors.mutedText,
    '--site-border': colors.border,
    '--site-radius':
      bundle.theme.shape.radius === 'large'
        ? '1.5rem'
        : bundle.theme.shape.radius === 'medium'
          ? '1rem'
          : bundle.theme.shape.radius === 'small'
            ? '0.5rem'
            : '0',
    '--site-button-radius':
      bundle.theme.shape.buttonStyle === 'pill'
        ? '999px'
        : bundle.theme.shape.buttonStyle === 'rounded'
          ? '0.75rem'
          : '0',
    '--site-card-border-width':
      bundle.theme.shape.cardStyle === 'flat' ? '0px' : '1px',
    '--site-card-shadow':
      bundle.theme.shape.cardStyle === 'elevated'
        ? '0 12px 30px rgb(0 0 0 / 12%)'
        : '0 0 #0000',
    '--site-heading-font': fontFamily(
      bundle.theme.typography.headingFont
    ),
    '--site-body-font': fontFamily(
      bundle.theme.typography.bodyFont
    ),
    fontFamily: 'var(--site-body-font)',
    fontSize:
      bundle.theme.typography.scale === 'compact'
        ? '15px'
        : bundle.theme.typography.scale === 'expressive'
          ? '17px'
          : '16px',
  } as CSSProperties;
  const pagesById = new Map(
    Object.values(bundle.pagesByPath).map((candidate) => [
      candidate.id,
      candidate,
    ])
  );
  const faqJson = faqStructuredData(page);
  const preview = programPreview(bundle);
  return (
    <div
      style={style}
      className="@container compiled-site min-h-screen bg-[var(--site-background)] text-[var(--site-text)]"
    >
      <style>{`.compiled-site h1,.compiled-site h2,.compiled-site h3,.compiled-site h4{font-family:var(--site-heading-font)}`}</style>
      <header className="sticky top-0 z-40 border-b border-[var(--site-border)] bg-[color:var(--site-background)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col items-start gap-5 px-5 py-4 @3xl:min-h-16 @3xl:flex-row @3xl:items-center @3xl:justify-between @3xl:px-8 @3xl:py-0">
          <a href={basePath} className="font-bold tracking-tight">
            {bundle.theme.logos.primary ? (
              <SiteImage
                reference={bundle.theme.logos.primary}
                className="max-h-10 w-auto object-contain"
                assetBasePath={assetBasePath}
                assetUrlSuffix={assetUrlSuffix}
              />
            ) : (
              bundle.metadataManifest.titleTemplate?.replace('%s', '') ||
              'mCards'
            )}
          </a>
          <nav
            aria-label="Primary navigation"
            className="grid w-full grid-cols-2 gap-x-4 gap-y-3 text-sm font-medium @2xl:grid-cols-3 @3xl:flex @3xl:w-auto @3xl:flex-wrap @3xl:items-center @3xl:justify-end @3xl:gap-5"
          >
            {bundle.navigation.map((item) => {
              const target =
                item.destination.type === 'page'
                  ? pagesById.get(item.destination.pageId)
                  : null;
              if (item.destination.type === 'page' && !target) return null;
              return (
                <a
                  key={item.id}
                  href={destinationHref(item.destination, bundle, basePath)}
                  aria-current={target?.id === page.id ? 'page' : undefined}
                  data-site-page-id={target?.id}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
        </div>
      </header>
      <main>
        {faqJson ? (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: faqJson }}
          />
        ) : null}
        {!page.sections.some(
          ({ enabled, type }) => enabled && type === 'hero'
        ) ? (
          <h1 className="sr-only">{page.name}</h1>
        ) : null}
        {page.sections.map((section) => (
          <Section
            key={section.id}
            section={section}
            bundle={bundle}
            basePath={basePath}
            assetBasePath={assetBasePath}
            assetUrlSuffix={assetUrlSuffix}
            preview={preview}
          />
        ))}
      </main>
      <footer className="border-t border-[var(--site-border)]">
        <div className="mx-auto grid max-w-7xl gap-6 px-5 py-10 text-sm @3xl:grid-cols-2 @3xl:px-8">
          <div>
            <p>{bundle.footer.copyrightText}</p>
            <p className="mt-2 text-[var(--site-muted)]">
              {bundle.footer.attribution}
            </p>
          </div>
          <nav aria-label="Legal navigation" className="flex flex-wrap gap-5 @3xl:justify-end">
            {bundle.footer.legalPageIds.map((pageId) => {
              const legalPage = pagesById.get(pageId);
              return legalPage ? (
                <a key={pageId} href={`${basePath}${legalPage.canonicalPath}`}>
                  {legalPage.name}
                </a>
              ) : null;
            })}
          </nav>
        </div>
      </footer>
    </div>
  );
}

export function PublicSiteNotFound({
  basePath,
}: {
  basePath: string;
}) {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-50 px-6 text-center text-slate-950">
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-slate-500">404</p>
        <h1 className="mt-3 text-4xl font-bold">Page not found</h1>
        <p className="mt-4 text-slate-600">The page may have moved or is no longer available.</p>
        <a className="mt-7 inline-flex rounded-full bg-slate-950 px-6 py-3 font-semibold text-white" href={basePath}>
          Return home
        </a>
      </div>
    </div>
  );
}
