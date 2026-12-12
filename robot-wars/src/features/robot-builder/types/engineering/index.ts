export * from "./provenance";
export * from "./interfaces";
export * from "./propulsion";
export * from "./power";
export * from "./electronics";
export * from "./sensors";
export * from "./structural";

import type {
  CommunicationModuleEngineeringSpec,
  ControllerEngineeringSpec,
  MotorDriverEngineeringSpec,
} from "./electronics";
import type {
  BatteryEngineeringSpec,
  PowerModuleEngineeringSpec,
} from "./power";
import type {
  MotorEngineeringSpec,
  WheelEngineeringSpec,
} from "./propulsion";
import type { SensorEngineeringSpec } from "./sensors";
import type { StructuralEngineeringSpec } from "./structural";

/**
 * Discriminated union of all component engineering specifications in Robot Wars.
 * Discriminated by the 'category' property.
 */
export type ComponentEngineeringSpec =
  | MotorEngineeringSpec
  | WheelEngineeringSpec
  | BatteryEngineeringSpec
  | PowerModuleEngineeringSpec
  | ControllerEngineeringSpec
  | MotorDriverEngineeringSpec
  | CommunicationModuleEngineeringSpec
  | SensorEngineeringSpec
  | StructuralEngineeringSpec;

/**
 * Supported engineering component categories.
 */
export type EngineeringComponentCategory = ComponentEngineeringSpec["category"];
