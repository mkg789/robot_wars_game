import type { NextFunction, Request, Response } from "express";
export declare function createCorsMiddleware(allowedOrigins?: readonly string[]): (req: Request, res: Response, next: NextFunction) => void;
