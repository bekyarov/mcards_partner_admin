import { z } from 'zod';
import {
  assetReferenceSchema,
  linkDestinationSchema,
  richTextDocumentSchema,
} from './site-document';

export const siteContentEntryTypes = [
  'contact_profile',
  'social_links',
  'benefit',
  'testimonial',
  'faq',
  'media',
  'legal_document',
  'cta_destination',
  'distributor_profile',
] as const;
export type SiteContentEntryType =
  (typeof siteContentEntryTypes)[number];

const requiredText = (maximum: number) =>
  z.string().trim().min(1).max(maximum);
const optionalText = (maximum: number) =>
  z.string().trim().max(maximum).optional();
const safeHttpsUrl = z
  .url()
  .max(2_048)
  .refine((value) => new URL(value).protocol === 'https:', {
    message: 'Only HTTPS URLs are allowed',
  });

const socialLinkSchema = z
  .object({
    id: z.uuid(),
    label: requiredText(80),
    url: safeHttpsUrl,
  })
  .strict();

const benefitSchema = z
  .object({
    id: z.uuid(),
    title: requiredText(160),
    description: optionalText(2_000),
    icon: assetReferenceSchema.optional(),
    image: assetReferenceSchema.optional(),
    destination: linkDestinationSchema.optional(),
  })
  .strict();

export const siteContentValueSchemas = {
  contact_profile: z
    .object({
      email: z.email().max(320).optional(),
      phone: z.string().trim().min(3).max(32).optional(),
      address: optionalText(1_000),
      hours: optionalText(1_000),
      socialLinks: z.array(socialLinkSchema).max(20).optional(),
    })
    .strict(),
  social_links: z.array(socialLinkSchema).max(20),
  benefit: z.array(benefitSchema).min(1).max(24),
  testimonial: z
    .array(
      z
        .object({
          id: z.uuid(),
          quote: requiredText(2_000),
          author: requiredText(160),
          role: optionalText(160),
          organization: optionalText(160),
          image: assetReferenceSchema.optional(),
          consentReference: requiredText(240),
        })
        .strict()
    )
    .min(1)
    .max(20),
  faq: z
    .array(
      z
        .object({
          id: z.uuid(),
          question: requiredText(500),
          answer: richTextDocumentSchema,
        })
        .strict()
    )
    .min(1)
    .max(100),
  media: z
    .object({
      asset: assetReferenceSchema,
      caption: optionalText(500),
    })
    .strict(),
  legal_document: z
    .object({
      title: requiredText(200),
      body: richTextDocumentSchema,
      documentVersion: requiredText(80),
      effectiveDate: z.iso.date(),
    })
    .strict(),
  cta_destination: linkDestinationSchema,
  distributor_profile: z
    .object({
      displayName: requiredText(160),
      summary: optionalText(2_000),
      websiteUrl: safeHttpsUrl.optional(),
      contactEmail: z.email().max(320).optional(),
      contactPhone: z.string().trim().min(3).max(32).optional(),
      logo: assetReferenceSchema.optional(),
    })
    .strict(),
} as const satisfies Record<SiteContentEntryType, z.ZodType>;

export function requireValidSiteContentValue(
  entryType: SiteContentEntryType,
  value: unknown
) {
  return siteContentValueSchemas[entryType].parse(value);
}
