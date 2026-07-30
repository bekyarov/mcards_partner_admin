export const siteThumbnailStatuses = [
  'pending',
  'ready',
  'failed',
] as const;

export type SiteThumbnailStatus = (typeof siteThumbnailStatuses)[number];
