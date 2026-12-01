export {
  validateRobotAssembly,
  type AssemblyDiagnostic,
  type AssemblyValidationReport,
  type AssemblySubsystemKey,
} from "./logic/assemblyValidation";
export {
  evaluateComponentAttachmentCompatibility,
  evaluateComponentReplacementImpact,
  type MechanicalCompatibilityCheck,
  type MechanicalCompatibilityEvaluation,
  type ReplacementCompatibilityImpact,
} from "./logic/mechanicalCompatibility";
export {
  computeAttachedChildTransform,
  computeRelativeEulerRotation,
  computeRelativeTransformBetweenParts,
  composeEulerRotations,
  evaluateInterfaceCompatibility,
  hasAttachmentCycle,
  resolvePartMountingInterfaces,
} from "./logic/mountingInterfaces";
export {
  reanchorMountedChildrenOnParentResize,
  sanitizeAssemblyGraph,
  syncImportedPartFromSize,
  type AssemblyGraphStateInput,
  type SanitizedAssemblyGraphResult,
} from "./logic/assemblyGraphSanitizer";
export {
  getMotorShaftMountOffset,
  getMotorShaftMountPosition,
} from "./logic/mounting";
export { generateMotorMountZones } from "./logic/mountingZones";
export { getWheelWorldMountTransform } from "./logic/wheelMounting";
export { getBatteryMountingTransform } from "./logic/batteryMounting";
export { getControllerMountingTransform } from "./logic/controllerMounting";
export {
  clampWheelDimension,
  getWheelDimensionsInMeters,
  wheelDimensionBounds,
} from "./logic/wheelDimensions";
export { metersToCm } from "./logic/units";
export {
  getDrivetrainSlotCount,
  getPoweredWheelAssemblies,
  resolveMotorMechanicalSupport,
  retainValidDrivetrainAssignments,
  suggestDrivetrainMapping,
  validateDrivetrain,
} from "./logic/drivetrain";
export {
  resolveBatteryEngineeringSpec,
  resolveComponentEngineeringSpec,
  resolveControllerEngineeringSpec,
  resolveMotorEngineeringSpec,
  resolveStructuralEngineeringSpec,
  resolveWheelEngineeringSpec,
} from "./logic/engineeringAdapters";
export { createDefaultProceduralFoundationConfig } from "./logic/proceduralFoundation";
export {
  computeLocalStlExtents,
  computeTransformedStlExtents,
} from "./logic/stlParser";
export {
  buildCustomCollisionConfig,
  resolveImportedEngineeringProperties,
} from "./logic/customCollision";
export type {
  AttachmentInterface,
  DrivetrainConfiguration,
  FoundationConfig,
  ComponentType,
  RobotConnection,
  RobotPart,
} from "./types/robot.types";
export type {
  BatteryEngineeringSpec,
  ComponentEngineeringSpec,
  ControllerEngineeringSpec,
  MotorEngineeringSpec,
  ProvenanceMeta,
  StructuralEngineeringSpec,
  WheelEngineeringSpec,
} from "./types/engineering.types";
