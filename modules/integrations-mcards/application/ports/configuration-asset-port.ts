export interface ConfigurationAssetStoragePort {
  putPrivate(input: {
    objectKey: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<void>;
  getPrivate(objectKey: string): Promise<Uint8Array>;
  removePrivate(objectKey: string): Promise<void>;
}

export interface ConfigurationAssetScannerPort {
  scan(input: {
    bytes: Uint8Array;
    contentType: string;
    fileName: string;
    contentHash: string;
  }): Promise<{
    clean: boolean;
    evidenceReference: string;
  }>;
}
