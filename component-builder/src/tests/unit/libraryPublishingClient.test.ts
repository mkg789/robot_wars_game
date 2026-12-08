import { beforeEach, describe, expect, it } from "vitest";
import { toComponentPackageBundle } from "../../contracts";
import { createArduinoMega2560Project } from "../../domain/pilots";
import {
  bumpPatchSemver,
  fromLibraryComponentDetail,
  fromRwcompBundleJson,
  toCanonicalLibraryPayload,
  toUpdateLibraryPayload,
} from "../../domain/serialization";
import { createComponentProjectFromCategory } from "../../domain/templates";
import { HardwareLibraryApiError, HardwareLibraryClient } from "../../services";
import { useBuilderStore } from "../../state";

describe("Hardware Library Client & Serialization", () => {
  beforeEach(() => {
    useBuilderStore.getState().loadCategoryTemplate("controllers");
    useBuilderStore.getState().clearPublishFeedback();
  });

  it("serializes canonical ComponentProjectDocument payloads cleanly and supports .rwcomp round-trip", () => {
    const mega = createArduinoMega2560Project();
    const payload = toCanonicalLibraryPayload(mega);
    expect(payload.id).toBe("arduino-mega-2560");
    expect(payload.mechanical.dimensions.length).toBeCloseTo(0.10152, 5);
    expect(payload.mechanical.mountingHoles).toHaveLength(6);
    expect(payload.electrical.connectors).toHaveLength(8);
    expect(payload.electrical.pins).toHaveLength(77);
    expect(payload.logic.kind).toBe("controller");

    const updatePayload = toUpdateLibraryPayload(mega);
    expect("id" in updatePayload).toBe(false);

    // Secondary .rwcomp JSON import/export round-trip
    const rwcompJson = JSON.stringify(toComponentPackageBundle(mega));
    const reimported = fromRwcompBundleJson(rwcompJson);
    expect(reimported.identity.id).toBe("arduino-mega-2560");
    expect(reimported.specifications.pins).toHaveLength(77);
    expect(reimported.specifications.mountingHoles).toHaveLength(6);

    expect(bumpPatchSemver("1.0.0")).toBe("1.0.1");
    expect(bumpPatchSemver("2.4.9")).toBe("2.4.10");
  });

  it("hydrates ComponentProjectDocument with libraryBinding when loading a published component", () => {
    const sensorDoc = createComponentProjectFromCategory("sensors");
    const canonical = toCanonicalLibraryPayload(sensorDoc);
    const hydrated = fromLibraryComponentDetail({
      id: canonical.id,
      legacyIds: canonical.legacyIds,
      name: canonical.name,
      category: canonical.category,
      subcategory: canonical.subcategory,
      status: "published",
      latestDraftVersion: "1.0.0",
      latestPublishedVersion: "1.0.0",
      latestPublishedRevision: 2,
      createdAt: "2026-12-06T00:00:00.000Z",
      updatedAt: "2026-12-06T01:00:00.000Z",
      archivedAt: null,
      draft: canonical,
      published: {
        schemaVersion: "1.0.0",
        componentId: canonical.id,
        version: "1.0.0",
        revision: 2,
        publishedAt: "2026-12-06T01:00:00.000Z",
        checksumSha256: "abc123",
        component: canonical,
        assets: [],
      },
      assets: [],
    });

    expect(hydrated.libraryBinding?.remoteComponentId).toBe(canonical.id);
    expect(hydrated.libraryBinding?.lastPublishedVersion).toBe("1.0.0");
    expect(hydrated.libraryBinding?.lastPublishedRevision).toBe(2);
    expect(hydrated.libraryBinding?.lastSyncedStatus).toBe("published");
  });

  it("surfaces structured Zod server validation errors and blocks invalid local publish", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            code: "VALIDATION_ERROR",
            message: "Request validation failed.",
            details: [
              { path: ["mechanical", "massKg"], message: "Must be positive" },
            ],
          },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );

    const client = new HardwareLibraryClient({
      baseUrl: "http://127.0.0.1:4180",
      fetchImpl: mockFetch,
    });

    await expect(
      client.createDraft(
        toCanonicalLibraryPayload(createComponentProjectFromCategory("sensors"))
      )
    ).rejects.toMatchObject({
      name: "HardwareLibraryApiError",
      status: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: ["mechanical.massKg: Must be positive"],
    } satisfies Partial<HardwareLibraryApiError>);

    // Invalid local state must be blocked BEFORE network call
    useBuilderStore.getState().updateMassKg(0);
    expect(useBuilderStore.getState().validationReport.valid).toBe(false);
    const result = await useBuilderStore.getState().publishCurrentComponent();
    expect(result).toBeNull();
    expect(useBuilderStore.getState().publishError).toContain("not valid for publishing");
    expect(useBuilderStore.getState().publishFieldErrors[0]).toContain("massKg");
  });
});
