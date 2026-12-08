import { describe, expect, it } from "vitest";
import {
  COMPONENT_BUILDER_CONTRACT_VERSION,
  PROJECT_DOCUMENT_VERSION,
  RWCOMP_SCHEMA_VERSION,
  deriveHardwareComponentSpecs,
  toComponentPackageBundle,
} from "../../contracts";
import { createComponentProjectFromCategory } from "../../domain/templates";

describe("Component Package Schema & Contracts", () => {
  it("exposes explicit schema and contract version constants", () => {
    expect(RWCOMP_SCHEMA_VERSION).toBe("1.0.0");
    expect(PROJECT_DOCUMENT_VERSION).toBe("1.0.0");
    expect(COMPONENT_BUILDER_CONTRACT_VERSION).toBe("2.0.0");
  });

  it("projects a procedural ComponentProjectDocument to a valid .rwcomp bundle", () => {
    const doc = createComponentProjectFromCategory("sensors", {
      projectId: "test-proj-sensor",
      nowIso: "2026-12-06T00:00:00.000Z",
    });

    const bundle = toComponentPackageBundle(doc);
    expect(bundle.manifest.schemaVersion).toBe("1.0.0");
    expect(bundle.manifest.packageType).toBe("robot-wars-component");
    expect(bundle.manifest.id).toBe(doc.identity.id);
    expect(bundle.manifest.category).toBe("sensors");
    expect(bundle.manifest.specsRef).toBe("specs.json");
    expect(bundle.manifest.logicRef).toBe("logic.json");
    expect(bundle.manifest.graphics.modelKind).toBe("procedural");
    expect(bundle.manifest.graphics.modelRef).toBe("model.json");
    expect(bundle.manifest.graphics.meshFile).toBeUndefined();
    expect(bundle.manifest.compatibility.minRobotWarsContractVersion).toBe(
      "2.0.0"
    );

    expect(bundle.model).toBeDefined();
    expect(bundle.model?.primitives).toHaveLength(1);
    expect(bundle.logic.kind).toBe("sensor-distance");

    const specs = deriveHardwareComponentSpecs(doc);
    expect(specs.id).toBe(doc.identity.id);
    expect(specs.electricalSummary?.componentType).toBe("sensor");
    expect(specs.electricalSummary?.pins.length).toBeGreaterThan(0);
  });

  it("projects an imported STL/GLTF model document with asset references", () => {
    const base = createComponentProjectFromCategory("controllers");
    const stlDoc = {
      ...base,
      identity: {
        ...base.identity,
        id: "custom-board-mesh",
        legacyIds: ["elec-custom-board-mesh"],
      },
      model: {
        ...base.model,
        modelKind: "stl" as const,
        importedMeshAssetId: "mesh-1",
        meshUnit: "mm" as const,
        assets: [
          {
            assetId: "mesh-1",
            fileName: "board.stl",
            kind: "mesh-stl" as const,
            mimeType: "model/stl",
            byteLength: 4096,
          },
          {
            assetId: "tex-1",
            fileName: "silkscreen.png",
            kind: "texture" as const,
            mimeType: "image/png",
            byteLength: 1024,
          },
        ],
      },
    };

    const bundle = toComponentPackageBundle(stlDoc);
    expect(bundle.manifest.legacyIds).toEqual(["elec-custom-board-mesh"]);
    expect(bundle.manifest.graphics.modelKind).toBe("stl");
    expect(bundle.manifest.graphics.modelRef).toBeUndefined();
    expect(bundle.manifest.graphics.meshFile).toBe("assets/board.stl");
    expect(bundle.manifest.graphics.meshUnit).toBe("mm");
    expect(bundle.manifest.graphics.textureFiles).toEqual([
      "assets/silkscreen.png",
    ]);
    expect(bundle.model).toBeUndefined();
  });
});
