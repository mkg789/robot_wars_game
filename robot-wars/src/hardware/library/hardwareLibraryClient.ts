import type { HardwareCategory } from "../contracts";
import {
  DEFAULT_HARDWARE_LIBRARY_BASE_URL,
  HARDWARE_LIBRARY_API_PREFIX,
  validateComponentDetail,
  validateComponentsListResponse,
  validateLifecycleEvent,
  validatePublishedSnapshot,
  validateVersionsListResponse,
  type RemoteComponentDetail,
  type RemoteComponentEventType,
  type RemoteComponentLifecycleEvent,
  type RemoteComponentsListResponse,
  type RemoteHealthResponse,
  type RemotePublishedComponentSnapshot,
  type RemoteStoredAssetDescriptor,
  type RemoteVersionsListResponse,
  type ValidationResult,
} from "./contracts";

export type HardwareLibraryClientErrorCode =
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "HTTP_ERROR"
  | "VALIDATION_ERROR"
  | "INVALID_URL";

export class HardwareLibraryClientError extends Error {
  readonly code: HardwareLibraryClientErrorCode;
  readonly status?: number;
  readonly details?: readonly string[];

  constructor(
    code: HardwareLibraryClientErrorCode,
    message: string,
    options?: {
      readonly status?: number;
      readonly details?: readonly string[];
      readonly cause?: unknown;
    }
  ) {
    super(message, options?.cause ? { cause: options.cause } : undefined);
    this.name = "HardwareLibraryClientError";
    this.code = code;
    this.status = options?.status;
    this.details = options?.details;
  }
}

export type SseConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "error"
  | "closed";

export interface EventSourceLike {
  readonly readyState: number;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  addEventListener(type: string, listener: (event: MessageEvent) => void): void;
  close(): void;
}

export type EventSourceFactory = (url: string) => EventSourceLike;

export interface HardwareLibraryClientOptions {
  readonly baseUrl?: string;
  readonly requestTimeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
  readonly eventSourceFactory?: EventSourceFactory;
  readonly reconnectBaseDelayMs?: number;
  readonly reconnectMaxDelayMs?: number;
}

export interface ListPublishedComponentsOptions {
  readonly page?: number;
  readonly limit?: number;
  readonly category?: HardwareCategory;
  readonly subcategory?: string;
  readonly q?: string;
}

export interface HardwareLibraryEventHandlers {
  readonly onEvent: (event: RemoteComponentLifecycleEvent) => void;
  readonly onConnectionStateChange?: (
    state: SseConnectionState,
    reason?: string
  ) => void;
  readonly onValidationError?: (errors: readonly string[], rawData: string) => void;
}

const LIFECYCLE_EVENT_TYPES: readonly RemoteComponentEventType[] = [
  "component.created",
  "component.updated",
  "component.published",
  "component.archived",
  "component.asset_uploaded",
];

function readConfiguredBaseUrlFromEnv(): string | undefined {
  const metaEnv = (
    import.meta as unknown as { env?: Record<string, string | undefined> }
  ).env;
  const fromVite = metaEnv?.VITE_HARDWARE_LIBRARY_URL;
  if (typeof fromVite === "string" && fromVite.trim().length > 0) {
    return fromVite.trim();
  }
  return undefined;
}

export function normalizeHardwareLibraryBaseUrl(rawUrl?: string): string {
  const candidate = (
    rawUrl?.trim() ||
    readConfiguredBaseUrlFromEnv() ||
    DEFAULT_HARDWARE_LIBRARY_BASE_URL
  ).replace(/\/+$/, "");

  const strippedPrefix = candidate.endsWith(HARDWARE_LIBRARY_API_PREFIX)
    ? candidate.slice(0, -HARDWARE_LIBRARY_API_PREFIX.length)
    : candidate;

  let parsed: URL;
  try {
    parsed = new URL(strippedPrefix);
  } catch (error) {
    throw new HardwareLibraryClientError(
      "INVALID_URL",
      `Invalid Hardware Library base URL "${candidate}".`,
      { cause: error }
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new HardwareLibraryClientError(
      "INVALID_URL",
      `Hardware Library base URL must use http: or https: (received "${parsed.protocol}").`
    );
  }

  return parsed.origin + parsed.pathname.replace(/\/+$/, "");
}

export class HardwareLibraryClient {
  readonly baseUrl: string;
  private readonly requestTimeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly eventSourceFactory?: EventSourceFactory;
  private readonly reconnectBaseDelayMs: number;
  private readonly reconnectMaxDelayMs: number;

  constructor(options?: HardwareLibraryClientOptions) {
    this.baseUrl = normalizeHardwareLibraryBaseUrl(options?.baseUrl);
    this.requestTimeoutMs = options?.requestTimeoutMs ?? 5000;
    this.fetchImpl =
      options?.fetchImpl ??
      ((input, init) => globalThis.fetch(input, init));
    this.eventSourceFactory = options?.eventSourceFactory;
    this.reconnectBaseDelayMs = options?.reconnectBaseDelayMs ?? 1500;
    this.reconnectMaxDelayMs = options?.reconnectMaxDelayMs ?? 30000;
  }

  apiUrl(path: string): string {
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    return `${this.baseUrl}${HARDWARE_LIBRARY_API_PREFIX}${cleanPath}`;
  }

  resolveAssetUrl(downloadUrlOrPath: string): string {
    let resolved: URL;
    try {
      resolved = new URL(downloadUrlOrPath, `${this.baseUrl}/`);
    } catch (error) {
      throw new HardwareLibraryClientError(
        "INVALID_URL",
        `Invalid asset URL "${downloadUrlOrPath}".`,
        { cause: error }
      );
    }

    const baseOrigin = new URL(this.baseUrl).origin;
    if (resolved.origin !== baseOrigin) {
      throw new HardwareLibraryClientError(
        "INVALID_URL",
        `Refusing cross-origin asset download "${resolved.toString()}" (expected origin "${baseOrigin}").`
      );
    }
    return resolved.toString();
  }

  async checkHealth(): Promise<RemoteHealthResponse> {
    const json = await this.fetchJson(this.apiUrl("/health"));
    if (
      typeof json !== "object" ||
      json === null ||
      (json as Record<string, unknown>).status !== "ok"
    ) {
      throw new HardwareLibraryClientError(
        "VALIDATION_ERROR",
        "Hardware Library health response is invalid."
      );
    }
    return json as RemoteHealthResponse;
  }

  async listPublishedComponents(
    options?: ListPublishedComponentsOptions
  ): Promise<RemoteComponentsListResponse> {
    const query = new URLSearchParams();
    query.set("status", "published");
    query.set("page", String(options?.page ?? 1));
    query.set("limit", String(options?.limit ?? 50));
    if (options?.category) query.set("category", options.category);
    if (options?.subcategory) query.set("subcategory", options.subcategory);
    if (options?.q) query.set("q", options.q);

    const payload = await this.fetchJson(
      `${this.apiUrl("/components")}?${query.toString()}`
    );
    return this.unwrapValidation(
      validateComponentsListResponse(payload),
      "components list"
    );
  }

  async listAllPublishedComponents(
    options?: Omit<ListPublishedComponentsOptions, "page">
  ): Promise<readonly RemoteComponentsListResponse["items"][number][]> {
    const items: RemoteComponentsListResponse["items"][number][] = [];
    let page = 1;
    let totalPages: number;

    do {
      const result = await this.listPublishedComponents({
        ...options,
        page,
        limit: options?.limit ?? 50,
      });
      items.push(...result.items);
      totalPages = result.totalPages;
      page += 1;
    } while (page <= totalPages);

    return items;
  }

  async getComponentDetail(
    id: string,
    version?: string
  ): Promise<RemoteComponentDetail> {
    const encodedId = encodeURIComponent(id);
    const suffix = version
      ? `?version=${encodeURIComponent(version)}`
      : "";
    const payload = await this.fetchJson(
      `${this.apiUrl(`/components/${encodedId}`)}${suffix}`
    );
    return this.unwrapValidation(
      validateComponentDetail(payload),
      `component detail "${id}"`
    );
  }

  async listComponentVersions(
    id: string
  ): Promise<RemoteVersionsListResponse> {
    const encodedId = encodeURIComponent(id);
    const payload = await this.fetchJson(
      this.apiUrl(`/components/${encodedId}/versions`)
    );
    return this.unwrapValidation(
      validateVersionsListResponse(payload),
      `component versions "${id}"`
    );
  }

  async getComponentVersion(
    id: string,
    version: string
  ): Promise<RemotePublishedComponentSnapshot> {
    const encodedId = encodeURIComponent(id);
    const encodedVersion = encodeURIComponent(version);
    const payload = await this.fetchJson(
      this.apiUrl(`/components/${encodedId}/versions/${encodedVersion}`)
    );
    return this.unwrapValidation(
      validatePublishedSnapshot(payload),
      `component version "${id}@${version}"`
    );
  }

  async listComponentAssets(
    id: string
  ): Promise<readonly RemoteStoredAssetDescriptor[]> {
    const encodedId = encodeURIComponent(id);
    const payload = await this.fetchJson(
      this.apiUrl(`/components/${encodedId}/assets`)
    );
    if (
      typeof payload !== "object" ||
      payload === null ||
      !Array.isArray((payload as { assets?: unknown }).assets)
    ) {
      throw new HardwareLibraryClientError(
        "VALIDATION_ERROR",
        `Invalid assets response for component "${id}".`
      );
    }
    return (payload as { assets: RemoteStoredAssetDescriptor[] }).assets;
  }

  async fetchAssetArrayBuffer(downloadUrlOrPath: string): Promise<ArrayBuffer> {
    const targetUrl = this.resolveAssetUrl(downloadUrlOrPath);
    const response = await this.executeFetch(targetUrl);
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength === 0) {
      throw new HardwareLibraryClientError(
        "VALIDATION_ERROR",
        `Asset at "${targetUrl}" returned an empty payload.`
      );
    }
    return buffer;
  }

  subscribeToEvents(handlers: HardwareLibraryEventHandlers): () => void {
    const createEventSource =
      this.eventSourceFactory ??
      (typeof globalThis.EventSource === "function"
        ? (url: string) => new globalThis.EventSource(url)
        : null);

    if (!createEventSource) {
      handlers.onConnectionStateChange?.(
        "error",
        "EventSource is unavailable in this runtime."
      );
      return () => {};
    }

    let disposed = false;
    let activeSource: EventSourceLike | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempt = 0;

    const clearReconnectTimer = () => {
      if (reconnectTimer !== null) {
        globalThis.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const handleRawEventPayload = (rawData: string) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawData);
      } catch {
        handlers.onValidationError?.(["Malformed SSE JSON payload."], rawData);
        return;
      }
      const validated = validateLifecycleEvent(parsed);
      if (!validated.ok) {
        handlers.onValidationError?.(validated.errors, rawData);
        return;
      }
      handlers.onEvent(validated.data);
    };

    const scheduleReconnect = (reason: string) => {
      if (disposed || reconnectTimer !== null) return;
      const delayMs = Math.min(
        this.reconnectMaxDelayMs,
        this.reconnectBaseDelayMs * 2 ** reconnectAttempt
      );
      reconnectAttempt += 1;
      handlers.onConnectionStateChange?.("reconnecting", reason);
      reconnectTimer = globalThis.setTimeout(() => {
        reconnectTimer = null;
        if (!disposed) {
          connect();
        }
      }, delayMs);
    };

    const connect = () => {
      if (disposed) return;
      clearReconnectTimer();
      handlers.onConnectionStateChange?.("connecting");

      let source: EventSourceLike;
      try {
        source = createEventSource(this.apiUrl("/events"));
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Failed to open EventSource.";
        scheduleReconnect(message);
        return;
      }

      activeSource = source;

      source.onopen = () => {
        if (disposed || activeSource !== source) return;
        reconnectAttempt = 0;
        handlers.onConnectionStateChange?.("connected");
      };

      source.addEventListener("connected", () => {
        if (disposed || activeSource !== source) return;
        reconnectAttempt = 0;
        handlers.onConnectionStateChange?.("connected");
      });

      for (const eventType of LIFECYCLE_EVENT_TYPES) {
        source.addEventListener(eventType, (msgEvent) => {
          if (disposed || activeSource !== source) return;
          if (typeof msgEvent.data === "string") {
            handleRawEventPayload(msgEvent.data);
          }
        });
      }

      source.onmessage = (msgEvent) => {
        if (disposed || activeSource !== source) return;
        if (typeof msgEvent.data === "string") {
          handleRawEventPayload(msgEvent.data);
        }
      };

      source.onerror = () => {
        if (disposed || activeSource !== source) return;
        // readyState === 2 corresponds to EventSource.CLOSED
        if (source.readyState === 2) {
          source.close();
          activeSource = null;
          scheduleReconnect("Hardware Library SSE stream closed.");
        } else {
          handlers.onConnectionStateChange?.(
            "reconnecting",
            "Hardware Library SSE connection interrupted."
          );
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      clearReconnectTimer();
      if (activeSource) {
        activeSource.onopen = null;
        activeSource.onmessage = null;
        activeSource.onerror = null;
        activeSource.close();
        activeSource = null;
      }
      handlers.onConnectionStateChange?.("closed");
    };
  }

  private async fetchJson(url: string): Promise<unknown> {
    const response = await this.executeFetch(url, {
      headers: { Accept: "application/json" },
    });
    try {
      return (await response.json()) as unknown;
    } catch (error) {
      throw new HardwareLibraryClientError(
        "VALIDATION_ERROR",
        `Invalid JSON response from "${url}".`,
        { cause: error }
      );
    }
  }

  private async executeFetch(
    url: string,
    init?: RequestInit
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(
      () => controller.abort(),
      this.requestTimeoutMs
    );

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        ...init,
        signal: controller.signal,
      });
    } catch (error) {
      globalThis.clearTimeout(timer);
      if (error instanceof Error && error.name === "AbortError") {
        throw new HardwareLibraryClientError(
          "TIMEOUT",
          `Hardware Library request timed out after ${this.requestTimeoutMs}ms: ${url}`,
          { cause: error }
        );
      }
      throw new HardwareLibraryClientError(
        "NETWORK_ERROR",
        `Unable to reach Hardware Library at "${url}".`,
        { cause: error }
      );
    } finally {
      globalThis.clearTimeout(timer);
    }

    if (!response.ok) {
      let serverMsg = `${response.status} ${response.statusText}`.trim();
      try {
        const body = (await response.json()) as {
          error?: { message?: string };
        };
        if (body?.error?.message) {
          serverMsg = body.error.message;
        }
      } catch {
        // Ignore non-JSON error responses
      }
      throw new HardwareLibraryClientError("HTTP_ERROR", serverMsg, {
        status: response.status,
      });
    }

    return response;
  }

  private unwrapValidation<T>(
    result: ValidationResult<T>,
    label: string
  ): T {
    if (!result.ok) {
      throw new HardwareLibraryClientError(
        "VALIDATION_ERROR",
        `Invalid ${label} payload from Hardware Library: ${result.errors.join("; ")}`,
        { details: result.errors }
      );
    }
    return result.data;
  }
}
