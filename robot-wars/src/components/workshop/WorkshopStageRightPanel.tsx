import { useState } from "react";
import {
  hardwareRegistry,
  useFoundationModels,
  useHardwareLibraryStatus,
  useMotorCatalogue,
} from "../../hardware";
import {
  getDrivetrainAssignmentKey,
  getDrivetrainSlotCount,
  type DrivetrainValidation,
  type PoweredWheelAssembly,
} from "../../features/robot-builder/logic/drivetrain";
import { isWheelDefinitionCompatibleWithMotor } from "../../features/robot-builder/logic/wheelMounting";
import {
  formatDimensions,
  formatLength,
  formatMass,
} from "../../features/robot-builder/logic/formatters";
import {
  lengthToMeters,
  metersToLength,
  roundLengthForDisplay,
  type DisplayLengthUnit,
} from "../../features/robot-builder/logic/units";
import { resolvePartMountingInterfaces } from "../../features/robot-builder/logic/mountingInterfaces";
import {
  resolveFoundationRideHeightM,
  resolveTopPlateThicknessM,
} from "../../features/robot-builder/logic/geometryAdapters";
import { resolveFoundationTotalMassKg } from "../../features/robot-builder/logic/massResolvers";
import { PROCEDURAL_ARCHITECTURES } from "../../features/robot-builder/logic/proceduralFoundation";
import {
  clampWallThicknessM,
  normalizeStructuralProfileId,
  profileUsesWallThickness,
  RAIL_PROFILE_OPTION_LABELS,
  resolveStructuralMaterial,
} from "../../features/robot-builder/logic/structuralMaterialsProfiles";
import type { RobotInertiaProfile } from "../../features/robot-builder/logic/robotInertia";
import type { RobotPerformanceProfile } from "../../features/robot-builder/logic/robotKinematics";
import type { RobotStabilityProfile } from "../../features/robot-builder/logic/robotStability";
import type {
  BatteryCatalogueId,
  BatteryDefinition,
  BuildStage,
  ControllerCatalogueId,
  ControllerDefinition,
  DrivetrainAssignment,
  DrivetrainConfiguration,
  DrivetrainSide,
  DrivetrainType,
  FoundationConfig,
  MotorCatalogueId,
  MotorDefinition,
  MotorMountZone,
  ProceduralFoundationArchitectureId,
  ProceduralFoundationConfig,
  RobotConnection,
  RobotPart,
  SensorCatalogueId,
  SensorDefinition,
  WheelDefinition,
  WheelDimensionDraft,
} from "../../features/robot-builder/types/robot.types";
import type { ElectricalConnection } from "../../features/electrical/types/electrical.types";
import { isMultirotorFoundation } from "../../features/robot-builder/logic/multirotorFrame";
import { evaluateMultirotorLaunchReadiness } from "../../features/robot-builder/logic/multirotorReadiness";
import { CompletedBuildSummary } from "./CompletedBuildSummary";
import { MultirotorMixerPanel } from "./MultirotorMixerPanel";
import { NumericInput } from "./WorkshopSharedControls";

export interface WorkshopStageRightPanelProps {
  readonly projectName?: string;
  readonly stage: BuildStage;
  readonly foundation: FoundationConfig | null;
  readonly parts: RobotPart[];
  readonly selectedPart: RobotPart | null;
  readonly drivetrain: DrivetrainConfiguration;
  readonly drivetrainSlotCount: number;
  readonly drivetrainValidation: DrivetrainValidation;
  readonly poweredWheelAssemblies: PoweredWheelAssembly[];
  readonly mountedMotors: RobotPart[];
  readonly mountedWheels: RobotPart[];
  readonly wheelByMotorId: Map<string, RobotPart>;
  readonly motorMountZones: MotorMountZone[];
  readonly occupiedZoneIds: Set<string | undefined>;
  readonly structuralMotorCarriers: RobotPart[];
  readonly selectedMotorDefinition: MotorDefinition | undefined;
  readonly selectedMountZoneId: string | null;
  readonly selectedWheelDefinition: WheelDefinition | undefined;
  readonly selectedWheelMotor: RobotPart | undefined;
  readonly selectedWheelMotorId: string | null;
  readonly selectedWheelMotorDefinition: MotorDefinition | undefined;
  readonly selectedMotorWheel: RobotPart | undefined;
  readonly selectedWheelDiameterCm: number;
  readonly selectedWheelWidthCm: number;
  readonly selectedBatteryCatalogueId: BatteryCatalogueId | null;
  readonly selectedBatteryDefinition: BatteryDefinition | undefined;
  readonly installedBattery: RobotPart | undefined;
  readonly installedBatteryDefinition: BatteryDefinition | undefined;
  readonly selectedControllerCatalogueId: ControllerCatalogueId | null;
  readonly selectedControllerDefinition: ControllerDefinition | undefined;
  readonly installedController: RobotPart | undefined;
  readonly installedControllerDefinition: ControllerDefinition | undefined;
  readonly selectedSensorCatalogueId: SensorCatalogueId | null;
  readonly selectedSensorDefinition: SensorDefinition | undefined;
  readonly installedSensors: RobotPart[];
  readonly performanceProfile: RobotPerformanceProfile;
  readonly stabilityProfile: RobotStabilityProfile;
  readonly inertiaProfile: RobotInertiaProfile;
  readonly getMotorLocationLabel: (motor: RobotPart) => string;
  readonly onSetStage: (stage: BuildStage) => void;
  readonly onInspectFoundationChassis: () => void;
  readonly onOpenPartInspector: () => void;
  readonly onUpdateFoundationDimensions: (
    dimensions: Partial<Pick<FoundationConfig, "length" | "width" | "height">>
  ) => void;
  readonly onConfigureProceduralFoundation: (
    patch: Partial<ProceduralFoundationConfig> & {
      architecture?: ProceduralFoundationArchitectureId;
    }
  ) => void;
  readonly onSetFoundationOptions: (
    options: Partial<
      Pick<
        FoundationConfig,
        | "includeTopPlate"
        | "includeFrontCover"
        | "topPlateThickness"
        | "rideHeightM"
        | "materialId"
      >
    >
  ) => void;
  readonly onConfirmFoundation: () => void;
  readonly onInstallBattery: (id: BatteryCatalogueId) => void;
  readonly onRemoveBattery: () => void;
  readonly onInstallController: (id: ControllerCatalogueId) => void;
  readonly onRemoveController: () => void;
  readonly onInstallSensor: (id: SensorCatalogueId) => void;
  readonly onRemoveSensor: (partId: string) => void;
  readonly onSelectMountZone: (zoneId: string) => void;
  readonly onPlaceMotor: () => void;
  readonly onMountMotorToParent: (
    parentId: string,
    parentInterfaceId?: string,
    motorCatalogueId?: MotorCatalogueId
  ) => string | null;
  readonly onReplaceMotor: (zoneId: string) => void;
  readonly onRemoveMotor: (zoneId: string) => void;
  readonly onRotateMotor: (zoneId: string, rotationY?: number) => void;
  readonly onUpdateSelectedWheelDimensions: (
    dimensions: Partial<WheelDimensionDraft>
  ) => void;
  readonly onSelectWheelMotor: (motorId: string) => void;
  readonly onAssignWheel: (motorId: string) => void;
  readonly onMountPassiveWheel?: (zoneId: string) => boolean;
  readonly onRemoveWheel: (motorIdOrWheelId: string) => void;
  readonly onSetDrivetrainType: (
    type: DrivetrainType,
    confirmDiscard?: boolean
  ) => boolean;
  readonly onSetDrivetrainAssignment: (
    side: DrivetrainSide,
    index: number,
    assignment: DrivetrainAssignment | null
  ) => void;
  readonly onApplySuggestedDrivetrainMapping: (confirmCustomized?: boolean) => boolean;
  readonly onFinishBuild: () => void;
  readonly connections?: readonly RobotConnection[];
  readonly electricalConnections?: readonly ElectricalConnection[];
  readonly onAutoMatchMultirotor?: () => void;
  readonly onOpenValidation?: () => void;
  readonly onLaunchSimulation?: () => void;
  readonly onSelectPart?: (partId: string) => void;
  readonly onDeletePart?: (partId: string) => void;
}

export function WorkshopStageRightPanel({
  projectName = "Robot Build",
  stage,
  foundation,
  parts,
  selectedPart,
  drivetrain,
  drivetrainSlotCount,
  drivetrainValidation,
  poweredWheelAssemblies,
  mountedMotors,
  mountedWheels,
  wheelByMotorId,
  motorMountZones,
  occupiedZoneIds,
  structuralMotorCarriers,
  selectedMotorDefinition,
  selectedMountZoneId,
  selectedWheelDefinition,
  selectedWheelMotor,
  selectedWheelMotorId,
  selectedWheelMotorDefinition,
  selectedMotorWheel,
  selectedWheelDiameterCm,
  selectedWheelWidthCm,
  selectedBatteryCatalogueId,
  selectedBatteryDefinition,
  installedBattery,
  installedBatteryDefinition,
  selectedControllerCatalogueId,
  selectedControllerDefinition,
  installedController,
  installedControllerDefinition,
  selectedSensorCatalogueId,
  selectedSensorDefinition,
  installedSensors,
  performanceProfile,
  stabilityProfile,
  inertiaProfile,
  getMotorLocationLabel,
  onSetStage,
  onInspectFoundationChassis,
  onOpenPartInspector,
  onUpdateFoundationDimensions,
  onConfigureProceduralFoundation,
  onSetFoundationOptions,
  onConfirmFoundation,
  onInstallBattery,
  onRemoveBattery,
  onInstallController,
  onRemoveController,
  onInstallSensor,
  onRemoveSensor,
  onSelectMountZone,
  onPlaceMotor,
  onMountMotorToParent,
  onReplaceMotor,
  onRemoveMotor,
  onRotateMotor,
  onUpdateSelectedWheelDimensions,
  onSelectWheelMotor,
  onAssignWheel,
  onMountPassiveWheel,
  onRemoveWheel,
  onSetDrivetrainType,
  onSetDrivetrainAssignment,
  onApplySuggestedDrivetrainMapping,
  onFinishBuild,
  connections = [],
  electricalConnections = [],
  onAutoMatchMultirotor,
  onOpenValidation,
  onLaunchSimulation,
  onSelectPart,
  onDeletePart,
}: WorkshopStageRightPanelProps) {
  const foundationModels = useFoundationModels();
  const motorCatalogue = useMotorCatalogue();
  const libraryStatus = useHardwareLibraryStatus();
  const [confirmAutoMap, setConfirmAutoMap] = useState(false);
  const [pendingDrivetrainType, setPendingDrivetrainType] =
    useState<DrivetrainType | null>(null);
  const [structuralMotorParentId, setStructuralMotorParentId] = useState("");
  const [structuralMotorIfaceId, setStructuralMotorIfaceId] = useState("");
  const [foundationLengthUnit, setFoundationLengthUnit] =
    useState<DisplayLengthUnit>("cm");

  const toFoundationDisplay = (meters: number) =>
    roundLengthForDisplay(
      metersToLength(meters, foundationLengthUnit),
      foundationLengthUnit
    );
  const fromFoundationDisplay = (displayVal: number) =>
    Math.round(lengthToMeters(displayVal, foundationLengthUnit) * 1e5) / 1e5;
  const foundationStep =
    foundationLengthUnit === "cm" ? 1 : foundationLengthUnit === "mm" ? 5 : 0.01;
  const fineStep =
    foundationLengthUnit === "cm"
      ? 0.2
      : foundationLengthUnit === "mm"
        ? 1
        : 0.005;

  const activeMotorCarrier =
    structuralMotorCarriers.find((p) => p.id === structuralMotorParentId) ??
    structuralMotorCarriers[0] ??
    null;
  const activeMotorCarrierInterfaces = activeMotorCarrier
    ? resolvePartMountingInterfaces(activeMotorCarrier, foundation).filter((i) =>
        i.compatibleWith.includes("motor-mount")
      )
    : [];
  const activeMotorCarrierIface =
    activeMotorCarrierInterfaces.find((i) => i.id === structuralMotorIfaceId) ??
    activeMotorCarrierInterfaces[0] ??
    null;

  const renderDrivetrainGroup = (side: DrivetrainSide) => {
    const sideLabel = side === "left" ? "Left" : "Right";
    return (
      <div className="drivetrain-group" key={side}>
        <div className="drivetrain-group-title">{sideLabel} drive group</div>
        {Array.from({ length: drivetrainSlotCount }, (_, index) => {
          const currentAssignment = drivetrain[side][index] ?? null;
          const currentKey = currentAssignment
            ? getDrivetrainAssignmentKey(currentAssignment)
            : "";
          const hasDuplicateAssignment = (): boolean =>
            (["left", "right"] as const).some((otherSide) =>
              drivetrain[otherSide].some((assignment, otherIndex) => {
                if (!assignment) return false;
                if (otherSide === side && otherIndex === index) return false;
                return (
                  assignment.motorId === currentAssignment?.motorId ||
                  assignment.wheelId === currentAssignment?.wheelId
                );
              })
            );

          return (
            <label
              className="drivetrain-slot"
              key={`${side}-${index}`}
            >
              <span>
                {sideLabel} wheel {index + 1}
              </span>
              <select
                aria-label={`${sideLabel} drive wheel ${index + 1}`}
                value={currentKey}
                disabled={pendingDrivetrainType !== null}
                onChange={(event) => {
                  const selectedAssembly = poweredWheelAssemblies.find(
                    (assembly) =>
                      getDrivetrainAssignmentKey(assembly) === event.target.value
                  );
                  onSetDrivetrainAssignment(
                    side,
                    index,
                    selectedAssembly
                      ? {
                          motorId: selectedAssembly.motorId,
                          wheelId: selectedAssembly.wheelId,
                        }
                      : null
                  );
                }}
              >
                <option value="">Select powered wheel assembly</option>
                {poweredWheelAssemblies.map((assembly) => (
                  <option
                    key={getDrivetrainAssignmentKey(assembly)}
                    value={getDrivetrainAssignmentKey(assembly)}
                  >
                    {assembly.mountingLocation}: {assembly.motor.name} +{" "}
                    {assembly.wheel.name}
                  </option>
                ))}
              </select>
              {currentAssignment && hasDuplicateAssignment() && (
                <small className="drivetrain-warning">
                  This assembly is already assigned to another drive slot.
                </small>
              )}
            </label>
          );
        })}
      </div>
    );
  };

  const installedPowerModules = parts.filter((part) => {
    const mod = hardwareRegistry.resolveForPart(part);
    return Boolean(mod?.specs.powerModuleProfile);
  });

  const installedAuxiliaryActuators = parts.filter((part) => {
    const mod = hardwareRegistry.resolveForPart(part);
    return mod?.category === "motors" && mod.specs.motorProfile?.isDrivetrainMotor === false;
  });

  const installedMotorDrivers = parts.filter((part) => {
    const mod = hardwareRegistry.resolveForPart(part);
    return Boolean(mod?.specs.motorDriverProfile);
  });

  const installedConnectivityModules = parts.filter((part) => {
    const mod = hardwareRegistry.resolveForPart(part);
    return Boolean(
      mod?.specs.connectivityProfile || part.type === "Communication Module"
    );
  });

  const installedSupportModules = parts.filter((part) => {
    const mod = hardwareRegistry.resolveForPart(part);
    return Boolean(
      mod?.specs.motorDriverProfile ||
        mod?.specs.powerModuleProfile ||
        mod?.specs.connectivityProfile ||
        (mod?.category === "motors" && mod.specs.motorProfile?.isDrivetrainMotor === false)
    );
  });

  const renderInstalledAccessoryRows = (items: readonly RobotPart[]) => (
    <div className="installed-sensor-list">
      {items.map((item) => (
        <div className="installed-motor" key={item.id}>
          <span>{item.name}</span>
          <div className="workshop-inline-actions" style={{ marginTop: 0 }}>
            {onSelectPart && (
              <button
                type="button"
                className="secondary-button"
                onClick={() => onSelectPart(item.id)}
              >
                Inspect
              </button>
            )}
            {onDeletePart && (
              <button
                type="button"
                className="danger-button"
                aria-label={`Remove ${item.name}`}
                onClick={() => onDeletePart(item.id)}
              >
                Remove
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );

  if (stage === "structure" && foundation) {
    return (
      <>
        <div className="section-label">STRUCTURAL ASSEMBLY TIPS</div>
        <p className="builder-intro">
          Add brackets, rails, plates, crossbars, beams, standoffs, spacers, or bumpers on the left, then select any component to fine-tune transforms or attach children.
        </p>
        {selectedPart && (
          <button
            type="button"
            className="primary-button foundation-confirm"
            onClick={onOpenPartInspector}
          >
            Edit Selected: {selectedPart.name}
          </button>
        )}
        {installedSupportModules.length > 0 && (
          <>
            <div className="section-label">
              ELECTRONICS &amp; AUXILIARY ({installedSupportModules.length})
            </div>
            {renderInstalledAccessoryRows(installedSupportModules)}
          </>
        )}
        <button
          type="button"
          className="secondary-button"
          onClick={() => onSetStage("battery")}
        >
          Continue to Battery
        </button>
      </>
    );
  }

  if (stage === "drivetrain" && foundation) {
    if (isMultirotorFoundation(foundation)) {
      const readiness = evaluateMultirotorLaunchReadiness({
        foundation,
        parts,
        connections,
        electricalConnections,
      });
      return (
        <MultirotorMixerPanel
          readiness={readiness}
          onAutoMatchMultirotor={onAutoMatchMultirotor}
          onOpenValidation={onOpenValidation}
          onLaunchSimulation={onLaunchSimulation}
          onFinishBuild={onFinishBuild}
          onBackToWheels={() => onSetStage("wheels")}
        />
      );
    }

    return (
      <>
        <div className="section-label">DRIVETRAIN TYPE</div>
        <label className="drivetrain-type-control">
          <span>Drive configuration</span>
          <select
            aria-label="Drivetrain type"
            value={pendingDrivetrainType ?? drivetrain.type}
            onChange={(event) => {
              setConfirmAutoMap(false);
              const nextType = event.target.value as DrivetrainType;
              const nextSlotCount = getDrivetrainSlotCount(nextType);
              const removesCustomAssignments =
                drivetrain.mappingCustomized &&
                (["left", "right"] as const).some((side) =>
                  drivetrain[side]
                    .slice(nextSlotCount)
                    .some((assignment) => assignment !== null)
                );
              if (removesCustomAssignments) {
                setPendingDrivetrainType(nextType);
              } else {
                setPendingDrivetrainType(null);
                onSetDrivetrainType(nextType);
              }
            }}
          >
            <option value="differential-2">
              Differential Drive · 2 wheel
            </option>
            <option value="differential-4">
              4-Wheel Differential Drive
            </option>
          </select>
        </label>
        {pendingDrivetrainType && (
          <div className="drivetrain-confirm" role="group">
            <p>
              Switching to 2-wheel differential drive removes the
              additional custom assignments. Continue?
            </p>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                onSetDrivetrainType(pendingDrivetrainType, true);
                setPendingDrivetrainType(null);
              }}
            >
              Switch and Remove Extra Assignments
            </button>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => setPendingDrivetrainType(null)}
            >
              Keep Current Type
            </button>
          </div>
        )}
        <p className="builder-intro">
          {drivetrain.type === "differential-2"
            ? "Assign one powered wheel assembly to each side."
            : "Assign two powered wheel assemblies to each side."}
        </p>

        <button
          type="button"
          className="secondary-button drivetrain-suggest-button"
          disabled={pendingDrivetrainType !== null}
          onClick={() => {
            if (drivetrain.mappingCustomized) {
              setConfirmAutoMap(true);
            } else {
              onApplySuggestedDrivetrainMapping();
            }
          }}
        >
          Suggest Mapping
        </button>
        {confirmAutoMap && (
          <div className="drivetrain-confirm" role="group">
            <p>
              Replace the custom mapping with the mounting-position
              suggestion?
            </p>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                onApplySuggestedDrivetrainMapping(true);
                setConfirmAutoMap(false);
              }}
            >
              Apply Suggestion
            </button>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => setConfirmAutoMap(false)}
            >
              Keep Current Mapping
            </button>
          </div>
        )}

        {renderDrivetrainGroup("left")}
        {renderDrivetrainGroup("right")}

        <div
          className={`drivetrain-status ${
            drivetrainValidation.isValid ? "valid" : "invalid"
          }`}
          role="status"
        >
          {drivetrainValidation.isValid
            ? "Drivetrain configuration valid"
            : "Drivetrain configuration incomplete"}
        </div>
        {!drivetrainValidation.isValid && (
          <ul className="drivetrain-errors" role="alert">
            {drivetrainValidation.errors.map((error: string) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}

        <div className="section-label">CONFIGURATION SUMMARY</div>
        {(["left", "right"] as const).map((side) => (
          <div className="drivetrain-summary-side" key={side}>
            <strong>
              {side === "left" ? "Left" : "Right"} drive group
            </strong>
            {drivetrain[side].every((assignment) => assignment === null) ? (
              <small>Unassigned</small>
            ) : (
              drivetrain[side].map((assignment, index) => {
                if (!assignment) return null;
                const assembly = poweredWheelAssemblies.find(
                  (item) =>
                    item.motorId === assignment.motorId &&
                    item.wheelId === assignment.wheelId
                );
                return (
                  <small key={`${side}-summary-${index}`}>
                    {assembly
                      ? `${assembly.mountingLocation}: ${assembly.motor.name} · ${assembly.wheel.name}`
                      : "Assignment is no longer available"}
                  </small>
                );
              })
            )}
          </div>
        ))}

        <button
          className="primary-button foundation-confirm"
          disabled={!drivetrainValidation.isValid || pendingDrivetrainType !== null}
          onClick={onFinishBuild}
        >
          Complete Build
        </button>
        <button
          className="stage-back-button"
          onClick={() => onSetStage("wheels")}
        >
          ← Back to Wheels
        </button>
      </>
    );
  }

  if (stage === "foundation" && foundation) {
    return (
      <>
        <div className="sim-inspector-header-row">
          <div className="section-label">FOUNDATION CONFIGURATION ({foundationLengthUnit.toUpperCase()})</div>
          <div className="workshop-filter-chips" role="group" aria-label="Foundation length unit">
            {(["cm", "mm", "m"] as const).map((u) => (
              <button
                key={u}
                type="button"
                aria-pressed={foundationLengthUnit === u}
                className={`workshop-chip ${foundationLengthUnit === u ? "active" : ""}`}
                onClick={() => setFoundationLengthUnit(u)}
              >
                {u}
              </button>
            ))}
          </div>
        </div>

        <div className="object-card">
          <div className="object-icon">▣</div>
          <div>
            <div className="object-name">
              {foundation.mode === "imported" && foundation.imported
                ? foundation.imported.fileName
                : foundation.procedural
                  ? PROCEDURAL_ARCHITECTURES.find(
                      (a) => a.id === foundation.procedural?.architecture
                    )?.name ?? "Procedural Chassis"
                  : foundationModels.find(
                      (model) => model.id === foundation.modelId
                    )?.name}
            </div>
            <div className="object-type">
              {foundation.mode === "imported"
                ? "Imported STL Foundation"
                : foundation.procedural
                  ? `Procedural · ${parts.filter((p) => Boolean(p.foundationMemberRole)).length} structural members`
                  : "Preset Primary Structure"}
            </div>
          </div>
        </div>

        {foundation.mode === "imported" && foundation.imported ? (
          <div className="workshop-mount-target">
            <div className="property-row">
              <span>Dimensions (L × W × H)</span>
              <span>
                {toFoundationDisplay(foundation.length)} ×{" "}
                {toFoundationDisplay(foundation.width)} ×{" "}
                {toFoundationDisplay(foundation.height)} {foundationLengthUnit}
              </span>
            </div>
            <div className="property-row">
              <span>Mesh / Triangles</span>
              <span>
                {foundation.imported.inspection.format.toUpperCase()} ·{" "}
                {foundation.imported.inspection.triangleCount}
              </span>
            </div>
            <div className="property-row">
              <span>Mass</span>
              <span>
                {foundation.imported.engineering.massKg !== undefined
                  ? `${foundation.imported.engineering.massKg.toFixed(2)} kg (${foundation.imported.engineering.provenance.method})`
                  : "Unknown"}
              </span>
            </div>
            <button
              type="button"
              className="secondary-button"
              style={{ marginTop: 8 }}
              onClick={onInspectFoundationChassis}
            >
              Edit Imported Properties &amp; Interfaces
            </button>
          </div>
        ) : (
          <>
            <div className="property-row">
              <span>Length ({foundationLengthUnit})</span>
              <NumericInput
                value={toFoundationDisplay(foundation.length)}
                min={toFoundationDisplay(0.08)}
                step={foundationStep}
                onValidChange={(val) =>
                  onUpdateFoundationDimensions({
                    length: fromFoundationDisplay(val),
                  })
                }
              />
            </div>
            <div className="property-row">
              <span>Width ({foundationLengthUnit})</span>
              <NumericInput
                value={toFoundationDisplay(foundation.width)}
                min={toFoundationDisplay(0.08)}
                step={foundationStep}
                onValidChange={(val) =>
                  onUpdateFoundationDimensions({
                    width: fromFoundationDisplay(val),
                  })
                }
              />
            </div>
            <div className="property-row">
              <span>Height / Envelope ({foundationLengthUnit})</span>
              <NumericInput
                value={toFoundationDisplay(foundation.height)}
                min={toFoundationDisplay(0.02)}
                step={foundationStep}
                onValidChange={(val) =>
                  onUpdateFoundationDimensions({
                    height: fromFoundationDisplay(val),
                  })
                }
              />
            </div>
            <div className="property-row">
              <span>Ride Height ({foundationLengthUnit})</span>
              <NumericInput
                value={toFoundationDisplay(resolveFoundationRideHeightM(foundation))}
                min={0}
                step={fineStep}
                onValidChange={(val) =>
                  onSetFoundationOptions({
                    rideHeightM: fromFoundationDisplay(val),
                  })
                }
              />
            </div>

            {foundation.procedural && (
              <div className="workshop-mount-target">
                <div className="section-label">MEMBER OPTIONS</div>
                <div className="property-row">
                  <span>Base Thickness ({foundationLengthUnit})</span>
                  <NumericInput
                    value={toFoundationDisplay(foundation.procedural.thickness)}
                    min={toFoundationDisplay(0.004)}
                    step={fineStep}
                    onValidChange={(val) =>
                      onConfigureProceduralFoundation({
                        thickness: fromFoundationDisplay(val),
                      })
                    }
                  />
                </div>
                {(foundation.procedural.architecture === "perimeter-frame" ||
                  foundation.procedural.architecture === "t-slot-frame" ||
                  foundation.procedural.architecture === "patterned-frame" ||
                  foundation.procedural.architecture === "hybrid") && (
                  <>
                    <div className="property-row">
                      <span>Rail Width ({foundationLengthUnit})</span>
                      <NumericInput
                        value={toFoundationDisplay(foundation.procedural.railWidth)}
                        min={toFoundationDisplay(0.01)}
                        step={fineStep}
                        onValidChange={(val) =>
                          onConfigureProceduralFoundation({
                            railWidth: fromFoundationDisplay(val),
                          })
                        }
                      />
                    </div>
                    <div className="property-row">
                      <span>Rail Height ({foundationLengthUnit})</span>
                      <NumericInput
                        value={toFoundationDisplay(foundation.procedural.railHeight)}
                        min={toFoundationDisplay(0.01)}
                        step={fineStep}
                        onValidChange={(val) =>
                          onConfigureProceduralFoundation({
                            railHeight: fromFoundationDisplay(val),
                          })
                        }
                      />
                    </div>
                    {profileUsesWallThickness(foundation.procedural.railProfile) && (
                      <div className="property-row">
                        <span>Wall Thickness ({foundationLengthUnit})</span>
                        <NumericInput
                          value={toFoundationDisplay(
                            clampWallThicknessM(foundation.procedural.wallThicknessM)
                          )}
                          min={toFoundationDisplay(0.001)}
                          step={foundationLengthUnit === "m" ? 0.001 : 0.1}
                          onValidChange={(val) =>
                            onConfigureProceduralFoundation({
                              wallThicknessM: fromFoundationDisplay(val),
                            })
                          }
                        />
                      </div>
                    )}
                    <label className="foundation-option">
                      <input
                        type="checkbox"
                        checked={foundation.procedural.includeCornerBrackets}
                        onChange={(e) =>
                          onConfigureProceduralFoundation({
                            includeCornerBrackets: e.target.checked,
                          })
                        }
                      />
                      Corner gusset brackets
                    </label>
                  </>
                )}
                {foundation.procedural.architecture === "sheet-metal-tray" && (
                  <div className="property-row">
                    <span>Flange Height ({foundationLengthUnit})</span>
                    <NumericInput
                      value={toFoundationDisplay(foundation.procedural.flanges.heightM)}
                      min={toFoundationDisplay(0.02)}
                      step={foundationStep}
                      onValidChange={(val) =>
                        onConfigureProceduralFoundation({
                          flanges: {
                            ...foundation.procedural!.flanges,
                            heightM: fromFoundationDisplay(val),
                          },
                        })
                      }
                    />
                  </div>
                )}
                <div className="property-row" style={{ marginTop: 6 }}>
                  <span>Robot Archetype</span>
                  <div style={{ display: "inline-flex", gap: 4 }}>
                    <button
                      type="button"
                      className={`workshop-chip ${foundation.procedural.architecture !== "quad-x" ? "active" : ""}`}
                      onClick={() =>
                        onConfigureProceduralFoundation({
                          architecture: "perimeter-frame",
                        })
                      }
                    >
                      Rover
                    </button>
                    <button
                      type="button"
                      className={`workshop-chip ${foundation.procedural.architecture === "quad-x" ? "active" : ""}`}
                      onClick={() =>
                        onConfigureProceduralFoundation({
                          architecture: "quad-x",
                        })
                      }
                    >
                      Quad-X
                    </button>
                  </div>
                </div>
                {foundation.procedural.architecture === "quad-x" && (
                  <>
                    <div className="property-row">
                      <span>Wheelbase ({foundationLengthUnit})</span>
                      <NumericInput
                        value={toFoundationDisplay(
                          foundation.procedural.multirotor?.wheelbaseM ?? 0.45
                        )}
                        min={toFoundationDisplay(0.15)}
                        step={foundationStep}
                        onValidChange={(val) =>
                          onConfigureProceduralFoundation({
                            multirotor: {
                              ...foundation.procedural!.multirotor,
                              wheelbaseM: Math.min(1.5, Math.max(0.15, fromFoundationDisplay(val))),
                            },
                          })
                        }
                      />
                    </div>
                    <div className="property-row">
                      <span>Prop Radius ({foundationLengthUnit})</span>
                      <NumericInput
                        value={toFoundationDisplay(
                          foundation.procedural.multirotor?.propClearanceRadiusM ?? 0.127
                        )}
                        min={toFoundationDisplay(0.03)}
                        step={foundationLengthUnit === "m" ? 0.005 : 0.5}
                        onValidChange={(val) =>
                          onConfigureProceduralFoundation({
                            multirotor: {
                              ...foundation.procedural!.multirotor,
                              propClearanceRadiusM: Math.min(0.4, Math.max(0.03, fromFoundationDisplay(val))),
                            },
                          })
                        }
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="section-label">STRUCTURAL DETAILS</div>
            <label className="foundation-option">
              <input
                type="checkbox"
                checked={foundation.includeTopPlate}
                onChange={(event) =>
                  onSetFoundationOptions({
                    includeTopPlate: event.target.checked,
                  })
                }
              />
              Top structural plate
            </label>
            {foundation.includeTopPlate && (
              <div className="property-row">
                <span>Top Plate Thickness ({foundationLengthUnit})</span>
                <NumericInput
                  value={toFoundationDisplay(resolveTopPlateThicknessM(foundation))}
                  min={toFoundationDisplay(0.001)}
                  step={fineStep}
                  onValidChange={(val) =>
                    onSetFoundationOptions({
                      topPlateThickness: fromFoundationDisplay(val),
                    })
                  }
                />
              </div>
            )}
            <label className="foundation-option">
              <input
                type="checkbox"
                checked={foundation.includeFrontCover}
                onChange={(event) =>
                  onSetFoundationOptions({
                    includeFrontCover: event.target.checked,
                  })
                }
              />
              Front protective cover
            </label>
          </>
        )}

        {(() => {
          const activeMaterial = resolveStructuralMaterial(
            foundation.procedural?.materialId ?? foundation.materialId
          );
          const foundationMassKg = resolveFoundationTotalMassKg(parts);
          const robotMassKg = stabilityProfile.centerOfMass.totalMassKg;
          const primarySection = parts.find((p) => Boolean(p.structuralSection))
            ?.structuralSection;
          const clearance = stabilityProfile.groundClearance;
          const canonicalProfile = foundation.procedural
            ? normalizeStructuralProfileId(foundation.procedural.railProfile)
            : null;
          return (
            <div className="workshop-mount-target">
              <div className="section-label">FOUNDATION ENGINEERING SUMMARY</div>
              <div className="property-row">
                <span>Material</span>
                <span>
                  {activeMaterial.shortName} ({activeMaterial.densityKgM3} kg/m³)
                </span>
              </div>
              {canonicalProfile && (
                <div className="property-row">
                  <span>Section Profile</span>
                  <span>{RAIL_PROFILE_OPTION_LABELS[canonicalProfile]}</span>
                </div>
              )}
              {primarySection && (
                <>
                  <div className="property-row">
                    <span>Section Area</span>
                    <span>{(primarySection.crossSectionAreaM2 * 1e4).toFixed(2)} cm²</span>
                  </div>
                  <div className="property-row">
                    <span>Member Mass (sample)</span>
                    <span>{formatMass(primarySection.massKg)}</span>
                  </div>
                </>
              )}
              <div className="property-row">
                <span>Total Foundation Mass</span>
                <span>{formatMass(foundationMassKg)}</span>
              </div>
              <div className="property-row">
                <span>Total Robot Mass</span>
                <span>{formatMass(robotMassKg)}</span>
              </div>
              <div className="property-row">
                <span>Ground Clearance</span>
                <span>
                  {clearance.chassisGroundClearanceM !== null
                    ? clearance.isPenetratingGround
                      ? `Penetrating (${(clearance.groundPenetrationM * 100).toFixed(1)} cm)`
                      : `${(clearance.chassisGroundClearanceM * 100).toFixed(1)} cm (${
                          clearance.hasWheelGroundContact ? "wheel datum" : "floor datum"
                        })`
                    : "Unavailable"}
                </span>
              </div>
            </div>
          );
        })()}

        {foundation.confirmed ? (
          <div className="foundation-confirmed">
            <span>✓</span>
            Foundation confirmed
          </div>
        ) : (
          <button
            className="primary-button foundation-confirm"
            onClick={onConfirmFoundation}
          >
            Confirm Foundation
          </button>
        )}
      </>
    );
  }

  if (stage === "battery" && foundation) {
    const selectedRemoteMeta = selectedBatteryDefinition
      ? libraryStatus.remoteComponentsById[selectedBatteryDefinition.id]
      : undefined;
    return (
      <>
        <div className="section-label">BATTERY SPECIFICATIONS</div>
        {selectedBatteryDefinition ? (
          <div className="motor-spec-card">
            <div className="motor-spec-title">
              <span
                className="motor-card-icon"
                style={{ borderColor: selectedBatteryDefinition.color }}
              >
                ▰
              </span>
              <div>
                <strong>{selectedBatteryDefinition.name}</strong>
                <small>
                  {selectedRemoteMeta
                    ? `Hardware Library v${selectedRemoteMeta.version}`
                    : "Sample game-catalogue values"}
                </small>
              </div>
            </div>
            <div className="property-row">
              <span>Chemistry</span>
              <span>{selectedBatteryDefinition.chemistry}</span>
            </div>
            <div className="property-row">
              <span>Voltage</span>
              <span>{selectedBatteryDefinition.voltage}V</span>
            </div>
            <div className="property-row">
              <span>Capacity</span>
              <span>
                {selectedBatteryDefinition.electrical.capacityMah !== undefined
                  ? `${selectedBatteryDefinition.capacityMah.toLocaleString()} mAh`
                  : "Cell-dependent"}
              </span>
            </div>
            <div className="property-row">
              <span>Dimensions (L × W × H)</span>
              <span>
                {formatDimensions(selectedBatteryDefinition.dimensions, "m", {
                  decimals: [2, 2, 3],
                })}
              </span>
            </div>
            <div className="property-row">
              <span>Weight</span>
              <span>
                {formatMass(selectedBatteryDefinition.massKg, "kg", {
                  decimals: 2,
                })}
              </span>
            </div>
            {selectedRemoteMeta &&
              selectedRemoteMeta.unsupportedCapabilities.length > 0 && (
                <div className="hwlib-capability-warning" role="note">
                  {selectedRemoteMeta.unsupportedCapabilities.join(" ")}
                </div>
              )}
          </div>
        ) : (
          <p className="builder-intro">
            Select a battery from the catalogue.
          </p>
        )}

        <div className="battery-install-status" role="status">
          {installedBatteryDefinition
            ? `Installed: ${installedBatteryDefinition.name}`
            : "No battery installed. Battery installation is optional."}
        </div>
        <button
          className="primary-button foundation-confirm"
          disabled={!selectedBatteryDefinition}
          onClick={() => {
            if (selectedBatteryCatalogueId) {
              onInstallBattery(selectedBatteryCatalogueId);
            }
          }}
        >
          {installedBattery ? "Install / Replace Battery" : "Install Battery"}
        </button>
        <button
          className="danger-button battery-remove-button"
          disabled={!installedBattery}
          onClick={onRemoveBattery}
        >
          Remove Battery
        </button>
        {installedPowerModules.length > 0 && (
          <>
            <div className="section-label">
              POWER DISTRIBUTION &amp; REGULATORS ({installedPowerModules.length})
            </div>
            {renderInstalledAccessoryRows(installedPowerModules)}
          </>
        )}
        <button
          className="primary-button foundation-confirm"
          onClick={() => onSetStage("controller")}
        >
          Continue to Controller
        </button>
        <button
          className="stage-back-button"
          onClick={() => onSetStage("foundation")}
        >
          ← Back to Foundation
        </button>
      </>
    );
  }

  if (stage === "controller" && foundation) {
    const selectedControllerModule = selectedControllerDefinition
      ? hardwareRegistry.get(selectedControllerDefinition.id)
      : undefined;
    const selectedControllerElecTemplate =
      selectedControllerModule?.specs.electricalCatalogueProfile
        ?.electricalSpecTemplate;
    const selectedRemoteMeta = selectedControllerDefinition
      ? libraryStatus.remoteComponentsById[selectedControllerDefinition.id]
      : undefined;
    const controllerInterfaces =
      selectedControllerDefinition?.engineeringSpec?.interfaces;
    const controllerElec =
      selectedControllerDefinition?.engineeringSpec?.electrical;

    return (
      <>
        <div className="section-label">CONTROLLER SPECIFICATIONS</div>
        {selectedControllerDefinition ? (
          <div className="motor-spec-card">
            <div className="motor-spec-title">
              <span
                className="motor-card-icon"
                style={{ borderColor: selectedControllerDefinition.color }}
              >
                ▤
              </span>
              <div>
                <strong>{selectedControllerDefinition.name}</strong>
                <small>
                  {selectedControllerDefinition.controllerType}
                  {selectedRemoteMeta
                    ? ` · Hardware Library v${selectedRemoteMeta.version}`
                    : ""}
                </small>
              </div>
            </div>
            <div className="property-row">
              <span>Processor</span>
              <span>{selectedControllerDefinition.processor}</span>
            </div>
            <div className="property-row">
              <span>Clock speed</span>
              <span>{selectedControllerDefinition.clockMHz} MHz</span>
            </div>
            <div className="property-row">
              <span>Operating voltage</span>
              <span>{selectedControllerDefinition.operatingVoltage}</span>
            </div>
            {controllerElec?.inputVoltageRangeV && (
              <div className="property-row">
                <span>VIN range</span>
                <span>
                  {controllerElec.inputVoltageRangeV.minV}–
                  {controllerElec.inputVoltageRangeV.maxV}V
                </span>
              </div>
            )}
            {controllerInterfaces &&
              (controllerInterfaces.digitalIoPins !== undefined ||
                controllerInterfaces.pwmOutputs !== undefined ||
                controllerInterfaces.analogInputs !== undefined) && (
                <div className="property-row">
                  <span>I/O (Digital / PWM / ADC)</span>
                  <span>
                    {controllerInterfaces.digitalIoPins ?? 0} /{" "}
                    {controllerInterfaces.pwmOutputs ?? 0} /{" "}
                    {controllerInterfaces.analogInputs ?? 0}
                  </span>
                </div>
              )}
            {controllerInterfaces?.supportedProtocols &&
              controllerInterfaces.supportedProtocols.length > 0 && (
                <div className="property-row">
                  <span>Protocols</span>
                  <span>
                    {controllerInterfaces.supportedProtocols
                      .map((p) => p.toUpperCase())
                      .join(", ")}
                  </span>
                </div>
              )}
            <div className="property-row">
              <span>Dimensions (L × W × H)</span>
              <span>
                {formatDimensions(selectedControllerDefinition.dimensions, "mm", {
                  decimals: 1,
                })}
              </span>
            </div>
            <div className="property-row">
              <span>Weight</span>
              <span>
                {formatMass(selectedControllerDefinition.massKg, "g", {
                  decimals: 0,
                })}
              </span>
            </div>
            {selectedControllerElecTemplate &&
              selectedControllerElecTemplate.pins.length > 0 && (
                <div className="property-row">
                  <span>Defined pins</span>
                  <span>
                    {selectedControllerElecTemplate.pins
                      .slice(0, 6)
                      .map((p) => p.pinName)
                      .join(", ")}
                    {selectedControllerElecTemplate.pins.length > 6
                      ? ` (+${selectedControllerElecTemplate.pins.length - 6})`
                      : ""}
                  </span>
                </div>
              )}
            {selectedControllerElecTemplate &&
              selectedControllerElecTemplate.connectors.length > 0 && (
                <div className="property-row">
                  <span>Connectors</span>
                  <span>
                    {selectedControllerElecTemplate.connectors
                      .map((c) => c.name)
                      .join(", ")}
                  </span>
                </div>
              )}
            {selectedRemoteMeta &&
              selectedRemoteMeta.unsupportedCapabilities.length > 0 && (
                <div className="hwlib-capability-warning" role="note">
                  {selectedRemoteMeta.unsupportedCapabilities.join(" ")}
                </div>
              )}
          </div>
        ) : (
          <p className="builder-intro">
            Select a controller from the catalogue.
          </p>
        )}

        <div className="controller-install-status" role="status">
          {installedControllerDefinition
            ? `Installed: ${installedControllerDefinition.name}`
            : "No controller installed. Installation is optional."}
        </div>
        <button
          className="primary-button foundation-confirm"
          disabled={!selectedControllerDefinition}
          onClick={() => {
            if (selectedControllerCatalogueId) {
              onInstallController(selectedControllerCatalogueId);
            }
          }}
        >
          {installedController
            ? "Install / Replace Controller"
            : "Install Controller"}
        </button>
        <button
          className="danger-button controller-remove-button"
          disabled={!installedController}
          onClick={onRemoveController}
        >
          Remove Controller
        </button>
        {installedConnectivityModules.length > 0 && (
          <>
            <div className="section-label">
              CONNECTIVITY &amp; ADAPTERS ({installedConnectivityModules.length})
            </div>
            {renderInstalledAccessoryRows(installedConnectivityModules)}
          </>
        )}
        <button
          className="primary-button foundation-confirm"
          onClick={() => onSetStage("motors")}
        >
          Continue to Motors
        </button>
        <button
          className="stage-back-button"
          onClick={() => onSetStage("battery")}
        >
          ← Back to Battery
        </button>
      </>
    );
  }

  if (stage === "sensors" && foundation) {
    const selectedRemoteMeta = selectedSensorDefinition
      ? libraryStatus.remoteComponentsById[selectedSensorDefinition.id]
      : undefined;
    return (
      <>
        <div className="section-label">SENSOR SPECIFICATIONS</div>
        {selectedSensorDefinition ? (
          <div className="motor-spec-card">
            <div className="motor-spec-title">
              <span
                className="motor-card-icon"
                style={{ borderColor: selectedSensorDefinition.color }}
              >
                S
              </span>
              <div>
                <strong>{selectedSensorDefinition.name}</strong>
                <small>
                  {selectedSensorDefinition.sensorType}
                  {selectedRemoteMeta
                    ? ` · Hardware Library v${selectedRemoteMeta.version}`
                    : ""}
                </small>
              </div>
            </div>
            <p className="builder-intro">
              {selectedSensorDefinition.description}
            </p>
            <div className="property-row">
              <span>Interface</span>
              <span>{selectedSensorDefinition.interfaceProtocol}</span>
            </div>
            <div className="property-row">
              <span>Operating voltage</span>
              <span>{selectedSensorDefinition.operatingVoltage}</span>
            </div>
            <div className="property-row">
              <span>Range / specification</span>
              <span>{selectedSensorDefinition.rangeOrSpec}</span>
            </div>
            <div className="property-row">
              <span>Dimensions (L × W × H)</span>
              <span>
                {formatDimensions(selectedSensorDefinition.dimensions, "mm", {
                  decimals: 1,
                })}
              </span>
            </div>
            <div className="property-row">
              <span>Weight</span>
              <span>
                {formatMass(selectedSensorDefinition.massKg, "g", {
                  decimals: 0,
                })}
              </span>
            </div>
            {selectedRemoteMeta &&
              selectedRemoteMeta.unsupportedCapabilities.length > 0 && (
                <div className="hwlib-capability-warning" role="note">
                  {selectedRemoteMeta.unsupportedCapabilities.join(" ")}
                </div>
              )}
          </div>
        ) : (
          <p className="builder-intro">
            Select a sensor from the catalogue.
          </p>
        )}

        <button
          className="primary-button foundation-confirm"
          disabled={!selectedSensorDefinition}
          onClick={() => {
            if (selectedSensorCatalogueId) {
              onInstallSensor(selectedSensorCatalogueId);
            }
          }}
        >
          Install Sensor
        </button>

        <div className="section-label">
          INSTALLED SENSORS ({installedSensors.length})
        </div>
        {installedSensors.length > 0 ? (
          <div className="installed-sensor-list">
            {installedSensors.map((sensor) => (
              <div className="installed-motor" key={sensor.id}>
                <span>{sensor.name}</span>
                <button
                  type="button"
                  className="danger-button"
                  aria-label={`Remove ${sensor.name}`}
                  onClick={() => onRemoveSensor(sensor.id)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="builder-intro">No sensors installed.</p>
        )}
      </>
    );
  }

  if (stage === "motors") {
    const selectedRemoteMeta = selectedMotorDefinition
      ? libraryStatus.remoteComponentsById[selectedMotorDefinition.id]
      : undefined;
    return (
      <>
        <div className="section-label">MOUNTING CONFIGURATION</div>
        {selectedMotorDefinition ? (
          <div className="motor-spec-card">
            <div className="motor-spec-title">
              <span
                className="motor-card-icon"
                style={{ borderColor: selectedMotorDefinition.color }}
              >
                ⚙
              </span>
              <div>
                <strong>{selectedMotorDefinition.name}</strong>
                <small>
                  {selectedMotorDefinition.description}
                  {selectedRemoteMeta
                    ? ` · Hardware Library v${selectedRemoteMeta.version}`
                    : ""}
                </small>
              </div>
            </div>
            <div className="property-row">
              <span>Weight</span>
              <span>{selectedMotorDefinition.massKg.toFixed(2)} kg</span>
            </div>
            <div className="property-row">
              <span>RPM</span>
              <span>{selectedMotorDefinition.rpm}</span>
            </div>
            <div className="property-row">
              <span>Torque</span>
              <span>{selectedMotorDefinition.torque.toFixed(1)} N·m</span>
            </div>
            <div className="property-row">
              <span>Footprint</span>
              <span>
                {selectedMotorDefinition.mountingFootprint[0]} ×{" "}
                {selectedMotorDefinition.mountingFootprint[1]} m
              </span>
            </div>
            {selectedRemoteMeta &&
              selectedRemoteMeta.unsupportedCapabilities.length > 0 && (
                <div className="hwlib-capability-warning" role="note">
                  {selectedRemoteMeta.unsupportedCapabilities.join(" ")}
                </div>
              )}
          </div>
        ) : (
          <p className="builder-intro">Select a motor from the catalogue.</p>
        )}

        <div className="section-label">MOUNTING LOCATIONS</div>
        <div className="mount-zone-list">
          {motorMountZones.map((zone) => {
            const occupied = occupiedZoneIds.has(zone.id);
            return (
              <button
                key={zone.id}
                className={`mount-zone-item ${
                  selectedMountZoneId === zone.id ? "selected" : ""
                } ${occupied ? "occupied" : ""}`}
                onClick={() => onSelectMountZone(zone.id)}
              >
                <span>{zone.name}</span>
                <small>{occupied ? "Occupied" : "Available"}</small>
              </button>
            );
          })}
        </div>

        {selectedMountZoneId && (
          <div className="motor-actions">
            {occupiedZoneIds.has(selectedMountZoneId) ? (
              <>
                {selectedMotorDefinition && (
                  <button
                    className="primary-button"
                    onClick={() => onReplaceMotor(selectedMountZoneId)}
                  >
                    Replace Motor
                  </button>
                )}
                <button
                  className="danger-button"
                  onClick={() => onRemoveMotor(selectedMountZoneId)}
                >
                  Remove Motor
                </button>
                <button
                  className="secondary-button"
                  onClick={() => {
                    const currentMotor = mountedMotors.find(
                      (motor) => motor.mountingZoneId === selectedMountZoneId
                    );
                    const zone = motorMountZones.find(
                      (item) => item.id === selectedMountZoneId
                    );
                    if (!currentMotor || !zone) return;
                    const isBaseline =
                      Math.abs(currentMotor.rotation[1] - zone.rotation[1]) < 0.001;
                    onRotateMotor(
                      selectedMountZoneId,
                      isBaseline ? zone.rotation[1] + Math.PI : zone.rotation[1]
                    );
                  }}
                >
                  Rotate 180°
                </button>
              </>
            ) : (
              <button
                className="primary-button"
                disabled={!selectedMotorDefinition}
                onClick={onPlaceMotor}
              >
                Add Motor
              </button>
            )}
          </div>
        )}

        {structuralMotorCarriers.length > 0 && (
          <div className="workshop-mount-target">
            <div className="section-label">STRUCTURAL CARRIER MOUNTING</div>
            <label className="sim-select-field">
              <span>Structural Carrier</span>
              <select
                aria-label="Structural motor parent"
                value={activeMotorCarrier?.id ?? ""}
                onChange={(e) => {
                  setStructuralMotorParentId(e.target.value);
                  setStructuralMotorIfaceId("");
                }}
              >
                {structuralMotorCarriers.map((carrier) => (
                  <option key={carrier.id} value={carrier.id}>
                    {carrier.name}
                  </option>
                ))}
              </select>
            </label>
            {activeMotorCarrierInterfaces.length > 0 && (
              <label className="sim-select-field">
                <span>Mount Interface</span>
                <select
                  aria-label="Structural motor interface"
                  value={activeMotorCarrierIface?.id ?? ""}
                  onChange={(e) => setStructuralMotorIfaceId(e.target.value)}
                >
                  {activeMotorCarrierInterfaces.map((iface) => (
                    <option key={iface.id} value={iface.id}>
                      {iface.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              className="secondary-button"
              disabled={!selectedMotorDefinition || !activeMotorCarrier}
              onClick={() => {
                if (!activeMotorCarrier) return;
                onMountMotorToParent(
                  activeMotorCarrier.id,
                  activeMotorCarrierIface?.id
                );
              }}
            >
              Mount {selectedMotorDefinition?.name ?? "Motor"} on Structure
            </button>
          </div>
        )}

        <div className="section-label">
          INSTALLED MOTORS ({mountedMotors.length})
        </div>
        {mountedMotors.length ? (
          mountedMotors.map((motor) => (
            <div className="installed-motor" key={motor.id}>
              <span>{motor.name}</span>
              <small>{getMotorLocationLabel(motor)}</small>
            </div>
          ))
        ) : (
          <p className="builder-intro">No motors installed.</p>
        )}

        {installedAuxiliaryActuators.length > 0 && (
          <>
            <div className="section-label">
              AUXILIARY ACTUATORS ({installedAuxiliaryActuators.length})
            </div>
            {renderInstalledAccessoryRows(installedAuxiliaryActuators)}
          </>
        )}

        {installedMotorDrivers.length > 0 && (
          <>
            <div className="section-label">
              MOTOR DRIVERS ({installedMotorDrivers.length})
            </div>
            {renderInstalledAccessoryRows(installedMotorDrivers)}
          </>
        )}

        <button
          className="primary-button foundation-confirm"
          onClick={() => onSetStage("wheels")}
        >
          Continue to Wheels
        </button>
      </>
    );
  }

  if (stage === "wheels") {
    return (
      <>
        <div className="section-label">WHEEL SPECIFICATIONS</div>
        {selectedWheelDefinition ? (
          <div className="motor-spec-card">
            <div className="motor-spec-title">
              <span className="wheel-card-icon">◉</span>
              <div>
                <strong>{selectedWheelDefinition.name}</strong>
                <small>{selectedWheelDefinition.description}</small>
              </div>
            </div>
            <div className="property-row">
              <span>Category</span>
              <span>{selectedWheelDefinition.category}</span>
            </div>
            <div className="property-row">
              <span>Diameter</span>
              <span>
                {formatLength(selectedWheelDefinition.diameter, "cm", {
                  decimals: 0,
                })}
              </span>
            </div>
            <div className="property-row">
              <span>Width</span>
              <span>
                {formatLength(selectedWheelDefinition.width, "cm", {
                  decimals: 1,
                })}
              </span>
            </div>
            <div className="property-row">
              <span>Weight</span>
              <span>
                {formatMass(selectedWheelDefinition.massKg, "kg", {
                  decimals: 2,
                })}
              </span>
            </div>
            <small className="spec-disclaimer">
              Placeholder simulation specifications, not manufacturer verified.
            </small>
          </div>
        ) : (
          <p className="builder-intro">
            Choose a wheel type from the catalogue.
          </p>
        )}

        {selectedWheelDefinition && (
          <>
            <div className="section-label">WHEEL CUSTOMIZATION</div>
            <div className="wheel-dimension-control">
              <div className="wheel-dimension-heading">
                <label htmlFor="wheel-diameter">Diameter</label>
                <span>{selectedWheelDiameterCm.toFixed(1)} cm</span>
              </div>
              <div className="wheel-dimension-inputs">
                <input
                  id="wheel-diameter"
                  aria-label="Wheel diameter in centimeters"
                  type="number"
                  min={8}
                  max={60}
                  step={0.1}
                  value={selectedWheelDiameterCm}
                  onChange={(event) => {
                    if (event.target.value === "") return;
                    const value = Number(event.target.value);
                    if (Number.isFinite(value)) {
                      onUpdateSelectedWheelDimensions({ diameterCm: value });
                    }
                  }}
                />
                <span>cm</span>
              </div>
              <input
                className="wheel-dimension-slider"
                aria-label="Wheel diameter slider"
                type="range"
                min={8}
                max={60}
                step={0.5}
                value={selectedWheelDiameterCm}
                onChange={(event) =>
                  onUpdateSelectedWheelDimensions({
                    diameterCm: Number(event.target.value),
                  })
                }
              />
              <div className="wheel-dimension-limits">
                <span>8 cm</span>
                <span>60 cm</span>
              </div>
            </div>

            <div className="wheel-dimension-control">
              <div className="wheel-dimension-heading">
                <label htmlFor="wheel-width">Width</label>
                <span>{selectedWheelWidthCm.toFixed(1)} cm</span>
              </div>
              <div className="wheel-dimension-inputs">
                <input
                  id="wheel-width"
                  aria-label="Wheel width in centimeters"
                  type="number"
                  min={3}
                  max={20}
                  step={0.1}
                  value={selectedWheelWidthCm}
                  onChange={(event) => {
                    if (event.target.value === "") return;
                    const value = Number(event.target.value);
                    if (Number.isFinite(value)) {
                      onUpdateSelectedWheelDimensions({ widthCm: value });
                    }
                  }}
                />
                <span>cm</span>
              </div>
              <input
                className="wheel-dimension-slider"
                aria-label="Wheel width slider"
                type="range"
                min={3}
                max={20}
                step={0.1}
                value={selectedWheelWidthCm}
                onChange={(event) =>
                  onUpdateSelectedWheelDimensions({
                    widthCm: Number(event.target.value),
                  })
                }
              />
              <div className="wheel-dimension-limits">
                <span>3 cm</span>
                <span>20 cm</span>
              </div>
            </div>
          </>
        )}

        <div className="section-label">
          ASSIGN TO MOTOR ({mountedMotors.length} INSTALLED)
        </div>
        {mountedMotors.length ? (
          <div className="wheel-motor-list">
            {mountedMotors.map((motor) => {
              const assignment = wheelByMotorId.get(motor.id);
              const motorDefinition = motorCatalogue.find(
                (item) => item.id === motor.motorCatalogueId
              );
              const compatible = Boolean(
                selectedWheelDefinition &&
                  isWheelDefinitionCompatibleWithMotor(
                    selectedWheelDefinition,
                    motor
                  )
              );
              return (
                <button
                  key={motor.id}
                  className={`wheel-motor-card ${
                    selectedWheelMotorId === motor.id ? "selected" : ""
                  }`}
                  onClick={() => onSelectWheelMotor(motor.id)}
                >
                  <span>
                    <strong>{motorDefinition?.name ?? motor.name}</strong>
                    <small>{getMotorLocationLabel(motor)}</small>
                  </span>
                  <small className={assignment ? "assignment-installed" : ""}>
                    {assignment
                      ? `${assignment.name} · Replace`
                      : selectedWheelDefinition && !compatible
                        ? "Not compatible"
                        : "Unassigned"}
                  </small>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="builder-intro">
            Install at least one motor in the Motors stage before assigning wheels.
          </p>
        )}

        {selectedWheelMotor && (
          <div className="wheel-assignment-actions">
            <div className="assignment-target">
              Selected motor:{" "}
              <strong>
                {selectedWheelMotorDefinition?.name ?? selectedWheelMotor.name}
              </strong>
            </div>
            {selectedWheelDefinition &&
              !isWheelDefinitionCompatibleWithMotor(
                selectedWheelDefinition,
                selectedWheelMotor
              ) && (
                <p className="compatibility-warning">
                  This wheel is not compatible with the selected motor shaft specification.
                </p>
              )}
            <button
              className="primary-button"
              disabled={
                !selectedWheelDefinition ||
                !isWheelDefinitionCompatibleWithMotor(
                  selectedWheelDefinition,
                  selectedWheelMotor
                )
              }
              onClick={() => onAssignWheel(selectedWheelMotor.id)}
            >
              {selectedMotorWheel ? "Replace Wheel" : "Mount Wheel"}
            </button>
            {selectedMotorWheel && (
              <button
                className="danger-button"
                onClick={() => onRemoveWheel(selectedWheelMotor.id)}
              >
                Remove Wheel
              </button>
            )}
          </div>
        )}

        <div className="section-label">
          PASSIVE ROLLING CORNERS (FOR 2-MOTOR 4WD)
        </div>
        <p className="builder-intro">
          Optional: mount unpowered rolling wheels on empty corner zones when driving 4 wheels with 2 DC motors.
        </p>
        {onMountPassiveWheel && (
          <div className="mount-zone-list">
            {motorMountZones.map((zone) => {
              const hasMotor = mountedMotors.some(
                (motor) => motor.mountingZoneId === zone.id
              );
              const passiveWheel = mountedWheels.find(
                (wheel) => wheel.mountingZoneId === zone.id
              );
              return (
                <div className="mount-zone-item" key={`passive-${zone.id}`}>
                  <span>{zone.name}</span>
                  {passiveWheel ? (
                    <button
                      type="button"
                      className="danger-button"
                      onClick={() => onRemoveWheel(passiveWheel.id)}
                    >
                      Remove Passive Wheel
                    </button>
                  ) : hasMotor ? (
                    <small>Driven by motor</small>
                  ) : (
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={!selectedWheelDefinition}
                      onClick={() => onMountPassiveWheel(zone.id)}
                    >
                      + Mount Passive Wheel
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="section-label">
          INSTALLED WHEELS ({mountedWheels.length})
        </div>
        {mountedMotors.map((motor) => {
          const wheel = wheelByMotorId.get(motor.id);
          return (
            <div className="installed-motor" key={motor.id}>
              <span>{wheel?.name ?? "No wheel assigned"}</span>
              <small>{getMotorLocationLabel(motor)}</small>
            </div>
          );
        })}
        {mountedWheels
          .filter((wheel) =>
            mountedMotors.every(
              (motor) => wheelByMotorId.get(motor.id)?.id !== wheel.id
            )
          )
          .map((passiveWheel) => (
            <div className="installed-motor" key={passiveWheel.id}>
              <span>{passiveWheel.name}</span>
              <small>{passiveWheel.mountingZoneId ?? "Passive Axle"}</small>
            </div>
          ))}

        <button
          className="primary-button foundation-confirm"
          onClick={() => onSetStage("drivetrain")}
        >
          Continue to Drivetrain
        </button>
        <button
          className="stage-back-button"
          onClick={() => onSetStage("motors")}
        >
          ← Back to Motors
        </button>
      </>
    );
  }

  if (stage === "completed" && foundation) {
    return (
      <CompletedBuildSummary
        projectName={projectName}
        foundation={foundation}
        parts={parts}
        connections={connections}
        electricalConnections={electricalConnections}
        installedBatteryDefinition={installedBatteryDefinition}
        installedControllerDefinition={installedControllerDefinition}
        mountedMotors={mountedMotors}
        mountedWheels={mountedWheels}
        wheelByMotorId={wheelByMotorId}
        drivetrain={drivetrain}
        poweredWheelAssemblies={poweredWheelAssemblies}
        performanceProfile={performanceProfile}
        stabilityProfile={stabilityProfile}
        inertiaProfile={inertiaProfile}
        getMotorLocationLabel={getMotorLocationLabel}
        onSetStage={onSetStage}
      />
    );
  }

  return (
    <div className="placeholder-content">
      <div className="placeholder-icon">▣</div>
      <p>Start a build to configure your foundation.</p>
    </div>
  );
}
