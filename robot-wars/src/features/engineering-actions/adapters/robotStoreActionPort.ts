import { useRobotStore } from "../../../store/robotStore";
import { structuralCatalogue } from "../../robot-builder/data/structuralCatalogue";
import {
  prepareStructuralPartReplacement,
  type MotorCatalogueId,
  type StructuralCatalogueId,
} from "../../robot-builder/mechanicalApi";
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

    replaceStructuralPart(
      partId: string,
      structuralId: string
    ): EngineeringActionApplyOutcome {
      const state = storeRef.getState();
      const target = state.parts.find((part) => part.id === partId);
      if (!target) {
        return {
          success: false,
          error: `Part "${partId}" was not found in store state.`,
        };
      }
      if (partId === "foundation-chassis" || partId.startsWith("foundation-")) {
        return {
          success: false,
          error: "Structural foundation components cannot be replaced by quick actions.",
        };
      }
      if (
        target.type === "Motor" ||
        target.type === "Wheel" ||
        target.type === "Battery" ||
        target.type === "Controller"
      ) {
        return {
          success: false,
          error: `"${target.name}" (${target.type}) cannot be replaced as a structural component.`,
        };
      }
      const definition = structuralCatalogue.find(
        (item) => item.id === structuralId
      );
      if (!definition) {
        return {
          success: false,
          error: `Structural catalogue item "${structuralId}" was not found.`,
        };
      }
      const plan = prepareStructuralPartReplacement({
        originalPart: target,
        definition,
        parts: state.parts,
        connections: state.connections,
        foundation: state.foundation,
      });
      if (!plan.parentCompatible) {
        return {
          success: false,
          error:
            plan.parentIssue ??
            `Replacing "${target.name}" with "${definition.name}" violates parent mounting interface compatibility.`,
        };
      }
      if (plan.replacementImpact.brokenCount > 0) {
        return {
          success: false,
          error: `Replacing "${target.name}" with "${definition.name}" would break ${plan.replacementImpact.brokenCount} child attachment(s).`,
        };
      }
      const ok = state.replaceStructuralPart(
        partId,
        structuralId as StructuralCatalogueId
      );
      if (!ok) {
        return {
          success: false,
          error: `Structural replacement of "${target.name}" with "${definition.name}" was rejected.`,
        };
      }
      return { success: true };
    },

    replaceDrivetrainMotors(
      motorIds: readonly string[],
      motorCatalogueId: string
    ): EngineeringActionApplyOutcome {
      const state = storeRef.getState();
      const ok = state.replaceDrivetrainMotors(
        motorIds,
        motorCatalogueId as MotorCatalogueId
      );
      if (!ok) {
        return {
          success: false,
          error: "The symmetric drivetrain motor replacement was rejected by mounting, wheel compatibility, or electrical wiring guards.",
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
