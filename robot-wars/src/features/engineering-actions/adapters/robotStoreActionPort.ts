import { useRobotStore } from "../../../store/robotStore";
import type {
  EngineeringActionApplyOutcome,
  EngineeringActionContext,
  EngineeringActionMutationPort,
} from "../types/engineeringActions.types";

/**
 * Adapter bridging Engineering Actions to the canonical Zustand robot store
 * so UI components never invoke store mutation methods directly.
 *
 * Undo/redo coherence:
 * Each store mutator (`updatePartTransform`, `replaceElectricalComponent`) runs
 * inside a single atomic Zustand `set(...)` call, capturing one snapshot into
 * `historyPast` and clearing `historyFuture` cleanly.
 */
export function createRobotStoreActionPort(
  storeRef: typeof useRobotStore = useRobotStore
): EngineeringActionMutationPort {
  return {
    getContext(): EngineeringActionContext {
      const state = storeRef.getState();
      return {
        parts: state.parts,
        connections: state.connections,
        electricalConnections: state.electricalConnections,
        foundation: state.foundation,
        drivetrain: state.drivetrain,
        visualProgram: state.visualProgram,
        selectedArenaId: state.selectedArenaId,
        stage: state.stage,
        projectRevision: state.projectRevision,
      };
    },

    updatePartTransform(
      partId: string,
      position: [number, number, number],
      rotation: [number, number, number],
      size?: [number, number, number]
    ): EngineeringActionApplyOutcome {
      const state = storeRef.getState();
      const target = state.parts.find((p) => p.id === partId);
      if (!target) {
        return {
          success: false,
          error: `Part "${partId}" was not found in store state.`,
        };
      }

      if (partId === "foundation-chassis" || partId.startsWith("foundation-")) {
        return {
          success: false,
          error: "Structural foundation components cannot be moved via quick actions.",
        };
      }

      state.updatePartTransform(partId, position, rotation, size);
      return { success: true };
    },

    attachPart(
      childId: string,
      parentId: string,
      parentInterfaceId?: string,
      childInterfaceId?: string
    ): EngineeringActionApplyOutcome {
      const state = storeRef.getState();
      if (childId === "foundation-chassis" || childId.startsWith("foundation-")) {
        return {
          success: false,
          error: "Structural foundation components cannot be attached as children.",
        };
      }
      const ok = state.attachPart(
        childId,
        parentId,
        parentInterfaceId,
        childInterfaceId
      );
      if (!ok) {
        return {
          success: false,
          error: `Failed to attach component "${childId}" to "${parentId}".`,
        };
      }
      return { success: true };
    },

    replaceElectricalComponent(
      partId: string,
      catalogueId: string
    ): EngineeringActionApplyOutcome {
      const state = storeRef.getState();
      const target = state.parts.find((p) => p.id === partId);
      if (!target) {
        return {
          success: false,
          error: `Component "${partId}" was not found in store state.`,
        };
      }

      const ok = state.replaceElectricalComponent(partId, catalogueId);
      if (!ok) {
        return {
          success: false,
          error: `Failed to replace "${target.name}" with electrical catalogue item "${catalogueId}".`,
        };
      }
      return { success: true };
    },

    applyElectricalTransaction(transaction): EngineeringActionApplyOutcome {
      const state = storeRef.getState();
      const ok = state.applyElectricalTransaction(transaction);
      if (!ok) {
        return {
          success: false,
          error: "Failed to apply atomic electrical component/wiring update.",
        };
      }
      return { success: true };
    },
  };
}
