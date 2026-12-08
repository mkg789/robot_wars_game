import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { z } from "zod";
import {
  API_CONTRACT_VERSION,
  ComponentLifecycleStatusSchema,
  HardwareCategorySchema,
  PublishComponentRequestSchema,
  UpdateComponentPayloadSchema,
  normalizeIncomingComponentPayload,
} from "../contracts/index.js";
import type { ComponentRepository } from "../db/componentRepository.js";
import type { ComponentEventBus } from "../events/eventBus.js";
import type { LocalAssetStorage } from "../storage/assetStorage.js";
import { HttpError } from "./errorHandler.js";

const ListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  category: HardwareCategorySchema.optional(),
  subcategory: z.string().trim().min(1).optional(),
  status: ComponentLifecycleStatusSchema.optional(),
  q: z.string().trim().optional(),
});

const JsonAssetUploadSchema = z.object({
  fileName: z.string().trim().min(1),
  kind: z.string().trim().optional(),
  contentBase64: z.string().min(1),
});

function routeParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function createComponentsRouter(deps: {
  readonly repository: ComponentRepository;
  readonly storage: LocalAssetStorage;
  readonly eventBus: ComponentEventBus;
  readonly maxAssetBytes: number;
}): Router {
  const { repository, storage, eventBus, maxAssetBytes } = deps;
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxAssetBytes, files: 1 },
  });

  // GET /api/v1/components
  router.get(
    "/components",
    asyncHandler((req, res) => {
      const parsed = ListQuerySchema.parse(req.query);
      const result = repository.listComponents(parsed);
      res.json({
        contractVersion: API_CONTRACT_VERSION,
        ...result,
      });
    })
  );

  // GET /api/v1/components/:id
  router.get(
    "/components/:id",
    asyncHandler((req, res) => {
      const id = routeParam(req.params.id);
      const requestedVersion =
        typeof req.query.version === "string" ? req.query.version.trim() : undefined;
      const detail = repository.getComponentDetail(
        id,
        requestedVersion || undefined
      );
      if (!detail) {
        throw new HttpError(
          404,
          "COMPONENT_NOT_FOUND",
          requestedVersion
            ? `Component "${id}" version "${requestedVersion}" was not found.`
            : `Component "${id}" was not found.`
        );
      }
      res.json({
        contractVersion: API_CONTRACT_VERSION,
        ...detail,
      });
    })
  );

  // POST /api/v1/components
  router.post(
    "/components",
    asyncHandler((req, res) => {
      const payload = normalizeIncomingComponentPayload(req.body);

      if (repository.resolveComponentId(payload.id)) {
        throw new HttpError(
          409,
          "COMPONENT_EXISTS",
          `Component "${payload.id}" already exists.`
        );
      }
      for (const alias of payload.legacyIds) {
        const collision = repository.resolveComponentId(alias);
        if (collision) {
          throw new HttpError(
            409,
            "ALIAS_COLLISION",
            `Legacy ID "${alias}" is already assigned to component "${collision}".`
          );
        }
      }

      const created = repository.createDraft(payload);
      eventBus.emit({
        type: "component.created",
        componentId: created.id,
        category: created.category,
        status: created.status,
        version: created.latestDraftVersion,
      });

      res.status(201).json({
        contractVersion: API_CONTRACT_VERSION,
        ...created,
      });
    })
  );

  // PUT /api/v1/components/:id
  router.put(
    "/components/:id",
    asyncHandler((req, res) => {
      const paramId = routeParam(req.params.id);
      const existing = repository.getComponentDetail(paramId);
      if (!existing) {
        throw new HttpError(
          404,
          "COMPONENT_NOT_FOUND",
          `Component "${paramId}" was not found.`
        );
      }
      if (existing.status === "archived") {
        throw new HttpError(
          409,
          "COMPONENT_ARCHIVED",
          `Component "${existing.id}" is archived and cannot be modified.`
        );
      }

      const rawObj =
        typeof req.body === "object" && req.body !== null ? req.body : {};
      const bodyWithId =
        "manifest" in rawObj
          ? normalizeIncomingComponentPayload(rawObj)
          : {
              ...UpdateComponentPayloadSchema.parse(rawObj),
              id: existing.id,
            };

      if (bodyWithId.id !== existing.id) {
        throw new HttpError(
          400,
          "ID_MISMATCH",
          `Payload id "${bodyWithId.id}" must match route component id "${existing.id}".`
        );
      }

      for (const alias of bodyWithId.legacyIds) {
        const collision = repository.resolveComponentId(alias);
        if (collision && collision !== existing.id) {
          throw new HttpError(
            409,
            "ALIAS_COLLISION",
            `Legacy ID "${alias}" belongs to "${collision}".`
          );
        }
      }

      const updated = repository.updateDraft(existing.id, bodyWithId)!;
      eventBus.emit({
        type: "component.updated",
        componentId: updated.id,
        category: updated.category,
        status: updated.status,
        version: updated.latestDraftVersion,
      });

      res.json({
        contractVersion: API_CONTRACT_VERSION,
        ...updated,
      });
    })
  );

  // POST /api/v1/components/:id/publish
  router.post(
    "/components/:id/publish",
    asyncHandler((req, res) => {
      const paramId = routeParam(req.params.id);
      const existing = repository.getComponentDetail(paramId);
      if (!existing) {
        throw new HttpError(
          404,
          "COMPONENT_NOT_FOUND",
          `Component "${paramId}" was not found.`
        );
      }
      if (existing.status === "archived") {
        throw new HttpError(
          409,
          "COMPONENT_ARCHIVED",
          `Archived component "${existing.id}" cannot be published.`
        );
      }

      const body = PublishComponentRequestSchema.parse(req.body ?? {});
      const targetVersion = body.version ?? existing.draft.version;
      if (repository.getVersion(existing.id, targetVersion)) {
        throw new HttpError(
          409,
          "VERSION_IMMUTABLE_CONFLICT",
          `Version "${targetVersion}" of "${existing.id}" is already published and immutable. Bump the version to publish an update.`
        );
      }

      const published = repository.publishVersion(existing.id, {
        version: targetVersion,
        releaseNotes: body.releaseNotes,
      })!;

      eventBus.emit({
        type: "component.published",
        componentId: published.componentId,
        category: published.component.category,
        status: "published",
        version: published.version,
        revision: published.revision,
        checksumSha256: published.checksumSha256,
      });

      res.status(201).json({
        contractVersion: API_CONTRACT_VERSION,
        ...published,
      });
    })
  );

  // POST /api/v1/components/:id/archive
  router.post(
    "/components/:id/archive",
    asyncHandler((req, res) => {
      const paramId = routeParam(req.params.id);
      const existing = repository.getComponentDetail(paramId);
      if (!existing) {
        throw new HttpError(
          404,
          "COMPONENT_NOT_FOUND",
          `Component "${paramId}" was not found.`
        );
      }

      const archived = repository.archiveComponent(existing.id)!;
      eventBus.emit({
        type: "component.archived",
        componentId: archived.id,
        category: archived.category,
        status: archived.status,
        version: archived.latestPublishedVersion ?? archived.latestDraftVersion,
      });

      res.json({
        contractVersion: API_CONTRACT_VERSION,
        ...archived,
      });
    })
  );

  // GET /api/v1/components/:id/versions
  router.get(
    "/components/:id/versions",
    asyncHandler((req, res) => {
      const paramId = routeParam(req.params.id);
      const resolved = repository.resolveComponentId(paramId);
      if (!resolved) {
        throw new HttpError(
          404,
          "COMPONENT_NOT_FOUND",
          `Component "${paramId}" was not found.`
        );
      }
      const versions = repository.listVersions(resolved);
      res.json({
        contractVersion: API_CONTRACT_VERSION,
        componentId: resolved,
        versions,
      });
    })
  );

  // GET /api/v1/components/:id/versions/:version
  router.get(
    "/components/:id/versions/:version",
    asyncHandler((req, res) => {
      const paramId = routeParam(req.params.id);
      const version = routeParam(req.params.version);
      const snapshot = repository.getVersion(paramId, version);
      if (!snapshot) {
        throw new HttpError(
          404,
          "VERSION_NOT_FOUND",
          `Published version "${version}" for "${paramId}" was not found.`
        );
      }
      res.json({
        contractVersion: API_CONTRACT_VERSION,
        ...snapshot,
      });
    })
  );

  // GET /api/v1/components/:id/assets
  router.get(
    "/components/:id/assets",
    asyncHandler((req, res) => {
      const paramId = routeParam(req.params.id);
      const resolved = repository.resolveComponentId(paramId);
      if (!resolved) {
        throw new HttpError(
          404,
          "COMPONENT_NOT_FOUND",
          `Component "${paramId}" was not found.`
        );
      }
      const assets = repository.listAssets(resolved).map((a) => ({
        assetId: a.assetId,
        componentId: a.componentId,
        fileName: a.fileName,
        kind: a.kind,
        mimeType: a.mimeType,
        byteLength: a.byteLength,
        sha256: a.sha256,
        createdAt: a.createdAt,
        downloadUrl: a.downloadUrl,
      }));
      res.json({
        contractVersion: API_CONTRACT_VERSION,
        componentId: resolved,
        assets,
      });
    })
  );

  // POST /api/v1/components/:id/assets (supports multipart `file` or JSON base64)
  router.post(
    "/components/:id/assets",
    upload.single("file"),
    asyncHandler((req, res) => {
      const paramId = routeParam(req.params.id);
      const existing = repository.getComponentDetail(paramId);
      if (!existing) {
        throw new HttpError(
          404,
          "COMPONENT_NOT_FOUND",
          `Component "${paramId}" was not found.`
        );
      }
      if (existing.status === "archived") {
        throw new HttpError(
          409,
          "COMPONENT_ARCHIVED",
          `Cannot upload assets to archived component "${existing.id}".`
        );
      }

      let originalFileName: string;
      let kind: string | undefined;
      let buffer: Buffer;

      if (req.file) {
        originalFileName = req.file.originalname;
        kind =
          typeof req.body?.kind === "string" ? req.body.kind : undefined;
        buffer = req.file.buffer;
      } else {
        const parsedJson = JsonAssetUploadSchema.parse(req.body);
        originalFileName = parsedJson.fileName;
        kind = parsedJson.kind;
        buffer = Buffer.from(parsedJson.contentBase64, "base64");
      }

      const saved = storage.saveAsset({
        componentId: existing.id,
        originalFileName,
        kind,
        buffer,
      });

      const descriptor = repository.insertAsset({
        ...saved,
        componentId: existing.id,
      });

      eventBus.emit({
        type: "component.asset_uploaded",
        componentId: existing.id,
        category: existing.category,
        status: existing.status,
        assetId: descriptor.assetId,
      });

      res.status(201).json({
        contractVersion: API_CONTRACT_VERSION,
        asset: descriptor,
      });
    })
  );

  // GET /api/v1/components/:id/assets/:assetId
  router.get(
    "/components/:id/assets/:assetId",
    asyncHandler((req, res) => {
      const paramId = routeParam(req.params.id);
      const assetId = routeParam(req.params.assetId);
      const record = repository.getAsset(paramId, assetId);
      if (!record) {
        throw new HttpError(
          404,
          "ASSET_NOT_FOUND",
          `Asset "${assetId}" for component "${paramId}" was not found.`
        );
      }

      const buffer = storage.readAssetBuffer(record.storageRelPath);
      res.setHeader("Content-Type", record.mimeType);
      res.setHeader("Content-Length", String(buffer.length));
      res.setHeader("ETag", `"${record.sha256}"`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", "sandbox");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${record.fileName}"`
      );
      res.send(buffer);
    })
  );

  return router;
}
