import { beforeEach, describe, expect, it } from "vitest";
import { createComponentProjectFromCategory } from "../../domain/templates";
import {
  createInMemoryDraftStorage,
  restoreLastActiveDraft,
  startDraftAutosave,
} from "../../persistence";
import { useBuilderStore } from "../../state";

describe("Draft Persistence & Autosave Controller", () => {
  beforeEach(() => {
    useBuilderStore.getState().loadCategoryTemplate("controllers");
  });

  it("autosaves dirty changes and preserves undo/redo history while resetting dirty state", async () => {
    const storage = createInMemoryDraftStorage();
    const autosave = startDraftAutosave(useBuilderStore, storage, {
      debounceMs: 25,
    });

    try {
      useBuilderStore.getState().updateIdentity({
        id: "persisted-sensor-module",
        name: "Persisted Sensor Module",
      });
      useBuilderStore.getState().updateMassKg(0.042);

      expect(useBuilderStore.getState().isDirty).toBe(true);
      expect(useBuilderStore.getState().past).toHaveLength(2);

      await autosave.flush();

      expect(useBuilderStore.getState().isDirty).toBe(false);
      expect(useBuilderStore.getState().persistenceStatus).toBe("saved");
      // Undo stack stays intact after autosave!
      expect(useBuilderStore.getState().past).toHaveLength(2);

      const drafts = await storage.listDrafts();
      expect(drafts).toHaveLength(1);
      expect(drafts[0].id).toBe("persisted-sensor-module");
      expect(drafts[0].name).toBe("Persisted Sensor Module");
    } finally {
      autosave.stop();
    }
  });

  it("restores the last active saved draft on startup", async () => {
    const storage = createInMemoryDraftStorage();
    const savedDoc = createComponentProjectFromCategory("batteries", {
      projectId: "draft-battery-restore",
      nowIso: "2026-12-06T10:00:00.000Z",
    });
    const modifiedSavedDoc = {
      ...savedDoc,
      identity: {
        ...savedDoc.identity,
        id: "restored-4s-lipo",
        name: "Restored 4S LiPo",
      },
    };
    await storage.saveDraft(modifiedSavedDoc);

    // Current store is still default controller before restore
    expect(useBuilderStore.getState().project.identity.category).toBe(
      "controllers"
    );

    const restored = await restoreLastActiveDraft(useBuilderStore, storage);
    expect(restored).toBe(true);
    expect(useBuilderStore.getState().project.projectId).toBe(
      "draft-battery-restore"
    );
    expect(useBuilderStore.getState().project.identity.id).toBe(
      "restored-4s-lipo"
    );
    expect(useBuilderStore.getState().isDirty).toBe(false);
    expect(useBuilderStore.getState().persistenceStatus).toBe("saved");
  });
});
