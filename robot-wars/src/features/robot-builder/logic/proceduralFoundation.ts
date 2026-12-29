import type {
  ProceduralArchitectureSpec,
  ProceduralFoundationAssemblyResult,
} from "../../../hardware/contracts/foundation.contracts";
import {
  getFoundationModule,
  getProceduralArchitectureSpecs,
  listFoundationModules,
} from "../../../hardware/registry/foundationRegistry";
import {
  validateRoverProceduralConfig,
  type ProceduralValidationResult,
} from "../../../hardware/shared/roverFoundationBuilder";
import { resolveFoundationRideHeightM } from "./geometryAdapters";
import { getFoundationMountingInterfaces } from "./mountingInterfaces";
import { RAIL_PROFILE_OPTION_LABELS } from "./structuralMaterialsProfiles";
import type {
  AttachmentInterface,
  FoundationConfig,
  ProceduralFoundationArchitectureId,
  ProceduralFoundationConfig,
  RobotPart,
} from "../types/robot.types";

export type ProceduralArchitectureDefinition = ProceduralArchitectureSpec;
export type { ProceduralValidationResult };
export type ProceduralMemberGenerationResult = ProceduralFoundationAssemblyResult;

export const PROCEDURAL_ARCHITECTURES: readonly ProceduralArchitectureDefinition[] =
  getProceduralArchitectureSpecs();

export const RAIL_PROFILE_LABELS = RAIL_PROFILE_OPTION_LABELS;

export function createDefaultProceduralFoundationConfig(
  architecture: ProceduralFoundationArchitectureId = "perimeter-frame",
  dims?: { length?: number; width?: number; height?: number }
): ProceduralFoundationConfig {
  const mod = getFoundationModule(architecture) ?? listFoundationModules()[0];
  return mod.createDefaultConfig(dims);
}

export function validateProceduralFoundationConfig(
  cfg: ProceduralFoundationConfig
): ProceduralValidationResult {
  return validateRoverProceduralConfig(cfg);
}

/**
 * Deterministically builds a modular procedural foundation anchored on `"foundation-chassis"`,
 * delegating to the registered foundation module for the active architecture.
 */
export function generateProceduralFoundationAssembly(
  foundation: FoundationConfig
): ProceduralMemberGenerationResult {
  const arch = foundation.procedural?.architecture ?? "perimeter-frame";
  const mod = getFoundationModule(arch) ?? listFoundationModules()[0];
  return mod.buildAssembly(foundation);
}

export function getProceduralMemberInterfaces(
  foundation: FoundationConfig,
  memberParts: readonly RobotPart[]
): AttachmentInterface[] {
  const baseInterfaces = getFoundationMountingInterfaces(foundation);
  const rootY =
    resolveFoundationRideHeightM(foundation) + foundation.height * 0.5;
  const extras: AttachmentInterface[] = [];

  for (const member of memberParts) {
    if (!member.foundationMemberRole) continue;
    if (member.foundationMemberRole === "crossmember") {
      extras.push({
        id: `${member.id}-top`,
        label: `${member.name} Top Face`,
        kind: "rail-slot",
        position: [
          member.position[0],
          member.position[1] - rootY + member.size[1] * 0.5,
          member.position[2],
        ],
        rotation: [0, 0, 0],
        compatibleWith: [
          "rail-slot",
          "bracket-face",
          "plate-mount",
          "generic-structural",
          "motor-mount",
        ],
        compatibilityStatus: "compatible",
        dimensionConstraint: {
          maxLengthM: member.size[0] * 1.4,
          maxWidthM: member.size[2],
          maxPayloadKg: 8,
        },
        provenance: {
          method: "estimated",
          basis: "Procedural crossmember top interface",
        },
      });
    }
  }

  return [...baseInterfaces, ...extras];
}
