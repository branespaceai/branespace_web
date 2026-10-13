export type D1Value = string | number | null | ArrayBuffer;

export interface D1Result<T> {
  results: T[];
  success: boolean;
  meta?: Record<string, unknown>;
}

export interface D1PreparedStatementLike {
  bind(...values: D1Value[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(columnName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result<Record<string, unknown>>>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

export interface R2ObjectBodyLike {
  body: ReadableStream<Uint8Array> | null;
  size: number;
  httpEtag: string;
  httpMetadata?: {
    contentType?: string;
    contentDisposition?: string;
    cacheControl?: string;
  };
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectBodyLike | null>;
}

export interface FetcherLike {
  fetch(request: Request): Promise<Response>;
}

export interface RegistryEnv {
  REGISTRY_DB?: D1DatabaseLike;
  PLUGIN_PACKAGES?: R2BucketLike;
  ASSETS: FetcherLike;
  REGISTRY_ID?: string;
  REGISTRY_NAME?: string;
  REGISTRY_ORIGIN?: string;
  DEFAULT_LOCAL_BRANESPACE_URL?: string;
  REGISTRY_DATA_SOURCE?: 'd1' | 'static';
  REGISTRY_ID_ISSUER?: string;
  REGISTRY_ID_CLIENT_ID?: string;
  /** Worker secret binding; never an ordinary Wrangler variable. */
  REGISTRY_ID_CLIENT_SECRET?: string;
}

export interface WorkerExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException?(): void;
}
