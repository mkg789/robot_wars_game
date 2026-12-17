import type { MeshAssetInspection } from "../../robot-builder/types/foundation.types";
import { restoreMeshAssetRecord } from "../../robot-builder/logic/meshAssetRegistry";
import type { SerializedMeshAsset } from "../types/project.types";

const STL_IDB_NAME = "robot-wars-stl-assets";
const STL_IDB_VERSION = 1;
const STL_IDB_STORE = "assets";

interface StoredIndexedDbMeshAsset {
  readonly assetId: string;
  readonly fileName: string;
  readonly inspection: MeshAssetInspection;
  readonly centeredPositionsBuffer: ArrayBuffer;
  readonly normalsBuffer: ArrayBuffer;
  readonly updatedAtMs: number;
}

function decodeBase64ToFloat32(base64: string): Float32Array {
  const clean = base64.replace(/\s+/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Float32Array(bytes.buffer);
}

function getIndexedDbFactory(): IDBFactory | null {
  if (typeof window === "undefined") return null;
  try {
    return window.indexedDB ?? null;
  } catch {
    return null;
  }
}

function openAssetDb(): Promise<IDBDatabase | null> {
  const idb = getIndexedDbFactory();
  if (!idb) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = idb.open(STL_IDB_NAME, STL_IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STL_IDB_STORE)) {
          db.createObjectStore(STL_IDB_STORE, { keyPath: "assetId" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function toArrayBufferCopy(view: Float32Array): ArrayBuffer {
  const out = new Uint8Array(view.byteLength);
  out.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
  return out.buffer;
}

/**
 * Persists serialized STL geometry buffers into IndexedDB so autosave recovery
 * retains custom meshes even when localStorage falls back to a compact payload.
 */
export async function saveMeshAssetsToIndexedDb(
  assets: readonly SerializedMeshAsset[]
): Promise<boolean> {
  if (assets.length === 0) return true;
  const db = await openAssetDb();
  if (!db) return false;
  try {
    const records: StoredIndexedDbMeshAsset[] = [];
    const now = Date.now();
    for (const asset of assets) {
      const pos = decodeBase64ToFloat32(asset.centeredPositionsBase64);
      const norm = decodeBase64ToFloat32(asset.normalsBase64);
      records.push({
        assetId: asset.assetId,
        fileName: asset.fileName,
        inspection: structuredClone(asset.inspection),
        centeredPositionsBuffer: toArrayBufferCopy(pos),
        normalsBuffer: toArrayBufferCopy(norm),
        updatedAtMs: now,
      });
    }
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STL_IDB_STORE, "readwrite");
      const store = tx.objectStore(STL_IDB_STORE);
      for (const rec of records) {
        store.put(rec);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
  } catch {
    return false;
  } finally {
    db.close();
  }
}

/**
 * Rehydrates missing STL geometry buffers from IndexedDB into meshAssetRegistry.
 * Returns the subset of assetIds successfully restored.
 */
export async function rehydrateMeshAssetsFromIndexedDb(
  assetIds: readonly string[]
): Promise<string[]> {
  if (assetIds.length === 0) return [];
  const db = await openAssetDb();
  if (!db) return [];
  const restored: string[] = [];
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STL_IDB_STORE, "readonly");
      const store = tx.objectStore(STL_IDB_STORE);
      for (const assetId of assetIds) {
        const req = store.get(assetId);
        req.onsuccess = () => {
          const entry = req.result as StoredIndexedDbMeshAsset | undefined;
          if (
            entry &&
            entry.centeredPositionsBuffer instanceof ArrayBuffer &&
            entry.normalsBuffer instanceof ArrayBuffer &&
            entry.inspection
          ) {
            const centeredPositions = new Float32Array(
              entry.centeredPositionsBuffer
            );
            const normals = new Float32Array(entry.normalsBuffer);
            if (
              centeredPositions.length > 0 &&
              centeredPositions.length === normals.length
            ) {
              restoreMeshAssetRecord({
                assetId: entry.assetId,
                centeredPositions,
                normals,
                inspection: structuredClone(entry.inspection),
              });
              restored.push(entry.assetId);
            }
          }
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore IndexedDB read errors gracefully
  } finally {
    db.close();
  }
  return restored;
}

export async function clearIndexedDbMeshAssets(): Promise<void> {
  const db = await openAssetDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STL_IDB_STORE, "readwrite");
      tx.objectStore(STL_IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore IndexedDB clear errors
  } finally {
    db.close();
  }
}
