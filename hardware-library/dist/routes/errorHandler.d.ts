import type { NextFunction, Request, Response } from "express";
export declare class HttpError extends Error {
    readonly statusCode: number;
    readonly code: string;
    readonly details?: unknown;
    constructor(statusCode: number, code: string, message: string, details?: unknown);
}
export declare function errorHandler(err: unknown, _req: Request, res: Response, next: NextFunction): void;
