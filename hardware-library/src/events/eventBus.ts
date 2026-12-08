import crypto from "node:crypto";
import type {
  ComponentLifecycleStatus,
  HardwareCategory,
} from "../contracts/index.js";

export type ComponentEventType =
  | "component.created"
  | "component.updated"
  | "component.published"
  | "component.archived"
  | "component.asset_uploaded";

export interface ComponentLifecycleEvent {
  readonly eventId: string;
  readonly type: ComponentEventType;
  readonly componentId: string;
  readonly category: HardwareCategory;
  readonly status: ComponentLifecycleStatus;
  readonly version?: string;
  readonly revision?: number;
  readonly checksumSha256?: string;
  readonly assetId?: string;
  readonly timestamp: string;
}

export type ComponentEventListener = (event: ComponentLifecycleEvent) => void;

export class ComponentEventBus {
  private readonly listeners = new Set<ComponentEventListener>();

  emit(
    input: Omit<ComponentLifecycleEvent, "eventId" | "timestamp">
  ): ComponentLifecycleEvent {
    const event: ComponentLifecycleEvent = {
      ...input,
      eventId: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
    };

    for (const listener of this.listeners) {
      listener(event);
    }
    return event;
  }

  subscribe(listener: ComponentEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
