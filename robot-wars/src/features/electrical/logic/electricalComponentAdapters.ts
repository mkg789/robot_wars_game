import {
  buildBatteryElectricalSpecFromSpecs,
  buildControllerElectricalSpecFromSpecs,
  buildMotorElectricalSpecFromSpecs,
  buildSensorElectricalSpecFromSpecs,
  hardwareRegistry,
} from "../../../hardware";
import type { RobotPart } from "../../robot-builder/types/robot.types";
import type { ElectricalComponentSpec } from "../types/electrical.types";

interface CachedSpecEntry {
  readonly module: unknown;
  readonly spec: ElectricalComponentSpec | null;
}

const resolvedSpecCache = new WeakMap<RobotPart, CachedSpecEntry>();

function materializeTemplate(
  partId: string,
  template: Omit<ElectricalComponentSpec, "specId" | "partId">
): ElectricalComponentSpec {
  return {
    ...template,
    specId: `spec-${partId}`,
    partId,
  };
}

function resolveUncachedPartElectricalSpec(
  part: RobotPart,
  componentModule: ReturnType<typeof hardwareRegistry.resolveForPart>
): ElectricalComponentSpec | null {
  if (part.electricalSpec) {
    return part.electricalSpec;
  }

  const resolvedModule =
    componentModule ??
    (part.electricalCatalogueId
      ? hardwareRegistry.get(part.electricalCatalogueId)
      : undefined);

  if (resolvedModule?.logic.resolveElectricalSpec) {
    return resolvedModule.logic.resolveElectricalSpec(
      part,
      resolvedModule.specs
    );
  }

  switch (part.type) {
    case "Battery":
      return buildBatteryElectricalSpecFromSpecs(part, resolvedModule?.specs);
    case "Motor":
      return buildMotorElectricalSpecFromSpecs(part, resolvedModule?.specs);
    case "Controller":
      return buildControllerElectricalSpecFromSpecs(
        part,
        resolvedModule?.specs
      );
    case "Sensor":
      return buildSensorElectricalSpecFromSpecs(part, resolvedModule?.specs);
    default:
      return null;
  }
}

/**
 * Resolves a structured `ElectricalComponentSpec` from any RobotPart.
 * Explicit `part.electricalSpec` overrides take precedence; otherwise delegates to
 * the registered hardware component module's logic, with generic fallbacks for
 * unregistered custom/synthetic parts.
 */
export function resolvePartElectricalSpec(
  part: RobotPart
): ElectricalComponentSpec | null {
  const componentModule = hardwareRegistry.resolveForPart(part);
  const cached = resolvedSpecCache.get(part);
  if (cached && cached.module === componentModule) {
    return cached.spec;
  }

  const resolved = resolveUncachedPartElectricalSpec(part, componentModule);
  resolvedSpecCache.set(part, { module: componentModule, spec: resolved });
  return resolved;
}