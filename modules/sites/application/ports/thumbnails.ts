export type CapturedSiteThumbnail = {
  bytes: Uint8Array;
  contentType: 'image/webp';
  width: number;
  height: number;
};

export type SiteThumbnailCapture = {
  capture(input: {
    url: string;
    versionId: string;
    width: number;
    height: number;
  }): Promise<CapturedSiteThumbnail>;
};

export type SiteThumbnailStorage = {
  bucket: string;
  put(input: {
    objectKey: string;
    bytes: Uint8Array;
    contentType: string;
    cacheControl?: string;
  }): Promise<void>;
  createReadUrl(
    objectKey: string,
    expiresInSeconds: number
  ): Promise<string>;
};
