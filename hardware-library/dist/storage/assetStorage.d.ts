export declare class AssetValidationError extends Error {
    readonly statusCode: number;
    constructor(message: string, statusCode?: number);
}
export declare class LocalAssetStorage {
    private readonly rootDir;
    private readonly maxBytes;
    constructor(rootDir: string, maxBytes: number);
    private resolveSafePath;
    saveAsset(params: {
        readonly componentId: string;
        readonly originalFileName: string;
        readonly kind?: string;
        readonly buffer: Buffer;
    }): {
        readonly assetId: string;
        readonly fileName: string;
        readonly kind: string;
        readonly mimeType: string;
        readonly byteLength: number;
        readonly sha256: string;
        readonly storageRelPath: string;
    };
    readAssetBuffer(storageRelPath: string): Buffer;
}
