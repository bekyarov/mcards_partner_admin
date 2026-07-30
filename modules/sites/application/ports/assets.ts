export type SiteAssetUploadGrant = {
  objectKey: string;
  token: string;
  signedUrl: string;
  expiresInSeconds: number;
};

export type SiteAssetStorage = {
  bucket: string;
  createUploadGrant(objectKey: string): Promise<SiteAssetUploadGrant>;
  putPrivate(input: {
    objectKey: string;
    bytes: Uint8Array;
    contentType: string;
    cacheControl?: string;
  }): Promise<void>;
  getPrivate(objectKey: string): Promise<Uint8Array>;
  removePrivate(objectKeys: readonly string[]): Promise<void>;
  createReadUrl(
    objectKey: string,
    expiresInSeconds: number
  ): Promise<string>;
};

export type SiteAssetScanner = {
  scan(input: {
    bytes: Uint8Array;
    contentType: string;
    fileName: string;
    checksum: string;
  }): Promise<{ clean: boolean; evidenceReference: string }>;
};
