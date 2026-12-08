import {
  getMeshAssetRecord,
  registerStlBufferAsset,
  releaseMeshAsset,
} from "../../features/robot-builder/logic/meshAssetRegistry";
import type { HardwareComponentRegistry } from "../contracts";
import { builtInHardwareComponents } from "../registry/builtInComponents";
import { hardwareRegistry } from "../registry/hardwareRegistry";
import {
  validatePublishedSnapshot,
  type RemoteComponentLifecycleEvent,
  type RemotePublishedComponentSnapshot,
  type RemoteStoredAssetDescriptor,
} from "./contracts";
import {
  HardwareLibraryClient,
  type SseConnectionState,
} from "./hardwareLibraryClient";
import {
  adaptPublishedComponentSnapshot,
  type RemoteComponentMetadata,
} from "./remoteComponentAdapter";

export type HardwareLibraryConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "offline"
  | "error";

export interface HardwareLibraryStatusSnapshot {
  readonly baseUrl: string;
  readonly status: HardwareLibraryConnectionStatus;
  readonly isRefreshing: boolean;
  readonly remoteCount: number;
  readonly lastSyncedAt: string | null;
  readonly lastError: string | null;
  readonly warnings: readonly string[];
  readonly remoteComponentsById: Readonly<Record<string, RemoteComponentMetadata>>;
}

interface RegisteredRemoteEntry {
  readonly componentId: string;
  readonly version: string;
  readonly revision: number;
  readonly checksumSha256: string;
  readonly stlAssetId?: string;
  readonly metadata: RemoteComponentMetadata;
}

export interface HardwareLibrarySyncManagerOptions {
  readonly client?: HardwareLibraryClient;
  readonly registry?: HardwareComponentRegistry;
  readonly builtInIds?: ReadonlySet<string>;
}

function buildDefaultBuiltInIdSet(): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const mod of builtInHardwareComponents) {
    ids.add(mod.id);
    for (const legacyId of mod.legacyIds ?? []) {
      ids.add(legacyId);
    }
    if (mod.specs.electricalCatalogueProfile?.id) {
      ids.add(mod.specs.electricalCatalogueProfile.id);
    }
  }
  return ids;
}

function selectStlAsset(
  assets: readonly RemoteStoredAssetDescriptor[]
): RemoteStoredAssetDescriptor | undefined {
  return assets.find(
    (asset) =>
      asset.kind === "mesh-stl" ||
      asset.fileName.toLowerCase().endsWith(".stl")
  );
}

export class HardwareLibrarySyncManager {
  private readonly client: HardwareLibraryClient;
  private readonly registry: HardwareComponentRegistry;
  private readonly builtInIds: ReadonlySet<string>;
  private readonly remoteEntries = new Map<string, RegisteredRemoteEntry>();
  private readonly listeners = new Set<() => void>();

  private status: HardwareLibraryConnectionStatus = "idle";
  private sseState: SseConnectionState = "closed";
  private isRefreshing = false;
  private lastSyncedAt: string | null = null;
  private lastError: string | null = null;
  private warnings: string[] = [];
  private stopSseFn: (() => void) | null = null;
  private inFlightRefresh: Promise<void> | null = null;
  private cachedSnapshot: HardwareLibraryStatusSnapshot;

  constructor(options?: HardwareLibrarySyncManagerOptions) {
    this.client = options?.client ?? new HardwareLibraryClient();
    this.registry = options?.registry ?? hardwareRegistry;
    this.builtInIds = options?.builtInIds ?? buildDefaultBuiltInIdSet();
    this.cachedSnapshot = this.buildSnapshot();
  }

  getClient(): HardwareLibraryClient {
    return this.client;
  }

  getSnapshot = (): HardwareLibraryStatusSnapshot => {
    return this.cachedSnapshot;
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getRemoteMetadata(componentId: string): RemoteComponentMetadata | undefined {
    return this.remoteEntries.get(componentId)?.metadata;
  }

  start(): () => void {
    this.ensureSseSubscription();
    void this.refresh();

    return () => {
      this.stop();
    };
  }

  private ensureSseSubscription(): void {
    if (this.stopSseFn) return;
    this.stopSseFn = this.client.subscribeToEvents({
      onConnectionStateChange: (nextSseState, reason) => {
        this.sseState = nextSseState;
        if (nextSseState === "connected") {
          this.status = "connected";
          this.lastError = null;
        } else if (nextSseState === "connecting") {
          if (this.status === "idle" || this.status === "offline") {
            this.status = "connecting";
          }
        } else if (nextSseState === "reconnecting") {
          this.status = this.lastSyncedAt ? "reconnecting" : "offline";
          if (reason) this.lastError = reason;
        } else if (nextSseState === "error") {
          this.status = "error";
          if (reason) this.lastError = reason;
        }
        this.emitSnapshot();
      },
      onEvent: (event) => {
        void this.handleLifecycleEvent(event);
      },
      onValidationError: (errors) => {
        this.pushWarning(
          `Ignored malformed Hardware Library event: ${errors.join("; ")}`
        );
        this.emitSnapshot();
      },
    });
  }

  private restartSseSubscription(): void {
    if (!this.stopSseFn) return;
    this.stopSseFn();
    this.stopSseFn = null;
    this.sseState = "closed";
    this.ensureSseSubscription();
  }

  stop(): void {
    if (this.stopSseFn) {
      this.stopSseFn();
      this.stopSseFn = null;
    }
    this.sseState = "closed";
    if (this.status !== "offline") {
      this.status = "idle";
    }
    this.emitSnapshot();
  }

  async refresh(): Promise<void> {
    if (this.inFlightRefresh) {
      return this.inFlightRefresh;
    }

    this.inFlightRefresh = this.performRefresh().finally(() => {
      this.inFlightRefresh = null;
    });
    return this.inFlightRefresh;
  }

  async handleLifecycleEvent(
    event: RemoteComponentLifecycleEvent
  ): Promise<void> {
    switch (event.type) {
      case "component.published":
        await this.syncSingleComponent(event.componentId, event.version);
        break;
      case "component.archived":
        this.unregisterRemoteComponent(event.componentId);
        this.lastSyncedAt = new Date().toISOString();
        this.emitSnapshot();
        break;
      case "component.asset_uploaded":
        if (event.status === "published") {
          await this.syncSingleComponent(event.componentId, event.version);
        }
        break;
      case "component.created":
      case "component.updated":
        // Draft changes are not registered in Robot Wars until published.
        break;
    }
  }

  clearRemoteComponents(): void {
    for (const [componentId, entry] of this.remoteEntries.entries()) {
      if (!this.builtInIds.has(componentId)) {
        this.registry.unregister(componentId);
      }
      if (entry.stlAssetId) {
        releaseMeshAsset(entry.stlAssetId);
      }
    }
    this.remoteEntries.clear();
    this.warnings = [];
    this.emitSnapshot();
  }

  private async performRefresh(): Promise<void> {
    this.isRefreshing = true;
    if (this.status === "idle" || this.status === "offline") {
      this.status = "connecting";
    }
    this.emitSnapshot();

    const nextWarnings: string[] = [];

    try {
      const summaries = await this.client.listAllPublishedComponents();
      const activePublishedIds = new Set<string>();

      for (const summary of summaries) {
        if (summary.status !== "published") continue;
        activePublishedIds.add(summary.id);

        if (this.builtInIds.has(summary.id)) {
          nextWarnings.push(
            `Skipped remote component "${summary.id}": ID is reserved by a built-in component.`
          );
          continue;
        }

        const existing = this.remoteEntries.get(summary.id);
        if (
          existing &&
          existing.version === summary.latestPublishedVersion &&
          existing.revision === summary.latestPublishedRevision &&
          this.registry.has(summary.id)
        ) {
          continue;
        }

        try {
          const detail = await this.client.getComponentDetail(summary.id);
          if (detail.status !== "published" || !detail.published) {
            continue;
          }
          await this.registerValidatedSnapshot(detail.published, nextWarnings);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          nextWarnings.push(
            `Failed to load remote component "${summary.id}": ${message}`
          );
        }
      }

      // Remove any previously registered remote component that is no longer published (e.g. archived while offline)
      for (const existingId of [...this.remoteEntries.keys()]) {
        if (!activePublishedIds.has(existingId)) {
          this.unregisterRemoteComponent(existingId);
        }
      }

      this.warnings = nextWarnings;
      this.lastSyncedAt = new Date().toISOString();
      this.lastError = null;
      this.status = "connected";
      if (
        this.stopSseFn &&
        (this.sseState === "reconnecting" ||
          this.sseState === "error" ||
          this.sseState === "closed")
      ) {
        this.restartSseSubscription();
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Hardware Library is unavailable.";
      this.lastError = message;
      this.status = "offline";
      this.warnings = nextWarnings;
    } finally {
      this.isRefreshing = false;
      this.emitSnapshot();
    }
  }

  private async syncSingleComponent(
    componentId: string,
    version?: string
  ): Promise<void> {
    if (this.builtInIds.has(componentId)) {
      this.pushWarning(
        `Ignored remote publication for "${componentId}": ID is reserved by a built-in component.`
      );
      this.emitSnapshot();
      return;
    }

    try {
      let snapshot: RemotePublishedComponentSnapshot | null = null;
      if (version) {
        snapshot = await this.client.getComponentVersion(componentId, version);
      } else {
        const detail = await this.client.getComponentDetail(componentId);
        if (detail.status === "archived") {
          this.unregisterRemoteComponent(componentId);
          this.lastSyncedAt = new Date().toISOString();
          this.emitSnapshot();
          return;
        }
        snapshot = detail.published;
      }

      if (!snapshot) return;

      const validated = validatePublishedSnapshot(snapshot);
      if (!validated.ok) {
        this.pushWarning(
          `Rejected invalid snapshot for "${componentId}": ${validated.errors.join("; ")}`
        );
        this.emitSnapshot();
        return;
      }

      const nextWarnings = [...this.warnings];
      await this.registerValidatedSnapshot(validated.data, nextWarnings);
      this.warnings = nextWarnings;
      this.lastSyncedAt = new Date().toISOString();
      this.lastError = null;
      if (this.status === "offline" || this.status === "error") {
        this.status = "connected";
      }
      this.emitSnapshot();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.pushWarning(`Failed to sync "${componentId}": ${message}`);
      this.emitSnapshot();
    }
  }

  private async registerValidatedSnapshot(
    snapshot: RemotePublishedComponentSnapshot,
    warningsOut: string[]
  ): Promise<void> {
    const componentId = snapshot.component.id;

    if (this.builtInIds.has(componentId)) {
      warningsOut.push(
        `Skipped remote component "${componentId}": ID is reserved by a built-in component.`
      );
      return;
    }

    const existing = this.remoteEntries.get(componentId);
    if (
      existing &&
      existing.version === snapshot.version &&
      existing.revision === snapshot.revision &&
      existing.checksumSha256 === snapshot.checksumSha256 &&
      this.registry.has(componentId)
    ) {
      return;
    }

    // Filter out any legacyIds that collide with built-in component IDs
    const safeLegacyIds = snapshot.component.legacyIds.filter((alias) => {
      if (this.builtInIds.has(alias)) {
        warningsOut.push(
          `Ignored colliding legacyId "${alias}" on remote component "${componentId}".`
        );
        return false;
      }
      return true;
    });

    const sanitizedSnapshot: RemotePublishedComponentSnapshot =
      safeLegacyIds.length === snapshot.component.legacyIds.length
        ? snapshot
        : {
            ...snapshot,
            component: {
              ...snapshot.component,
              legacyIds: safeLegacyIds,
            },
          };

    let stlAssetId: string | undefined;
    let stlLoadError: string | undefined;

    if (sanitizedSnapshot.component.graphics.modelKind === "stl") {
      const stlAsset = selectStlAsset(sanitizedSnapshot.assets);
      if (stlAsset) {
        const preferredId = `hwlib-${componentId}-${snapshot.version}-${stlAsset.assetId}`;
        try {
          if (getMeshAssetRecord(preferredId)) {
            stlAssetId = preferredId;
          } else {
            const buffer = await this.client.fetchAssetArrayBuffer(
              stlAsset.downloadUrl
            );
            const record = registerStlBufferAsset(
              buffer,
              stlAsset.fileName,
              preferredId
            );
            stlAssetId = record.assetId;
          }
        } catch (error) {
          stlLoadError =
            error instanceof Error ? error.message : "Failed to load STL asset";
        }
      }
    }

    const adapted = adaptPublishedComponentSnapshot(sanitizedSnapshot, {
      stlAssetId,
      stlLoadError,
    });

    if (adapted.metadata.unsupportedCapabilities.length > 0) {
      for (const cap of adapted.metadata.unsupportedCapabilities) {
        warningsOut.push(`${componentId}@${snapshot.version}: ${cap}`);
      }
    }

    // Register into Robot Wars unified HardwareComponentRegistry
    this.registry.register(adapted.module);

    // Release previous remote STL asset if replaced by a new one
    if (existing?.stlAssetId && existing.stlAssetId !== stlAssetId) {
      releaseMeshAsset(existing.stlAssetId);
    }

    this.remoteEntries.set(componentId, {
      componentId,
      version: snapshot.version,
      revision: snapshot.revision,
      checksumSha256: snapshot.checksumSha256,
      stlAssetId,
      metadata: adapted.metadata,
    });
  }

  private unregisterRemoteComponent(componentId: string): void {
    if (this.builtInIds.has(componentId)) {
      return;
    }
    const existing = this.remoteEntries.get(componentId);
    if (!existing) return;

    this.registry.unregister(componentId);
    if (existing.stlAssetId) {
      releaseMeshAsset(existing.stlAssetId);
    }
    this.remoteEntries.delete(componentId);
  }

  private pushWarning(warning: string): void {
    if (!this.warnings.includes(warning)) {
      this.warnings = [...this.warnings, warning];
    }
  }

  private buildSnapshot(): HardwareLibraryStatusSnapshot {
    const remoteComponentsById: Record<string, RemoteComponentMetadata> = {};
    for (const [id, entry] of this.remoteEntries.entries()) {
      remoteComponentsById[id] = entry.metadata;
    }
    return {
      baseUrl: this.client.baseUrl,
      status: this.status,
      isRefreshing: this.isRefreshing,
      remoteCount: this.remoteEntries.size,
      lastSyncedAt: this.lastSyncedAt,
      lastError: this.lastError,
      warnings: [...this.warnings],
      remoteComponentsById,
    };
  }

  private emitSnapshot(): void {
    this.cachedSnapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const hardwareLibrarySync = new HardwareLibrarySyncManager();
