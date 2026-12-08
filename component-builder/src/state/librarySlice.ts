import type {
  ComponentLibraryBinding,
  LibraryComponentDetail,
  LibraryPublishedSnapshot,
} from "../contracts";
import {
  fromLibraryComponentDetail,
  toCanonicalLibraryPayload,
  toUpdateLibraryPayload,
} from "../domain/serialization";
import {
  HardwareLibraryApiError,
  createHardwareLibraryClient,
  normalizeBaseUrl,
} from "../services";
import {
  withComputedValidation,
  type BuilderSliceCreator,
  type LibrarySlice,
} from "./storeTypes";

function extractLibraryError(error: unknown): {
  readonly message: string;
  readonly fieldErrors: readonly string[];
  readonly isNetworkError: boolean;
} {
  if (error instanceof HardwareLibraryApiError) {
    return {
      message: error.message,
      fieldErrors: error.fieldErrors,
      isNetworkError: error.status === 0,
    };
  }
  return {
    message:
      error instanceof Error
        ? error.message
        : "Unexpected Hardware Library request failure.",
    fieldErrors: [],
    isNetworkError: false,
  };
}

export const createLibrarySlice: BuilderSliceCreator<LibrarySlice> = (
  set,
  get
) => ({
  libraryBaseUrl: createHardwareLibraryClient().getBaseUrl(),
  connectionStatus: "unknown",
  connectionError: null,
  libraryFilter: {
    category: "all",
    status: "published",
    q: "",
    page: 1,
  },
  libraryItems: [],
  libraryTotal: 0,
  libraryPage: 1,
  libraryTotalPages: 1,
  libraryLoading: false,
  libraryError: null,
  selectedLibraryDetail: null,
  selectedLibraryVersions: [],
  libraryDetailLoading: false,
  savingLibraryDraft: false,
  publishBusy: false,
  publishError: null,
  publishFieldErrors: [],
  lastPublishedSnapshot: null,

  setLibraryBaseUrl: (baseUrl) =>
    set({
      libraryBaseUrl: normalizeBaseUrl(baseUrl),
      connectionStatus: "unknown",
      connectionError: null,
    }),

  setLibraryFilter: (patch) =>
    set((state) => ({
      libraryFilter: {
        ...state.libraryFilter,
        ...patch,
      },
    })),

  clearPublishFeedback: () =>
    set({
      publishError: null,
      publishFieldErrors: [],
    }),

  checkLibraryConnection: async () => {
    set({ connectionStatus: "checking", connectionError: null });
    const client = createHardwareLibraryClient(get().libraryBaseUrl);
    try {
      await client.checkHealth();
      set({ connectionStatus: "connected", connectionError: null });
      return true;
    } catch (error) {
      const info = extractLibraryError(error);
      set({
        connectionStatus: "error",
        connectionError: info.message,
      });
      return false;
    }
  },

  fetchLibraryComponents: async (overrides) => {
    const currentFilter = get().libraryFilter;
    const mergedFilter = { ...currentFilter, ...overrides };
    set({
      libraryFilter: mergedFilter,
      libraryLoading: true,
      libraryError: null,
    });

    const client = createHardwareLibraryClient(get().libraryBaseUrl);
    try {
      const result = await client.listComponents({
        page: mergedFilter.page,
        limit: 15,
        category: mergedFilter.category,
        status: mergedFilter.status,
        q: mergedFilter.q,
      });
      set({
        libraryItems: result.items,
        libraryTotal: result.total,
        libraryPage: result.page,
        libraryTotalPages: result.totalPages,
        libraryLoading: false,
        connectionStatus: "connected",
        connectionError: null,
      });
    } catch (error) {
      const info = extractLibraryError(error);
      set({
        libraryLoading: false,
        libraryError: info.message,
        ...(info.isNetworkError
          ? { connectionStatus: "error", connectionError: info.message }
          : {}),
      });
    }
  },

  inspectLibraryComponent: async (id, version) => {
    set({ libraryDetailLoading: true, libraryError: null });
    const client = createHardwareLibraryClient(get().libraryBaseUrl);
    try {
      const [detail, versionsResp] = await Promise.all([
        client.getComponent(id, version),
        client.listVersions(id),
      ]);
      set({
        selectedLibraryDetail: detail,
        selectedLibraryVersions: versionsResp.versions,
        libraryDetailLoading: false,
        connectionStatus: "connected",
      });
    } catch (error) {
      const info = extractLibraryError(error);
      set({
        libraryDetailLoading: false,
        libraryError: info.message,
        ...(info.isNetworkError
          ? { connectionStatus: "error", connectionError: info.message }
          : {}),
      });
    }
  },

  openLibraryComponentInEditor: async (id, version) => {
    set({ libraryDetailLoading: true, libraryError: null });
    const baseUrl = get().libraryBaseUrl;
    const client = createHardwareLibraryClient(baseUrl);
    try {
      const [detail, versionsResp] = await Promise.all([
        client.getComponent(id, version),
        client.listVersions(id),
      ]);
      const doc = fromLibraryComponentDetail(detail, {
        libraryBaseUrl: baseUrl,
        sourceMode: version || detail.published ? "published" : "draft",
      });
      get().loadProjectDocument(doc);
      set({
        selectedLibraryDetail: detail,
        selectedLibraryVersions: versionsResp.versions,
        libraryDetailLoading: false,
        activeSection: "identity",
        connectionStatus: "connected",
        publishError: null,
        publishFieldErrors: [],
        lastPublishedSnapshot: detail.published,
      });
      return true;
    } catch (error) {
      const info = extractLibraryError(error);
      set({
        libraryDetailLoading: false,
        libraryError: info.message,
      });
      return false;
    }
  },

  saveDraftToLibrary: async () => {
    const state = get();
    const payload = toCanonicalLibraryPayload(state.project);
    const client = createHardwareLibraryClient(state.libraryBaseUrl);
    set({
      savingLibraryDraft: true,
      publishError: null,
      publishFieldErrors: [],
    });

    try {
      const existingRemoteId = state.project.libraryBinding?.remoteComponentId;
      let savedDetail: LibraryComponentDetail;

      if (existingRemoteId && existingRemoteId === payload.id) {
        savedDetail = await client.updateDraft(
          existingRemoteId,
          toUpdateLibraryPayload(state.project)
        );
      } else {
        try {
          savedDetail = await client.createDraft(payload);
        } catch (err) {
          if (
            err instanceof HardwareLibraryApiError &&
            err.status === 409 &&
            err.code === "COMPONENT_EXISTS"
          ) {
            savedDetail = await client.updateDraft(
              payload.id,
              toUpdateLibraryPayload(state.project)
            );
          } else {
            throw err;
          }
        }
      }

      const binding: ComponentLibraryBinding = {
        libraryBaseUrl: state.libraryBaseUrl,
        remoteComponentId: savedDetail.id,
        lastSyncedStatus: savedDetail.status,
        lastPublishedVersion: savedDetail.latestPublishedVersion,
        lastPublishedRevision: savedDetail.latestPublishedRevision,
        lastSyncedAt: new Date().toISOString(),
      };

      const { project: nextProject, validationReport } = withComputedValidation({
        ...get().project,
        libraryBinding: binding,
      });

      set({
        project: nextProject,
        validationReport,
        isDirty: true,
        savingLibraryDraft: false,
        connectionStatus: "connected",
        connectionError: null,
        selectedLibraryDetail: savedDetail,
      });

      return savedDetail;
    } catch (error) {
      const info = extractLibraryError(error);
      set({
        savingLibraryDraft: false,
        publishError: info.message,
        publishFieldErrors: info.fieldErrors,
        ...(info.isNetworkError
          ? { connectionStatus: "error", connectionError: info.message }
          : {}),
      });
      return null;
    }
  },

  publishCurrentComponent: async (options) => {
    const { validationReport } = get();

    if (!validationReport.valid) {
      set({
        publishError: `Component is not valid for publishing (${validationReport.errorCount} validation error${validationReport.errorCount === 1 ? "" : "s"}). Fix errors in Validation before publishing.`,
        publishFieldErrors: validationReport.issues
          .filter((i) => i.severity === "error")
          .map((i) => `${i.fieldPath}: ${i.message}`),
      });
      return null;
    }

    set({
      publishBusy: true,
      publishError: null,
      publishFieldErrors: [],
    });

    const syncedDetail = await get().saveDraftToLibrary();
    if (!syncedDetail) {
      set({ publishBusy: false });
      return null;
    }

    const client = createHardwareLibraryClient(get().libraryBaseUrl);
    try {
      const published: LibraryPublishedSnapshot = await client.publishComponent(
        syncedDetail.id,
        {
          version: get().project.identity.version.trim(),
          releaseNotes: options?.releaseNotes?.trim() || undefined,
        }
      );

      const binding: ComponentLibraryBinding = {
        libraryBaseUrl: get().libraryBaseUrl,
        remoteComponentId: published.componentId,
        lastSyncedStatus: "published",
        lastPublishedVersion: published.version,
        lastPublishedRevision: published.revision,
        lastSyncedAt: published.publishedAt,
      };

      const { project: nextProject, validationReport: nextReport } =
        withComputedValidation({
          ...get().project,
          libraryBinding: binding,
        });

      set({
        project: nextProject,
        validationReport: nextReport,
        isDirty: true,
        publishBusy: false,
        connectionStatus: "connected",
        connectionError: null,
        lastPublishedSnapshot: published,
      });

      return published;
    } catch (error) {
      const info = extractLibraryError(error);
      set({
        publishBusy: false,
        publishError: info.message,
        publishFieldErrors: info.fieldErrors,
        ...(info.isNetworkError
          ? { connectionStatus: "error", connectionError: info.message }
          : {}),
      });
      return null;
    }
  },
});
