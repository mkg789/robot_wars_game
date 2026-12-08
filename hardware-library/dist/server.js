import { createHardwareLibraryApp } from "./app.js";
import { loadConfig } from "./config/env.js";
const config = loadConfig();
const context = createHardwareLibraryApp(config);
const server = context.app.listen(config.port, config.host, () => {
    console.log(`Hardware Library Service listening on http://${config.host}:${config.port}/api/v1`);
});
function shutdown(signal) {
    console.log(`Shutting down Hardware Library Service (${signal})...`);
    server.close(() => {
        context.close();
        process.exit(0);
    });
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
//# sourceMappingURL=server.js.map