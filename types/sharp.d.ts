declare module 'sharp' {
  export type Metadata = {
    format?: string;
    width?: number;
    height?: number;
    pages?: number;
  };

  export type SharpOptions = {
    failOn?: 'none' | 'truncated' | 'error' | 'warning';
    limitInputPixels?: number | boolean;
    sequentialRead?: boolean;
  };

  export type ResizeOptions = {
    width?: number;
    height?: number;
    fit?: 'cover' | 'contain' | 'fill' | 'inside' | 'outside';
    withoutEnlargement?: boolean;
  };

  export type Sharp = {
    metadata(): Promise<Metadata>;
    rotate(angle?: number): Sharp;
    clone(): Sharp;
    resize(options: ResizeOptions): Sharp;
    webp(options?: { quality?: number; effort?: number }): Sharp;
    toBuffer(): Promise<Buffer>;
  };

  export default function sharp(
    input: Uint8Array,
    options?: SharpOptions
  ): Sharp;
}
