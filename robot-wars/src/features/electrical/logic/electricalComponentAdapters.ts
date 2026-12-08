import {
  buildBatteryElectricalSpecFromSpecs,
  buildControllerElectricalSpecFromSpecs,
  buildMotorElectricalSpecFromSpecs,
  buildSensorElectricalSpecFromSpecs,
  hardwareRegistry,
} from "../../../hardware";
import type { RobotPart } from "../../robot-builder/types/robot.types";
import type { ElectricalComponentSpec } from "../types/electrical.types";

/**
 * Resolves a structured `ElectricalComponentSpec` from any RobotPart.
 * Explicit `part.electricalSpec` overrides take precedence; otherwise delegates to
 * the registered hardware component module's logic, with generic fallbacks for
 * unregistered custom/synthetic parts.
 */
export function resolvePartElectricalSpec(
  part: RobotPart
): ElectricalComponentSpec | null {
  if (part.electricalSpec) {
    return part.electricalSpec;
  }

  const componentModule = hardwareRegistry.resolveForPart(part);
  if (componentModule?.logic.resolveElectricalSpec) {
    return componentModule.logic.resolveElectricalSpec(
      part,
      componentModule.specs
    );
  }

  switch (part.type) {
    case "Battery":
      return buildBatteryElectricalSpecFromSpecs(part, componentModule?.specs);
    case "Motor":
      return buildMotorElectricalSpecFromSpecs(part, componentModule?.specs);
    case "Controller":
      return buildControllerElectricalSpecFromSpecs(
        part,
        componentModule?.specs
      );
    case "Sensor":
      return buildSensorElectricalSpecFromSpecs(part, componentModule?.specs);
    default:
      return null;
  }
}
