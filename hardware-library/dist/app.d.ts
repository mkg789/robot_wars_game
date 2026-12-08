import type { DatabaseSync } from "node:sqlite";
import { type Express } from "express";
import type { LibraryServerConfig } from "./config/env.js";
import { ComponentRepository } from "./db/componentRepository.js";
import { ComponentEventBus } from "./events/eventBus.js";
import { LocalAssetStorage } from "./storage/assetStorage.js";
export interface HardwareLibraryAppContext {
    readonly app: Express;
    readonly config: LibraryServerConfig;
    readonly db: DatabaseSync;
    readonly repository: ComponentRepository;
    readonly storage: LocalAssetStorage;
    readonly eventBus: ComponentEventBus;
    readonly close: () => void;
}
export declare function createHardwareLibraryApp(config: LibraryServerConfig): HardwareLibraryAppContext;
