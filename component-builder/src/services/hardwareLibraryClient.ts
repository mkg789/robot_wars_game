import {
  DEFAULT_HARDWARE_LIBRARY_URL,
  type CanonicalLibraryPayload,
  type HardwareCategory,
  type LibraryComponentDetail,
  type LibraryComponentsListResponse,
  type LibraryHealthResponse,
  type LibraryLifecycleStatus,
  type LibraryPublishedSnapshot,
  type LibraryStoredAssetDescriptor,
  type LibraryVersionsListResponse,
  type UpdateLibraryPayload,
} from "../contracts";

export interface LibraryErrorIssue {
  readonly path?: readonly (string | number)[];
  readonly message?: string;
}

interface RawServerErrorEnvelope {
  readonly error?: {
    readonly code?: string;
    readonly message?: string;
    readonly details?: unknown;
  };
}

export class HardwareLibraryApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: readonly string[];

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors: readonly string[] = []
  ) {
    super(message);
    this.name = "HardwareLibraryApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export interface ListComponentsParams {
  readonly page?: number;
  readonly limit?: number;
  readonly category?: HardwareCategory | "all";
  readonly subcategory?: string;
  readonly status?: LibraryLifecycleStatus | "all";
  readonly q?: string;
}

function formatServerDetails(details: unknown): string[] {
  if (!Array.isArray(details)) return [];
  const messages: string[] = [];
  for (const item of details) {
    if (typeof item === "object" && item !== null) {
      const issue = item as LibraryErrorIssue;
      const pathText =
        Array.isArray(issue.path) && issue.path.length > 0
          ? `${issue.path.join(".")}: `
          : "";
      if (issue.message) {
        messages.push(`${pathText}${issue.message}`);
      }
    }
  }
  return messages;
}

export function normalizeBaseUrl(rawUrl?: string): string {
  const candidate = rawUrl?.trim() || DEFAULT_HARDWARE_LIBRARY_URL;
  return candidate.replace(/\/+$/, "");
}

export class HardwareLibraryClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options?: {
    readonly baseUrl?: string;
    readonly fetchImpl?: typeof fetch;
  }) {
    this.baseUrl = normalizeBaseUrl(options?.baseUrl);
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  private async requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const url = `${this.baseUrl}/api/v1${path}`;
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...(init?.headers ?? {}),
        },
      });
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : "Network request failed.";
      throw new HardwareLibraryApiError(
        0,
        "NETWORK_UNREACHABLE",
        `Cannot connect to Hardware Library at ${this.baseUrl} (${reason}).`
      );
    }

    const text = await response.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text) as unknown;
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      const envelope = parsed as RawServerErrorEnvelope | null;
      const code = envelope?.error?.code ?? `HTTP_${response.status}`;
      const message =
        envelope?.error?.message ??
        `Hardware Library responded with HTTP ${response.status}.`;
      const fieldErrors = formatServerDetails(envelope?.error?.details);
      throw new HardwareLibraryApiError(
        response.status,
        code,
        message,
        fieldErrors
      );
    }

    return parsed as T;
  }

  checkHealth(): Promise<LibraryHealthResponse> {
    return this.requestJson<LibraryHealthResponse>("/health");
  }

  listComponents(
    params: ListComponentsParams = {}
  ): Promise<LibraryComponentsListResponse> {
    const search = new URLSearchParams();
    if (params.page !== undefined) search.set("page", String(params.page));
    if (params.limit !== undefined) search.set("limit", String(params.limit));
    if (params.category && params.category !== "all") {
      search.set("category", params.category);
    }
    if (params.subcategory?.trim()) {
      search.set("subcategory", params.subcategory.trim());
    }
    if (params.status && params.status !== "all") {
      search.set("status", params.status);
    }
    if (params.q?.trim()) {
      search.set("q", params.q.trim());
    }
    const qs = search.toString();
    return this.requestJson<LibraryComponentsListResponse>(
      `/components${qs ? `?${qs}` : ""}`
    );
  }

  getComponent(id: string, version?: string): Promise<LibraryComponentDetail> {
    const qs = version
      ? `?version=${encodeURIComponent(version)}`
      : "";
    return this.requestJson<LibraryComponentDetail>(
      `/components/${encodeURIComponent(id)}${qs}`
    );
  }

  createDraft(
    payload: CanonicalLibraryPayload
  ): Promise<LibraryComponentDetail> {
    return this.requestJson<LibraryComponentDetail>("/components", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  updateDraft(
    id: string,
    payload: UpdateLibraryPayload
  ): Promise<LibraryComponentDetail> {
    return this.requestJson<LibraryComponentDetail>(
      `/components/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      }
    );
  }

  publishComponent(
    id: string,
    options?: { readonly version?: string; readonly releaseNotes?: string }
  ): Promise<LibraryPublishedSnapshot> {
    return this.requestJson<LibraryPublishedSnapshot>(
      `/components/${encodeURIComponent(id)}/publish`,
      {
        method: "POST",
        body: JSON.stringify(options ?? {}),
      }
    );
  }

  listVersions(id: string): Promise<LibraryVersionsListResponse> {
    return this.requestJson<LibraryVersionsListResponse>(
      `/components/${encodeURIComponent(id)}/versions`
    );
  }

  getVersion(id: string, version: string): Promise<LibraryPublishedSnapshot> {
    return this.requestJson<LibraryPublishedSnapshot>(
      `/components/${encodeURIComponent(id)}/versions/${encodeURIComponent(version)}`
    );
  }

  async listAssets(id: string): Promise<readonly LibraryStoredAssetDescriptor[]> {
    const response = await this.requestJson<{
      readonly assets: readonly LibraryStoredAssetDescriptor[];
    }>(`/components/${encodeURIComponent(id)}/assets`);
    return response.assets;
  }
}

export function createHardwareLibraryClient(
  baseUrl?: string
): HardwareLibraryClient {
  const envUrl =
    typeof import.meta !== "undefined" &&
    import.meta.env &&
    typeof import.meta.env.VITE_HARDWARE_LIBRARY_URL === "string"
      ? import.meta.env.VITE_HARDWARE_LIBRARY_URL
      : undefined;
  return new HardwareLibraryClient({ baseUrl: baseUrl ?? envUrl });
}
