export function sitePreviewPageCookieNames(grantId: string) {
  const suffix = grantId.replaceAll('-', '');
  return {
    token: `site_preview_page_token_${suffix}`,
    organizationId: `site_preview_page_organization_${suffix}`,
    siteType: `site_preview_page_type_${suffix}`,
  } as const;
}

export function sitePreviewBasePath(siteId: string, grantId: string) {
  return `/sites/preview/${siteId}/${grantId}`;
}

export function sitePreviewDocumentPath(sitePath?: string[]) {
  return sitePath?.length ? `/${sitePath.join('/')}` : '/';
}
