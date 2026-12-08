import express, {} from "express";
import { API_CONTRACT_VERSION } from "./contracts/index.js";
import { ComponentRepository } from "./db/componentRepository.js";
import { runMigrations } from "./db/migrator.js";
import { openSqliteDatabase } from "./db/sqlite.js";
import { ComponentEventBus } from "./events/eventBus.js";
import { createComponentsRouter } from "./routes/componentsRouter.js";
import { createCorsMiddleware } from "./routes/cors.js";
import { errorHandler } from "./routes/errorHandler.js";
import { createEventsRouter } from "./routes/eventsRouter.js";
import { LocalAssetStorage } from "./storage/assetStorage.js";
export function createHardwareLibraryApp(config) {
    const db = openSqliteDatabase(config.dbPath);
    runMigrations(db);
    const repository = new ComponentRepository(db);
    const storage = new LocalAssetStorage(config.assetStorageDir, config.maxAssetBytes);
    const eventBus = new ComponentEventBus();
    const app = express();
    app.disable("x-powered-by");
    app.use(createCorsMiddleware(config.corsAllowedOrigins));
    app.use(express.json({ limit: config.jsonBodyLimit }));
    app.get("/api/v1/health", (_req, res) => {
        res.json({
            status: "ok",
            contractVersion: API_CONTRACT_VERSION,
            timestamp: new Date().toISOString(),
        });
    });
    const eventsHandle = createEventsRouter(eventBus, config.sseHeartbeatMs);
    app.use("/api/v1", eventsHandle.router);
    app.use("/api/v1", createComponentsRouter({
        repository,
        storage,
        eventBus,
        maxAssetBytes: config.maxAssetBytes,
    }));
    app.use((_req, res) => {
        res.status(404).json({
            error: {
                code: "NOT_FOUND",
                message: "Requested route does not exist.",
            },
        });
    });
    app.use(errorHandler);
    return {
        app,
        config,
        db,
        repository,
        storage,
        eventBus,
        close: () => {
            eventsHandle.closeAll();
            db.close();
        },
    };
}
//# sourceMappingURL=app.js.map