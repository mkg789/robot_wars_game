import { Router } from "express";
import type { ComponentRepository } from "../db/componentRepository.js";
import type { ComponentEventBus } from "../events/eventBus.js";
import type { LocalAssetStorage } from "../storage/assetStorage.js";
export declare function createComponentsRouter(deps: {
    readonly repository: ComponentRepository;
    readonly storage: LocalAssetStorage;
    readonly eventBus: ComponentEventBus;
    readonly maxAssetBytes: number;
}): Router;
