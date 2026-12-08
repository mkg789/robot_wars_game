import type { StoreApi } from "zustand";
import type { BuilderStoreState } from "../state/storeTypes";
import type { DraftStorageAdapter } from "./indexedDbAdapter";

export interface AutosaveHandle {
  flush: () => Promise<void>;
  stop: () => void;
}

export async function restoreLastActiveDraft(
  store: StoreApi<BuilderStoreState>,
  storage: DraftStorageAdapter
): Promise<boolean> {
  try {
    const drafts = await storage.listDrafts();
    store.getState().setDraftSummaries(drafts);

    const lastProjectId = await storage.getLastActiveProjectId();
    const targetId = lastProjectId ?? drafts[0]?.projectId ?? null;
    if (!targetId) {
      return false;
    }

    const restored = await storage.loadDraft(targetId);
    if (!restored) {
      return false;
    }

    store.getState().loadProjectDocument(restored);
    store.getState().setPersistenceStatus("saved");
    return true;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to restore draft.";
    store.getState().setPersistenceStatus("error", message);
    return false;
  }
}

export function startDraftAutosave(
  store: StoreApi<BuilderStoreState>,
  storage: DraftStorageAdapter,
  options?: { readonly debounceMs?: number }
): AutosaveHandle {
  const debounceMs = options?.debounceMs ?? 600;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const persistCurrent = async () => {
    if (stopped) return;
    const state = store.getState();
    if (!state.isDirty) return;

    state.setPersistenceStatus("saving");
    try {
      const summary = await storage.saveDraft(state.project);
      const drafts = await storage.listDrafts();
      store.getState().markSaved(summary.savedAt);
      store.getState().setDraftSummaries(drafts);
      store.getState().setPersistenceStatus("saved");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to autosave draft.";
      store.getState().setPersistenceStatus("error", message);
    }
  };

  const unsubscribe = store.subscribe((state, prevState) => {
    if (!state.isDirty) return;
    if (
      state.project === prevState.project &&
      state.isDirty === prevState.isDirty
    ) {
      return;
    }
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      void persistCurrent();
    }, debounceMs);
  });

  return {
    flush: async () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      await persistCurrent();
    },
    stop: () => {
      stopped = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      unsubscribe();
    },
  };
}
