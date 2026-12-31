export declare const EDGE_API_BASE: string;
export declare const EXPECTED_PRODUCT_ID: string;
export declare const ALLOWED_MV3_PERMISSIONS: string[];
export declare const REQUIRED_SECRETS: string[];

export interface EdgeManifest {
  manifest_version: number;
  name: string;
  version: string;
  permissions?: readonly string[];
  host_permissions?: readonly string[];
  optional_host_permissions?: readonly string[];
  optional_permissions?: readonly string[];
  content_scripts?: readonly unknown[];
  web_accessible_resources?: readonly unknown[];
}

export interface EdgeMockResponse {
  status: number;
  ok: boolean;
  headers: Headers;
  json(): Promise<Record<string, unknown>>;
}

export type EdgeFetch = (
  url: string | URL,
  init: { method: string; headers: Record<string, string>; body?: BodyInit }
) => Promise<EdgeMockResponse>;

export interface EdgeWorkflowOptions {
  mode: 'verify' | 'dry-run' | 'publish';
  zipPath: string;
  manifest: EdgeManifest;
  version: string;
  lastPublished?: string;
  productId?: string;
  env?: Record<string, string | undefined>;
  commitSubmission?: boolean;
  notes?: string;
  fetchImpl?: EdgeFetch;
  sleepImpl?: (ms: number) => Promise<void>;
  pollIntervalMs?: number;
}

export interface EdgeWorkflowResult {
  mode: 'verify' | 'dry-run' | 'publish';
  status: string;
  artifact: {
    file: string;
    bytes: number;
    sha256: string;
    manifest: { name: string; version: string; permissions: string[] };
  };
  productId?: string;
  wouldCommit?: boolean;
  requests?: string[];
}

export declare function parseSemver(version: string): [number, number, number];
export declare function validateReleaseTag(
  tagName: string,
  packageVersion: string,
  lastPublished: string
): string;
export declare function assertNewerVersion(candidate: string, lastPublished: string): void;
export declare function validateManifest(
  manifest: EdgeManifest,
  expectedVersion: string
): { name: string; version: string; permissions: string[] };
export declare function sha256Buffer(buf: Buffer): string;
export declare function authHeaders(
  env: Record<string, string | undefined>,
  extra?: Record<string, string>
): Record<string, string>;
export declare function runEdgeWorkflow(options: EdgeWorkflowOptions): Promise<EdgeWorkflowResult>;
