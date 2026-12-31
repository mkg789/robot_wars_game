export {
  evaluateMultirotorPhysics,
  type DroneDiagnosticCandidate,
  type DroneDiagnosticCode,
  type DroneFlightClass,
  type DroneRotorSlotReport,
  type MultirotorPhysicsProfile,
} from "./logic/dronePhysics";
export {
  build250mmAgileQuadPreset,
  buildDiyEsp32LearningQuadPreset,
  buildF450TrainerQuadPreset,
  buildStarterDronePreset,
  EMPTY_MULTIROTOR_DRIVETRAIN,
  STARTER_DRONE_PRESETS,
  type StarterDronePresetAssembly,
  type StarterDronePresetDescriptor,
  type StarterDronePresetId,
} from "./logic/multirotorStarterPresets";
export {
  validateRobotAssembly,
  type AssemblyDiagnostic,
  type AssemblyDiagnosticCode,
  type AssemblyDiagnosticSeverity,
  type AssemblyValidationReport,
  type AssemblySubsystemKey,
  type SubsystemHealthStatus,
  type SubsystemHealthSummary,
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
  getMountableParentParts,
  hasAttachmentCycle,
  isAxialBrushlessMotorPart,
  isPropellerModule,
  isPropellerPart,
  resolvePartMountingInterfaces,
} from "./logic/mountingInterfaces";
export { resolveActiveDeckSurface } from "./logic/geometryAdapters";
export {
  buildReplacementMotorPart,
  prepareStructuralPartReplacement,
  realignMotorWheelConnections,
  reanchorMountedChildrenOnParentResize,
  sanitizeAssemblyGraph,
  syncAssemblyTransforms,
  syncImportedPartFromSize,
  type AssemblyGraphStateInput,
  type SanitizedAssemblyGraphResult,
  type StructuralReplacementPlan,
} from "./logic/assemblyGraphSanitizer";
export {
  getMotorShaftMountOffset,
  getMotorShaftMountPosition,
} from "./logic/mounting";
export { generateMotorMountZones } from "./logic/mountingZones";
export {
  applyRingRotationDelta,
  beginComponentDragSession,
  canCommitComponentPlacement,
  computeRingRotationAngleRad,
  computeRotatedBoxHalfExtents,
  evaluateLiveComponentPlacement,
  isScalableComponent,
  projectCursorToComponentPosition,
  resolveChassisMountingSurfaces,
  resolveComponentPlacementProfile,
  resolveComponentSnapTargets,
  resolveImportedFoundationSeatedPosition,
  resolveParentInterfaceIdForSurface,
  resolveResetPartTransform,
  type ComponentDragSession,
  type ComponentPlacementProfile,
  type LivePlacementEvaluation,
  type MountingSurfacePlane,
  type SnapPointTarget,
} from "./logic/componentPlacement3D";
export {
  beginMotorDragSession,
  evaluateLiveMotorPlacement,
  projectCursorToMotorPosition,
  resolveMotorSnapTargets,
  type MotorDragSession,
} from "./logic/motorPlacement3D";
export {
  getWheelRelativeMountPosition,
  getWheelRelativeMountPositionForWidth,
  getWheelWorldMountTransform,
  isMotorWheelCatalogueCompatible,
  isWheelDefinitionCompatibleWithMotor,
  resolveWheelMountCandidate,
  resolveWheelWidthForMount,
} from "./logic/wheelMounting";
export { getBatteryMountingTransform } from "./logic/batteryMounting";
export { getControllerMountingTransform } from "./logic/controllerMounting";
export {
  clampWheelDimension,
  getWheelDimensionsInMeters,
  wheelDimensionBounds,
} from "./logic/wheelDimensions";
export {
  resolveWheelDimensions,
  type WheelDimensionResolution,
} from "./logic/geometryAdapters";
export { metersToCm } from "./logic/units";
export {
  getDrivetrainSlotCount,
  getPoweredWheelAssemblies,
  resolveMotorMechanicalSupport,
  retainValidDrivetrainAssignments,
  suggestDrivetrainMapping,
  validateDrivetrain,
  type DrivetrainValidation,
  type PoweredWheelAssembly,
} from "./logic/drivetrain";
export {
  analyzeRobotGroundClearance,
  compileRobotStabilityProfile,
  type CalculationValidity,
  type CenterOfMass,
  type GroundClearanceAnalysis,
  type GroundClearanceStatus,
  type PerWheelLoad,
  type RobotStabilityProfile,
  type StabilityStatus,
  type StaticStabilityProfile,
  type SupportPolygon,
  type SupportPolygonPoint,
  type WheelLoadDistribution,
  type WheelMountLocation,
} from "./logic/robotStability";
export {
  compileRobotPerformanceProfile,
  type PushForceLimiter,
  type RobotPerformanceProfile,
} from "./logic/robotKinematics";
export {
  compileRobotInertiaProfile,
  type BodyMomentsOfInertia,
  type ComponentInertia,
  type InertiaMatrix3x3,
  type PrincipalMomentsOfInertia,
  type RadiiOfGyration,
  type RobotInertiaProfile,
} from "./logic/robotInertia";
export {
  resolveAssemblyMass,
  resolveComponentMass,
  resolveFoundationTotalMassKg,
  type AssemblyMassResolution,
  type ComponentMassResolution,
  type MassResolutionFailureReason,
  type MassResolutionSource,
  type MassSource,
} from "./logic/massResolvers";
export {
  resolveBatteryEngineeringSpec,
  resolveComponentEngineeringSpec,
  resolveControllerEngineeringSpec,
  resolveMotorEngineeringSpec,
  resolveStructuralEngineeringSpec,
  resolveWheelEngineeringSpec,
} from "./logic/engineeringAdapters";
export {
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
} from "./logic/proceduralFoundation";
export {
  calculateStructuralSectionProperties,
  clampWallThicknessM,
  DEFAULT_STRUCTURAL_MATERIAL_ID,
  DEFAULT_WALL_THICKNESS_M,
  normalizeStructuralProfileId,
  profileUsesWallThickness,
  RAIL_PROFILE_OPTION_LABELS,
  resolveStructuralMaterial,
  STRUCTURAL_MATERIAL_PRESETS,
  STRUCTURAL_PROFILE_DEFINITIONS,
  type CanonicalStructuralProfileId,
  type StructuralMaterialDefinition,
  type StructuralProfileDefinition,
} from "./logic/structuralMaterialsProfiles";
export {
  computeLocalStlExtents,
  computeTransformedStlExtents,
} from "./logic/stlParser";
export {
  buildCustomCollisionConfig,
  isAutoGeneratedProxyBox,
  resolveImportedEngineeringProperties,
} from "./logic/customCollision";
export type {
  AttachmentInterface,
  DrivetrainConfiguration,
  FoundationConfig,
  ComponentType,
  RobotConnection,
  RobotPart,
  StructuralCatalogueId,
  MotorCatalogueId,
  WheelCatalogueId,
  StructuralDefinition,
  MotorDefinition,
  WheelDefinition,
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

export {
  motorCatalogue,
  structuralCatalogue,
  wheelCatalogue,
} from "../../hardware";
