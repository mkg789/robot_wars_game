import { Router } from "express";
import type { ComponentEventBus } from "../events/eventBus.js";
export interface EventsRouterHandle {
    readonly router: Router;
    readonly closeAll: () => void;
}
export declare function createEventsRouter(eventBus: ComponentEventBus, heartbeatMs: number): EventsRouterHandle;
