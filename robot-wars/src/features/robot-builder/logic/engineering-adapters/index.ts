import type { HardwareComponentModule } from "../../../../hardware";
import { hardwareRegistry } from "../../../../hardware";
import type {
  BatteryDefinition,
  ComponentEngineeringSpec,
  ConnectivityModuleDefinition,
  ControllerDefinition,
  EngineeringComponentCategory,
  FoundationModel,
  MotorDefinition,
  MotorDriverDefinition,
  PowerModuleDefinition,
  RobotPart,
  SensorDefinition,
  StructuralDefinition,
  WheelDefinition,
} from "../../types/robot.types";
import {
  resolveCommunicationModuleEngineeringSpec,
  resolveControllerEngineeringSpec,
  resolveMotorDriverEngineeringSpec,
} from "./electronics";
import {
  resolveBatteryEngineeringSpec,
  resolvePowerModuleEngineeringSpec,
} from "./power";
import {
  resolveMotorEngineeringSpec,
  resolveWheelEngineeringSpec,
} from "./propulsion";
import { resolveSensorEngineeringSpec } from "./sensors";
import { resolveStructuralEngineeringSpec } from "./structural";

export {
  resolveMotorEngineeringSpec,
  resolveWheelEngineeringSpec,
} from "./propulsion";
export {
  resolveBatteryEngineeringSpec,
  resolvePowerModuleEngineeringSpec,
} from "./power";
export {
  resolveControllerEngineeringSpec,
  resolveMotorDriverEngineeringSpec,
  resolveCommunicationModuleEngineeringSpec,
} from "./electronics";
export { resolveSensorEngineeringSpec } from "./sensors";
export { resolveStructuralEngineeringSpec } from "./structural";

export type EngineeringCatalogueItemInput =
  | MotorDefinition
  | WheelDefinition
  | BatteryDefinition
  | ControllerDefinition
  | FoundationModel
  | StructuralDefinition
  | SensorDefinition
  | MotorDriverDefinition
  | PowerModuleDefinition
  | ConnectivityModuleDefinition;

function mapHardwareModuleToEngineeringCategory(
  mod: HardwareComponentModule | undefined
): EngineeringComponentCategory | undefined {
  if (!mod) return undefined;
  switch (mod.category) {
    case "controllers":
      return "controller";
    case "sensors":
      return "sensor";
    case "motors":
      return "motor";
    case "wheels":
      return "wheel";
    case "batteries":
      return mod.specs.powerModuleProfile ? "power-module" : "battery";
    case "motor-drivers":
      return "motor-driver";
    case "communication-modules":
      return "communication-module";
    case "structural-components":
      return "structural";
    default:
      return undefined;
  }
}

function mapPartTypeToCategory(
  part: RobotPart
): EngineeringComponentCategory | undefined {
  switch (part.type) {
    case "Motor":
      return "motor";
    case "Wheel":
      return "wheel";
    case "Battery":
      return "battery";
    case "Controller":
      return "controller";
    case "Sensor":
      return "sensor";
    case "Motor Driver":
      return "motor-driver";
    case "Power Module":
      return "power-module";
    case "Communication Module":
      return "communication-module";
    case "Armor Plate":
    case "Front Bumper":
      return "structural";
    case "Structural Block": {
      if (part.motorDriverCatalogueId) return "motor-driver";
      if (part.powerModuleCatalogueId) return "power-module";
      if (part.communicationCatalogueId) return "communication-module";
      if (part.sensorCatalogueId) return "sensor";
      if (part.electricalCatalogueId) {
        const regCategory = mapHardwareModuleToEngineeringCategory(
          hardwareRegistry.resolveForPart(part)
        );
        if (regCategory) return regCategory;
      }
      return "structural";
    }
    default:
      return undefined;
  }
}

/**
 * Universal component engineering specification resolver.
 *
 * Resolves canonical engineering specifications for any runtime RobotPart across
 * all 9 engineering categories (`motor`, `wheel`, `battery`, `controller`,
 * `structural`, `sensor`, `motor-driver`, `power-module`, `communication-module`).
 */
export function resolveComponentEngineeringSpec(
  part: RobotPart,
  catalogueItem?: EngineeringCatalogueItemInput | null
): ComponentEngineeringSpec | undefined {
  const targetCategory =
    part.engineeringSpec?.category ??
    mapPartTypeToCategory(part) ??
    mapHardwareModuleToEngineeringCategory(hardwareRegistry.resolveForPart(part));

  switch (targetCategory) {
    case "motor":
      return resolveMotorEngineeringSpec(
        part,
        catalogueItem as MotorDefinition | null | undefined
      );

    case "wheel":
      return resolveWheelEngineeringSpec(
        part,
        catalogueItem as WheelDefinition | null | undefined
      );

    case "battery":
      return resolveBatteryEngineeringSpec(
        part,
        catalogueItem as BatteryDefinition | null | undefined
      );

    case "controller":
      return resolveControllerEngineeringSpec(
        part,
        catalogueItem as ControllerDefinition | null | undefined
      );

    case "sensor":
      return resolveSensorEngineeringSpec(
        part,
        catalogueItem as SensorDefinition | null | undefined
      );

    case "motor-driver":
      return resolveMotorDriverEngineeringSpec(
        part,
        catalogueItem as MotorDriverDefinition | null | undefined
      );

    case "power-module":
      return resolvePowerModuleEngineeringSpec(
        part,
        catalogueItem as PowerModuleDefinition | null | undefined
      );

    case "communication-module":
      return resolveCommunicationModuleEngineeringSpec(
        part,
        catalogueItem as ConnectivityModuleDefinition | null | undefined
      );

    case "structural":
      return resolveStructuralEngineeringSpec(
        part,
        catalogueItem as
          | FoundationModel
          | StructuralDefinition
          | null
          | undefined
      );

    default:
      return undefined;
  }
}
