import type { CompiledProgramPresentation } from '@/modules/sites/domain/compiler';
import type {
  SiteDocument,
  SiteType,
} from '@/modules/sites/domain/site-document';

export type SiteBuilderPreviewSnapshot = {
  document: SiteDocument;
  organizationId: string;
  programPresentation?: CompiledProgramPresentation;
  revision: number;
  selectedPageId: string;
  siteId: string;
  siteType: SiteType;
};

export type SiteBuilderPreviewMessage =
  | { type: 'ready' }
  | { type: 'snapshot'; snapshot: SiteBuilderPreviewSnapshot };

export function siteBuilderPreviewChannelName(previewId: string) {
  return `site-builder-preview:${previewId}`;
}
