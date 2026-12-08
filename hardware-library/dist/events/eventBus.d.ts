import type { ComponentLifecycleStatus, HardwareCategory } from "../contracts/index.js";
export type ComponentEventType = "component.created" | "component.updated" | "component.published" | "component.archived" | "component.asset_uploaded";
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
export declare class ComponentEventBus {
    private readonly listeners;
    emit(input: Omit<ComponentLifecycleEvent, "eventId" | "timestamp">): ComponentLifecycleEvent;
    subscribe(listener: ComponentEventListener): () => void;
}
