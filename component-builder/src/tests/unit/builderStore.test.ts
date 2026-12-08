import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { HARDWARE_CATEGORIES } from "../../contracts";
import { createComponentProjectFromCategory } from "../../domain/templates";
import {
  MAX_UNDO_HISTORY,
  WORKSPACE_SECTIONS,
  useBuilderStore,
} from "../../state";
import { CategoryProfileEditor } from "../../ui/editors/CategoryProfileEditor";
import { ActiveSectionWorkbench } from "../../ui/workspace/ActiveSectionWorkbench";

function resetBuilderStore() {
  useBuilderStore.getState().loadCategoryTemplate("controllers");
  useBuilderStore.getState().setActiveSection("identity");
}

describe("Builder Zustand Store & Workspace Shell", () => {
  beforeEach(resetBuilderStore);

  it("initializes cleanly with no dirty flag and empty undo/redo stacks", () => {
    const state = useBuilderStore.getState();
    expect(state.isDirty).toBe(false);
    expect(state.past).toHaveLength(0);
    expect(state.future).toHaveLength(0);
    expect(state.activeSection).toBe("identity");
    expect(state.project.identity.category).toBe("controllers");
  });

  it("mutates identity, specifications, model, and logic slices while tracking undo/redo and dirty state", () => {
    const store = useBuilderStore.getState();

    store.updateIdentity({
      id: "custom-sensor-x1",
      name: "Custom Sensor X1",
    });
    store.addLegacyId("elec-custom-sensor-x1");
    store.updateDimensions({ length: 0.08, width: 0.04, height: 0.02 });
    store.updatePrimaryColor("#1d4ed8");
    store.setLogicConfig({ kind: "sensor-imu" });

    const afterMutations = useBuilderStore.getState();
    expect(afterMutations.isDirty).toBe(true);
    expect(afterMutations.past).toHaveLength(5);
    expect(afterMutations.future).toHaveLength(0);
    expect(afterMutations.project.identity.id).toBe("custom-sensor-x1");
    expect(afterMutations.project.identity.legacyIds).toEqual([
      "elec-custom-sensor-x1",
    ]);
    expect(afterMutations.project.specifications.dimensions.length).toBe(0.08);
    expect(afterMutations.project.specifications.geometry).toEqual({
      shape: "box",
      length: 0.08,
      width: 0.04,
      height: 0.02,
    });
    expect(afterMutations.project.model.primaryColor).toBe("#1d4ed8");
    expect(afterMutations.project.logic.config).toEqual({ kind: "sensor-imu" });

    // Undo twice -> reverts logic and color changes
    useBuilderStore.getState().undo();
    useBuilderStore.getState().undo();
    const afterUndo = useBuilderStore.getState();
    expect(afterUndo.past).toHaveLength(3);
    expect(afterUndo.future).toHaveLength(2);
    expect(afterUndo.project.model.primaryColor).toBe("#0f766e");
    expect(afterUndo.project.logic.config).toEqual({ kind: "controller" });

    // Redo once -> reapplies color change
    useBuilderStore.getState().redo();
    expect(useBuilderStore.getState().project.model.primaryColor).toBe(
      "#1d4ed8"
    );
    expect(useBuilderStore.getState().future).toHaveLength(1);

    // New mutation after undo clears redo history
    useBuilderStore.getState().updateMassKg(0.055);
    expect(useBuilderStore.getState().future).toHaveLength(0);
    expect(useBuilderStore.getState().project.specifications.massKg).toBe(0.055);

    // Mark clean clears dirty flag without wiping undo history
    useBuilderStore.getState().markSaved("2026-12-06T12:00:00.000Z");
    expect(useBuilderStore.getState().isDirty).toBe(false);
    expect(useBuilderStore.getState().lastSavedAt).toBe(
      "2026-12-06T12:00:00.000Z"
    );
  });

  it("caps undo history at MAX_UNDO_HISTORY and resets stacks when switching templates or loading drafts", () => {
    for (let i = 0; i < MAX_UNDO_HISTORY + 10; i++) {
      useBuilderStore.getState().updateMassKg(0.01 + i * 0.001);
    }
    expect(useBuilderStore.getState().past).toHaveLength(MAX_UNDO_HISTORY);

    useBuilderStore.getState().loadCategoryTemplate("batteries");
    expect(useBuilderStore.getState().project.identity.category).toBe(
      "batteries"
    );
    expect(useBuilderStore.getState().isDirty).toBe(false);
    expect(useBuilderStore.getState().past).toHaveLength(0);

    const savedDraft = createComponentProjectFromCategory("wheels", {
      projectId: "reopened-wheel",
    });
    useBuilderStore.getState().loadProjectDocument(savedDraft);
    expect(useBuilderStore.getState().project.projectId).toBe("reopened-wheel");
    expect(useBuilderStore.getState().isDirty).toBe(false);
  });

  it("supports asset & pin management and renders all six workspace navigation sections", () => {
    const store = useBuilderStore.getState();
    store.registerAssetEntry({
      assetId: "mesh-custom",
      fileName: "body.glb",
      kind: "mesh-gltf",
      mimeType: "model/gltf-binary",
      byteLength: 2048,
    });
    store.setImportedMeshAsset("mesh-custom");
    expect(useBuilderStore.getState().project.model.importedMeshAssetId).toBe(
      "mesh-custom"
    );

    store.removeAssetEntry("mesh-custom");
    expect(
      useBuilderStore.getState().project.model.importedMeshAssetId
    ).toBeUndefined();

    store.addElectricalPin({
      pinId: "sda",
      pinName: "SDA",
      pinNumber: 4,
      pinType: "signal",
      role: "signal-bidirectional",
      direction: "bidirectional",
      signalTypes: ["i2c"],
    });
    expect(
      useBuilderStore
        .getState()
        .project.specifications.pins.some((pin) => pin.pinId === "sda")
    ).toBe(true);

    store.removeElectricalPin("sda");
    expect(
      useBuilderStore
        .getState()
        .project.specifications.pins.some((pin) => pin.pinId === "sda")
    ).toBe(false);

    expect(WORKSPACE_SECTIONS.map((s) => s.id)).toEqual([
      "identity",
      "specifications",
      "designer3d",
      "logic",
      "validation",
      "publishing",
      "library",
    ]);

    for (const section of WORKSPACE_SECTIONS) {
      useBuilderStore.getState().setActiveSection(section.id);
      const markup = renderToStaticMarkup(
        createElement(ActiveSectionWorkbench)
      );
      expect(markup.length).toBeGreaterThan(20);
    }
  });

  it("supports connectors, mounting holes, live category profile seeding, and 8-category editors", () => {
    const store = useBuilderStore.getState();

    store.addConnector({
      connectorId: "jst-aux",
      label: "Aux JST",
      connectorType: "jst",
      pinCount: 3,
    });
    store.updateConnector("jst-aux", { pinCount: 4 });
    expect(
      useBuilderStore
        .getState()
        .project.specifications.connectors.find(
          (c) => c.connectorId === "jst-aux"
        )?.pinCount
    ).toBe(4);

    store.addMountingHole({
      holeId: "mh-aux",
      label: "Aux M3",
      diameterM: 0.0032,
      positionM: [0.01, 0.01],
    });
    expect(
      useBuilderStore
        .getState()
        .project.specifications.mountingHoles.some((h) => h.holeId === "mh-aux")
    ).toBe(true);

    store.undo();
    expect(
      useBuilderStore
        .getState()
        .project.specifications.mountingHoles.some((h) => h.holeId === "mh-aux")
    ).toBe(false);

    // Switching category via updateIdentity seeds matching profile cleanly
    useBuilderStore.getState().updateIdentity({ category: "motors" });
    expect(
      useBuilderStore.getState().project.specifications.motorProfile
    ).toBeDefined();

    for (const category of HARDWARE_CATEGORIES) {
      useBuilderStore.getState().loadCategoryTemplate(category);
      const profileMarkup = renderToStaticMarkup(
        createElement(CategoryProfileEditor)
      );
      expect(profileMarkup.length).toBeGreaterThan(30);
    }
  });
});
