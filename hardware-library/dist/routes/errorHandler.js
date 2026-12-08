import multer from "multer";
import { ZodError } from "zod";
import { AssetValidationError } from "../storage/assetStorage.js";
export class HttpError extends Error {
    statusCode;
    code;
    details;
    constructor(statusCode, code, message, details) {
        super(message);
        this.name = "HttpError";
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
    }
}
export function errorHandler(err, _req, res, next) {
    if (res.headersSent) {
        next(err);
        return;
    }
    if (err instanceof HttpError) {
        res.status(err.statusCode).json({
            error: {
                code: err.code,
                message: err.message,
                details: err.details,
            },
        });
        return;
    }
    if (err instanceof ZodError) {
        res.status(400).json({
            error: {
                code: "VALIDATION_ERROR",
                message: "Request validation failed.",
                details: err.issues,
            },
        });
        return;
    }
    if (err instanceof AssetValidationError) {
        res.status(err.statusCode).json({
            error: {
                code: "ASSET_VALIDATION_ERROR",
                message: err.message,
            },
        });
        return;
    }
    if (err instanceof multer.MulterError) {
        const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        res.status(status).json({
            error: {
                code: `UPLOAD_${err.code}`,
                message: err.message,
            },
        });
        return;
    }
    if (err instanceof SyntaxError && "body" in err) {
        res.status(400).json({
            error: {
                code: "INVALID_JSON",
                message: "Malformed JSON request body.",
            },
        });
        return;
    }
    const message = err instanceof Error ? err.message : "Unexpected internal server error.";
    res.status(500).json({
        error: {
            code: "INTERNAL_ERROR",
            message,
        },
    });
}
//# sourceMappingURL=errorHandler.js.map