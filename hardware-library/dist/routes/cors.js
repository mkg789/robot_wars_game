import { DEFAULT_CORS_ALLOWED_ORIGINS } from "../config/env.js";
export function createCorsMiddleware(allowedOrigins = DEFAULT_CORS_ALLOWED_ORIGINS) {
    const allowedSet = new Set(allowedOrigins.map((o) => o.trim()).filter((o) => o.length > 0 && o !== "*"));
    return (req, res, next) => {
        const origin = req.headers.origin;
        res.setHeader("Vary", "Origin");
        if (origin && allowedSet.has(origin)) {
            res.setHeader("Access-Control-Allow-Origin", origin);
            res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
            res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Last-Event-ID");
            res.setHeader("Access-Control-Expose-Headers", "ETag, Content-Length");
            res.setHeader("Access-Control-Max-Age", "600");
            if (req.method === "OPTIONS") {
                res.status(204).end();
                return;
            }
            next();
            return;
        }
        if (req.method === "OPTIONS") {
            res.status(403).json({
                error: {
                    code: "CORS_ORIGIN_FORBIDDEN",
                    message: origin
                        ? `Origin "${origin}" is not permitted by CORS policy.`
                        : "CORS preflight requires a permitted Origin header.",
                },
            });
            return;
        }
        next();
    };
}
//# sourceMappingURL=cors.js.map