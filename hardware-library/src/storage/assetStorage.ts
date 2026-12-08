import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const SAFE_COMPONENT_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALLOWED_EXTENSIONS: Readonly<
  Record<
    string,
    {
      readonly mimeType: string;
      readonly defaultKind: string;
    }
  >
> = {
  ".glb": { mimeType: "model/gltf-binary", defaultKind: "mesh-gltf" },
  ".gltf": { mimeType: "model/gltf+json", defaultKind: "mesh-gltf" },
  ".stl": { mimeType: "model/stl", defaultKind: "mesh-stl" },
  ".png": { mimeType: "image/png", defaultKind: "texture" },
  ".jpg": { mimeType: "image/jpeg", defaultKind: "texture" },
  ".jpeg": { mimeType: "image/jpeg", defaultKind: "texture" },
  ".webp": { mimeType: "image/webp", defaultKind: "texture" },
  ".json": { mimeType: "application/json", defaultKind: "model-json" },
};

export class AssetValidationError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "AssetValidationError";
    this.statusCode = statusCode;
  }
}

function sanitizeFileName(rawName: string): string {
  if (!rawName || rawName.includes("\0")) {
    throw new AssetValidationError("Invalid asset filename.");
  }
  if (
    rawName.includes("..") ||
    rawName.includes("/") ||
    rawName.includes("\\")
  ) {
    throw new AssetValidationError(
      "Asset filename cannot contain directory separators or traversal segments."
    );
  }
  const baseName = path.basename(rawName).trim();
  if (!baseName || baseName.startsWith(".")) {
    throw new AssetValidationError("Invalid asset basename.");
  }
  const normalized = baseName.replace(/[^A-Za-z0-9._-]/g, "_");
  const ext = path.extname(normalized).toLowerCase();
  if (!ext || !ALLOWED_EXTENSIONS[ext]) {
    throw new AssetValidationError(
      `Unsupported asset extension "${ext || "(none)"}". Allowed: ${Object.keys(ALLOWED_EXTENSIONS).join(", ")}`
    );
  }
  return normalized;
}

function assertValidAssetMagic(ext: string, buffer: Buffer): void {
  if (buffer.length === 0) {
    throw new AssetValidationError("Asset payload cannot be empty.");
  }

  switch (ext) {
    case ".png": {
      const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (buffer.length < 8 || !buffer.subarray(0, 8).equals(pngMagic)) {
        throw new AssetValidationError("Invalid PNG file header.");
      }
      break;
    }
    case ".jpg":
    case ".jpeg": {
      if (
        buffer.length < 3 ||
        buffer[0] !== 0xff ||
        buffer[1] !== 0xd8 ||
        buffer[2] !== 0xff
      ) {
        throw new AssetValidationError("Invalid JPEG file header.");
      }
      break;
    }
    case ".webp": {
      if (
        buffer.length < 12 ||
        buffer.subarray(0, 4).toString("ascii") !== "RIFF" ||
        buffer.subarray(8, 12).toString("ascii") !== "WEBP"
      ) {
        throw new AssetValidationError("Invalid WebP file header.");
      }
      break;
    }
    case ".glb": {
      if (
        buffer.length < 12 ||
        buffer.subarray(0, 4).toString("ascii") !== "glTF"
      ) {
        throw new AssetValidationError("Invalid GLB binary header.");
      }
      break;
    }
    case ".gltf":
    case ".json": {
      try {
        const parsed = JSON.parse(buffer.toString("utf8")) as unknown;
        if (typeof parsed !== "object" || parsed === null) {
          throw new Error("Root must be a JSON object");
        }
      } catch {
        throw new AssetValidationError(
          `Asset with extension ${ext} must be valid UTF-8 JSON.`
        );
      }
      break;
    }
    case ".stl": {
      const headerText = buffer.subarray(0, Math.min(80, buffer.length)).toString("utf8");
      const looksAscii = headerText.trimStart().startsWith("solid");
      if (!looksAscii && buffer.length < 84) {
        throw new AssetValidationError(
          "Invalid STL file: neither ASCII solid nor valid binary STL."
        );
      }
      if (!looksAscii && buffer.length >= 84) {
        const triangleCount = buffer.readUInt32LE(80);
        const expectedSize = 84 + triangleCount * 50;
        if (buffer.length < expectedSize) {
          throw new AssetValidationError(
            "Corrupt binary STL: buffer shorter than declared triangle count."
          );
        }
      }
      break;
    }
  }
}

export class LocalAssetStorage {
  private readonly rootDir: string;
  private readonly maxBytes: number;

  constructor(rootDir: string, maxBytes: number) {
    this.rootDir = path.resolve(rootDir);
    this.maxBytes = maxBytes;
    fs.mkdirSync(this.rootDir, { recursive: true });
  }

  private resolveSafePath(relPath: string): string {
    if (relPath.includes("\0") || path.isAbsolute(relPath)) {
      throw new AssetValidationError("Invalid asset storage path.");
    }
    const candidate = path.resolve(this.rootDir, relPath);
    const rootWithSep = this.rootDir.endsWith(path.sep)
      ? this.rootDir
      : `${this.rootDir}${path.sep}`;

    if (!candidate.startsWith(rootWithSep)) {
      throw new AssetValidationError("Path traversal attempt rejected.", 403);
    }
    return candidate;
  }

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
  } {
    if (!SAFE_COMPONENT_ID_REGEX.test(params.componentId)) {
      throw new AssetValidationError("Invalid componentId for asset storage.");
    }
    if (params.buffer.length > this.maxBytes) {
      throw new AssetValidationError(
        `Asset exceeds max size limit (${this.maxBytes} bytes).`,
        413
      );
    }

    const fileName = sanitizeFileName(params.originalFileName);
    const ext = path.extname(fileName).toLowerCase();
    const spec = ALLOWED_EXTENSIONS[ext]!;
    assertValidAssetMagic(ext, params.buffer);

    const assetId = crypto.randomUUID();
    const relPath = path.join(params.componentId, `${assetId}-${fileName}`);
    const absPath = this.resolveSafePath(relPath);

    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, params.buffer);

    const sha256 = crypto
      .createHash("sha256")
      .update(params.buffer)
      .digest("hex");

    return {
      assetId,
      fileName,
      kind: params.kind?.trim() || spec.defaultKind,
      mimeType: spec.mimeType,
      byteLength: params.buffer.length,
      sha256,
      storageRelPath: relPath.replace(/\\/g, "/"),
    };
  }

  readAssetBuffer(storageRelPath: string): Buffer {
    const absPath = this.resolveSafePath(storageRelPath);
    if (!fs.existsSync(absPath)) {
      throw new AssetValidationError("Stored binary asset file not found.", 404);
    }
    return fs.readFileSync(absPath);
  }
}
