import { Router } from "express";
import { API_CONTRACT_VERSION } from "../contracts/index.js";
export function createEventsRouter(eventBus, heartbeatMs) {
    const router = Router();
    const activeResponses = new Set();
    const activeIntervals = new Set();
    router.get("/events", (req, res) => {
        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.setHeader("X-Accel-Buffering", "no");
        res.flushHeaders();
        activeResponses.add(res);
        res.write(`event: connected\ndata: ${JSON.stringify({
            contractVersion: API_CONTRACT_VERSION,
            connectedAt: new Date().toISOString(),
        })}\n\n`);
        const unsubscribe = eventBus.subscribe((event) => {
            if (res.writableEnded)
                return;
            res.write(`event: ${event.type}\n`);
            res.write(`id: ${event.eventId}\n`);
            res.write(`data: ${JSON.stringify(event)}\n\n`);
        });
        const heartbeat = heartbeatMs > 0
            ? setInterval(() => {
                if (!res.writableEnded) {
                    res.write(`: heartbeat ${Date.now()}\n\n`);
                }
            }, heartbeatMs)
            : null;
        if (heartbeat) {
            activeIntervals.add(heartbeat);
        }
        req.on("close", () => {
            unsubscribe();
            activeResponses.delete(res);
            if (heartbeat) {
                clearInterval(heartbeat);
                activeIntervals.delete(heartbeat);
            }
            if (!res.writableEnded) {
                res.end();
            }
        });
    });
    return {
        router,
        closeAll: () => {
            for (const timer of activeIntervals) {
                clearInterval(timer);
            }
            activeIntervals.clear();
            for (const res of activeResponses) {
                if (!res.writableEnded) {
                    res.end();
                }
            }
            activeResponses.clear();
        },
    };
}
//# sourceMappingURL=eventsRouter.js.map