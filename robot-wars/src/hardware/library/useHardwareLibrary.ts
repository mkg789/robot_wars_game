import { useEffect, useSyncExternalStore } from "react";
import {
  hardwareLibrarySync,
  type HardwareLibraryStatusSnapshot,
} from "./hardwareLibrarySync";

export function useHardwareLibraryStatus(): HardwareLibraryStatusSnapshot {
  return useSyncExternalStore(
    hardwareLibrarySync.subscribe,
    hardwareLibrarySync.getSnapshot,
    hardwareLibrarySync.getSnapshot
  );
}

export function refreshHardwareLibrary(): Promise<void> {
  return hardwareLibrarySync.refresh();
}

export function useHardwareLibraryLifecycle(enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    return hardwareLibrarySync.start();
  }, [enabled]);
}
