import { describe, expect, it } from 'vitest';
import {
  sitePreviewBasePath,
  sitePreviewDocumentPath,
  sitePreviewPageCookieNames,
} from '../../modules/sites/application/preview-cookie';
import { siteBuilderPreviewChannelName } from '../../components/sites/site-builder-preview-channel';

describe('site preview routing', () => {
  it('scopes preview cookies to a single immutable grant', () => {
    const first = sitePreviewPageCookieNames(
      '11111111-1111-4111-8111-111111111111'
    );
    const second = sitePreviewPageCookieNames(
      '22222222-2222-4222-8222-222222222222'
    );

    expect(first).not.toEqual(second);
    expect(first.token).toBe(
      'site_preview_page_token_11111111111141118111111111111111'
    );
  });

  it('builds a stable route root for links inside the preview', () => {
    expect(
      sitePreviewBasePath(
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
      )
    ).toBe(
      '/sites/preview/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    );
  });

  it('maps the optional catch-all route to compiled canonical paths', () => {
    expect(sitePreviewDocumentPath()).toBe('/');
    expect(sitePreviewDocumentPath([])).toBe('/');
    expect(sitePreviewDocumentPath(['benefits'])).toBe('/benefits');
    expect(sitePreviewDocumentPath(['legal', 'privacy'])).toBe(
      '/legal/privacy'
    );
  });

  it('isolates each live builder preview on its own browser channel', () => {
    expect(
      siteBuilderPreviewChannelName(
        '11111111-1111-4111-8111-111111111111'
      )
    ).toBe(
      'site-builder-preview:11111111-1111-4111-8111-111111111111'
    );
  });
});
