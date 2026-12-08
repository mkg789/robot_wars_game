import { create } from "zustand";
import { createComponentProjectFromCategory } from "../domain/templates";
import { createIdentitySlice } from "./identitySlice";
import { createLibrarySlice } from "./librarySlice";
import { createLogicSlice } from "./logicSlice";
import { createModelSlice } from "./modelSlice";
import { createSpecsSlice } from "./specsSlice";
import {
  withComputedValidation,
  type BuilderSliceCreator,
  type BuilderStoreState,
  type WorkspaceSlice,
} from "./storeTypes";

const initialValidated = withComputedValidation(
  createComponentProjectFromCategory("controllers")
);

const createWorkspaceSlice: BuilderSliceCreator<WorkspaceSlice> = (set) => ({
  project: initialValidated.project,
  validationReport: initialValidated.validationReport,
  activeSection: "identity",
  past: [],
  future: [],
  isDirty: false,
  lastSavedAt: null,
  persistenceStatus: "idle",
  persistenceError: null,
  draftSummaries: [],

  setActiveSection: (activeSection) => set({ activeSection }),

  loadCategoryTemplate: (category) => {
    const validated = withComputedValidation(
      createComponentProjectFromCategory(category)
    );
    set({
      project: validated.project,
      validationReport: validated.validationReport,
      past: [],
      future: [],
      isDirty: false,
      lastSavedAt: null,
      persistenceStatus: "idle",
      persistenceError: null,
    });
  },

  loadProjectDocument: (doc) => {
    const validated = withComputedValidation(structuredClone(doc));
    set({
      project: validated.project,
      validationReport: validated.validationReport,
      past: [],
      future: [],
      isDirty: false,
      lastSavedAt: doc.updatedAt,
      persistenceStatus: "saved",
      persistenceError: null,
    });
  },

  markSaved: (savedAtIso) =>
    set({
      isDirty: false,
      lastSavedAt: savedAtIso ?? new Date().toISOString(),
    }),

  setPersistenceStatus: (persistenceStatus, persistenceError = null) =>
    set({ persistenceStatus, persistenceError }),

  setDraftSummaries: (draftSummaries) => set({ draftSummaries }),

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const nextPast = state.past.slice(0, -1);
      const { project, validationReport } = withComputedValidation(previous);
      return {
        project,
        validationReport,
        past: nextPast,
        future: [state.project, ...state.future],
        isDirty: true,
      };
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;
      const [next, ...restFuture] = state.future;
      const { project, validationReport } = withComputedValidation(next);
      return {
        project,
        validationReport,
        past: [...state.past, state.project],
        future: restFuture,
        isDirty: true,
      };
    }),
});

export const useBuilderStore = create<BuilderStoreState>()((set, get, api) => ({
  ...createWorkspaceSlice(set, get, api),
  ...createIdentitySlice(set, get, api),
  ...createSpecsSlice(set, get, api),
  ...createModelSlice(set, get, api),
  ...createLogicSlice(set, get, api),
  ...createLibrarySlice(set, get, api),
}));
