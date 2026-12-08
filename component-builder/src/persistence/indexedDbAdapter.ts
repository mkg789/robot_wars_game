import type {
  ComponentProjectDocument,
  HardwareCategory,
} from "../contracts";

export interface StoredDraftSummary {
  readonly projectId: string;
  readonly id: string;
  readonly name: string;
  readonly category: HardwareCategory;
  readonly updatedAt: string;
  readonly savedAt: string;
}

export interface DraftRecord {
  readonly projectId: string;
  readonly document: ComponentProjectDocument;
  readonly savedAt: string;
}

export interface DraftStorageAdapter {
  saveDraft(doc: ComponentProjectDocument): Promise<StoredDraftSummary>;
  loadDraft(projectId: string): Promise<ComponentProjectDocument | null>;
  listDrafts(): Promise<readonly StoredDraftSummary[]>;
  deleteDraft(projectId: string): Promise<void>;
  getLastActiveProjectId(): Promise<string | null>;
  setLastActiveProjectId(projectId: string | null): Promise<void>;
}

const DB_NAME = "rw-component-builder";
const DB_VERSION = 1;
const DRAFTS_STORE = "drafts";
const META_STORE = "meta";
const LAST_ACTIVE_KEY = "lastActiveProjectId";

function toSummary(record: DraftRecord): StoredDraftSummary {
  const { document, savedAt } = record;
  return {
    projectId: document.projectId,
    id: document.identity.id,
    name: document.identity.name,
    category: document.identity.category,
    updatedAt: document.updatedAt,
    savedAt,
  };
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function openDatabase(idb: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = idb.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DRAFTS_STORE)) {
        const store = db.createObjectStore(DRAFTS_STORE, {
          keyPath: "projectId",
        });
        store.createIndex("savedAt", "savedAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Failed to open IndexedDB."));
  });
}

export function createIndexedDbDraftStorage(
  idb: IDBFactory
): DraftStorageAdapter {
  let dbPromise: Promise<IDBDatabase> | null = null;
  const getDb = () => {
    if (!dbPromise) {
      dbPromise = openDatabase(idb);
    }
    return dbPromise;
  };

  return {
    async saveDraft(doc) {
      const db = await getDb();
      const savedAt = new Date().toISOString();
      const record: DraftRecord = {
        projectId: doc.projectId,
        document: structuredClone(doc),
        savedAt,
      };
      const tx = db.transaction([DRAFTS_STORE, META_STORE], "readwrite");
      await Promise.all([
        requestToPromise(tx.objectStore(DRAFTS_STORE).put(record)),
        requestToPromise(
          tx
            .objectStore(META_STORE)
            .put({ key: LAST_ACTIVE_KEY, value: doc.projectId })
        ),
      ]);
      return toSummary(record);
    },

    async loadDraft(projectId) {
      const db = await getDb();
      const tx = db.transaction(DRAFTS_STORE, "readonly");
      const record = (await requestToPromise(
        tx.objectStore(DRAFTS_STORE).get(projectId)
      )) as DraftRecord | undefined;
      return record ? structuredClone(record.document) : null;
    },

    async listDrafts() {
      const db = await getDb();
      const tx = db.transaction(DRAFTS_STORE, "readonly");
      const records = (await requestToPromise(
        tx.objectStore(DRAFTS_STORE).getAll()
      )) as DraftRecord[];
      return records
        .map(toSummary)
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    },

    async deleteDraft(projectId) {
      const db = await getDb();
      const tx = db.transaction([DRAFTS_STORE, META_STORE], "readwrite");
      await requestToPromise(tx.objectStore(DRAFTS_STORE).delete(projectId));
      const meta = (await requestToPromise(
        tx.objectStore(META_STORE).get(LAST_ACTIVE_KEY)
      )) as { key: string; value: string | null } | undefined;
      if (meta?.value === projectId) {
        await requestToPromise(
          tx
            .objectStore(META_STORE)
            .put({ key: LAST_ACTIVE_KEY, value: null })
        );
      }
    },

    async getLastActiveProjectId() {
      const db = await getDb();
      const tx = db.transaction(META_STORE, "readonly");
      const row = (await requestToPromise(
        tx.objectStore(META_STORE).get(LAST_ACTIVE_KEY)
      )) as { key: string; value: string | null } | undefined;
      return row?.value ?? null;
    },

    async setLastActiveProjectId(projectId) {
      const db = await getDb();
      const tx = db.transaction(META_STORE, "readwrite");
      await requestToPromise(
        tx
          .objectStore(META_STORE)
          .put({ key: LAST_ACTIVE_KEY, value: projectId })
      );
    },
  };
}

export function createInMemoryDraftStorage(): DraftStorageAdapter {
  const drafts = new Map<string, DraftRecord>();
  let lastActiveProjectId: string | null = null;

  return {
    async saveDraft(doc) {
      const savedAt = new Date().toISOString();
      const record: DraftRecord = {
        projectId: doc.projectId,
        document: structuredClone(doc),
        savedAt,
      };
      drafts.set(doc.projectId, record);
      lastActiveProjectId = doc.projectId;
      return toSummary(record);
    },

    async loadDraft(projectId) {
      const record = drafts.get(projectId);
      return record ? structuredClone(record.document) : null;
    },

    async listDrafts() {
      return [...drafts.values()]
        .map(toSummary)
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    },

    async deleteDraft(projectId) {
      drafts.delete(projectId);
      if (lastActiveProjectId === projectId) {
        lastActiveProjectId = null;
      }
    },

    async getLastActiveProjectId() {
      return lastActiveProjectId;
    },

    async setLastActiveProjectId(projectId) {
      lastActiveProjectId = projectId;
    },
  };
}

export function createDefaultDraftStorage(): DraftStorageAdapter {
  if (typeof globalThis !== "undefined" && "indexedDB" in globalThis && globalThis.indexedDB) {
    return createIndexedDbDraftStorage(globalThis.indexedDB);
  }
  return createInMemoryDraftStorage();
}
