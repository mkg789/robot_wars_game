import { useState } from "react";
import {
  useBatteryCatalogue,
  useControllerCatalogue,
  useHardwareLibraryStatus,
  useMotorCatalogue,
  useSensorCatalogue,
  useWheelCatalogue,
} from "../../hardware";
import type { AssemblyValidationReport } from "../../features/robot-builder/logic/assemblyValidation";
import type { DrivetrainValidation } from "../../features/robot-builder/logic/drivetrain";
import { formatLength } from "../../features/robot-builder/logic/formatters";
import type {
  BatteryDefinition,
  BuildStage,
  ControllerDefinition,
  DrivetrainConfiguration,
  FoundationConfig,
  ImportedEngineeringProperties,
  ImportedMeshTransform,
  MeshAssetInspection,
  CustomCollisionConfig,
  ProceduralFoundationArchitectureId,
  ProceduralFoundationConfig,
  RobotConnection,
  RobotPart,
  BatteryCatalogueId,
  ControllerCatalogueId,
  SensorCatalogueId,
  FoundationModelId,
  MotorCatalogueId,
  StructuralCatalogueId,
  WheelCatalogueId,
} from "../../features/robot-builder/types/robot.types";
import { AssemblyHierarchyTree } from "./AssemblyHierarchyTree";
import type { ElectricalConnection } from "../../features/electrical/types/electrical.types";
import FoundationStagePanel from "./FoundationStagePanel";
import { HardwareLibraryStatusBadge } from "./HardwareLibraryStatusBadge";
import { MvpChecklistCard } from "./MvpChecklistCard";
import StructureStagePanel from "./StructureStagePanel";

export interface WorkshopLeftPanelProps {
  readonly stage: BuildStage;
  readonly foundation: FoundationConfig | null;
  readonly parts: RobotPart[];
  readonly connections: RobotConnection[];
  readonly drivetrain: DrivetrainConfiguration;
  readonly selectedPart: RobotPart | null;
  readonly selectedId: string | null;
  readonly hiddenPartIdSet: Set<string>;
  readonly childrenByParent: Map<string, RobotPart[]>;
  readonly anchoredRootParts: RobotPart[];
  readonly unattachedRootParts: RobotPart[];
  readonly validationReport: AssemblyValidationReport;
  readonly drivetrainValidation: DrivetrainValidation;
  readonly selectedStructuralCatalogueId: StructuralCatalogueId | null;
  readonly selectedBatteryCatalogueId: BatteryCatalogueId | null;
  readonly selectedControllerCatalogueId: ControllerCatalogueId | null;
  readonly selectedSensorCatalogueId: SensorCatalogueId | null;
  readonly selectedMotorCatalogueId: MotorCatalogueId | null;
  readonly selectedWheelCatalogueId: WheelCatalogueId | null;
  readonly installedBatteryDefinition: BatteryDefinition | undefined;
  readonly installedControllerDefinition: ControllerDefinition | undefined;
  readonly onSetStage: (stage: BuildStage) => void;
  readonly onResetRightTabToStage: () => void;
  readonly onSelectHierarchyPart: (partId: string) => void;
  readonly onTogglePartVisibility: (partId: string) => void;
  readonly onDeletePart: (partId: string) => void;
  readonly onSelectFoundationModel: (modelId: FoundationModelId) => void;
  readonly onConfigureProcedural: (
    patch: Partial<ProceduralFoundationConfig> & {
      architecture?: ProceduralFoundationArchitectureId;
    }
  ) => void;
  readonly onResetProcedural: (architecture?: ProceduralFoundationArchitectureId) => void;
  readonly onImportFoundationStl: (params: {
    assetId: string;
    fileName: string;
    inspection: MeshAssetInspection;
    transform: ImportedMeshTransform;
    engineering: ImportedEngineeringProperties;
    collision: CustomCollisionConfig;
    name?: string;
  }) => void;
  readonly onSelectStructuralCatalogueItem: (id: StructuralCatalogueId) => void;
  readonly onAddStructuralPart: (
    id: StructuralCatalogueId,
    options?: {
      parentId?: string;
      parentInterfaceId?: string;
      childInterfaceId?: string;
    }
  ) => string | null;
  readonly onReplaceStructuralPart: (partId: string, id: StructuralCatalogueId) => void;
  readonly onDuplicatePart: (partId: string) => string | null;
  readonly onImportStructuralStl: (params: {
    assetId: string;
    fileName: string;
    inspection: MeshAssetInspection;
    transform: ImportedMeshTransform;
    engineering: ImportedEngineeringProperties;
    collision: CustomCollisionConfig;
    name?: string;
    parentId?: string;
    parentInterfaceId?: string;
  }) => string | null;
  readonly onSelectBatteryCatalogueItem: (id: BatteryCatalogueId) => void;
  readonly onSelectControllerCatalogueItem: (id: ControllerCatalogueId) => void;
  readonly onSelectSensorCatalogueItem: (id: SensorCatalogueId) => void;
  readonly onSelectMotorCatalogueItem: (id: MotorCatalogueId) => void;
  readonly onSelectWheelCatalogueItem: (id: WheelCatalogueId) => void;
  readonly projectName?: string;
  readonly electricalConnections?: readonly ElectricalConnection[];
  readonly onOpenElectricalWorkspace?: () => void;
  readonly onOpenValidation?: () => void;
}

const BUILD_STEPS = [
  { id: "foundation", label: "Foundation", num: 1 },
  { id: "structure", label: "Structure", num: 2 },
  { id: "battery", label: "Battery", num: 3 },
  { id: "controller", label: "Controller", num: 4 },
  { id: "motors", label: "Motors", num: 5 },
  { id: "wheels", label: "Wheels", num: 6 },
  { id: "drivetrain", label: "Drivetrain", num: 7 },
  { id: "sensors", label: "Sensors", num: 8 },
] as const;

const BUILD_STAGE_ORDER: readonly BuildStage[] = [
  "foundation",
  "structure",
  "battery",
  "controller",
  "motors",
  "wheels",
  "drivetrain",
  "sensors",
  "completed",
];

export function WorkshopLeftPanel({
  stage,
  foundation,
  parts,
  connections,
  drivetrain,
  selectedPart,
  selectedId,
  hiddenPartIdSet,
  childrenByParent,
  anchoredRootParts,
  unattachedRootParts,
  validationReport,
  drivetrainValidation,
  selectedStructuralCatalogueId,
  selectedBatteryCatalogueId,
  selectedControllerCatalogueId,
  selectedSensorCatalogueId,
  selectedMotorCatalogueId,
  selectedWheelCatalogueId,
  installedBatteryDefinition,
  installedControllerDefinition,
  onSetStage,
  onResetRightTabToStage,
  onSelectHierarchyPart,
  onTogglePartVisibility,
  onDeletePart,
  onSelectFoundationModel,
  onConfigureProcedural,
  onResetProcedural,
  onImportFoundationStl,
  onSelectStructuralCatalogueItem,
  onAddStructuralPart,
  onReplaceStructuralPart,
  onDuplicatePart,
  onImportStructuralStl,
  onSelectBatteryCatalogueItem,
  onSelectControllerCatalogueItem,
  onSelectSensorCatalogueItem,
  onSelectMotorCatalogueItem,
  onSelectWheelCatalogueItem,
  projectName = "Untitled Robot",
  electricalConnections = [],
  onOpenElectricalWorkspace,
  onOpenValidation,
}: WorkshopLeftPanelProps) {
  const batteryCatalogue = useBatteryCatalogue();
  const controllerCatalogue = useControllerCatalogue();
  const motorCatalogue = useMotorCatalogue();
  const sensorCatalogue = useSensorCatalogue();
  const wheelCatalogue = useWheelCatalogue();
  const libraryStatus = useHardwareLibraryStatus();
  const [collapsedPartIds, setCollapsedPartIds] = useState<Set<string>>(
    () => new Set()
  );

  return (
    <aside className="left-panel">
      <div className="panel-content">
        <div className="builder-steps">
          {BUILD_STEPS.map((step) => {
            const currentIdx = BUILD_STAGE_ORDER.indexOf(stage);
            const stepIdx = BUILD_STAGE_ORDER.indexOf(step.id);
            const isComplete = stepIdx < currentIdx;
            const isClickable =
              step.id === "foundation" || Boolean(foundation?.confirmed);
            return (
              <button
                key={step.id}
                type="button"
                disabled={!isClickable}
                aria-current={stage === step.id ? "step" : undefined}
                className={`builder-step ${stage === step.id ? "active" : isComplete ? "complete" : ""}`}
                onClick={() => {
                  if (isClickable) {
                    onSetStage(step.id);
                    onResetRightTabToStage();
                  }
                }}
              >
                <span>{step.num}</span>
                {step.label}
              </button>
            );
          })}
        </div>

        {stage === "foundation" && foundation ? (
          <FoundationStagePanel
            foundation={foundation}
            onSelectFoundationModel={onSelectFoundationModel}
            onConfigureProcedural={onConfigureProcedural}
            onResetProcedural={onResetProcedural}
            onImportFoundationStl={onImportFoundationStl}
          />
        ) : stage === "structure" ? (
          <>
            <HardwareLibraryStatusBadge />
            <StructureStagePanel
            parts={parts}
            foundation={foundation}
            selectedPart={selectedPart}
            selectedCatalogueId={selectedStructuralCatalogueId}
            onSelectCatalogueItem={onSelectStructuralCatalogueItem}
            onAddStructuralPart={onAddStructuralPart}
            onReplaceStructuralPart={onReplaceStructuralPart}
            onDuplicatePart={onDuplicatePart}
            onImportStructuralStl={onImportStructuralStl}
            onContinueToBattery={() => onSetStage("battery")}
            onBackToFoundation={() => onSetStage("foundation")}
          />
          </>
        ) : stage === "battery" ? (
          <>
            <HardwareLibraryStatusBadge />
            <div className="section-label">BATTERY CATALOGUE</div>
            <p className="builder-intro">
              Choose an optional battery to install on the foundation.
            </p>
            <div className="motor-list">
              {batteryCatalogue.map((battery) => {
                const remoteMeta = libraryStatus.remoteComponentsById[battery.id];
                return (
                  <button
                    key={battery.id}
                    type="button"
                    aria-pressed={selectedBatteryCatalogueId === battery.id}
                    className={`motor-card ${
                      selectedBatteryCatalogueId === battery.id ? "selected" : ""
                    }`}
                    onClick={() => onSelectBatteryCatalogueItem(battery.id)}
                  >
                    <span
                      className="motor-card-icon"
                      style={{ borderColor: battery.color }}
                    >
                      ▰
                    </span>
                    <span>
                      <strong>{battery.name}</strong>
                      <small>
                        {battery.voltage}V · {battery.capacityMah}mAh
                        {remoteMeta ? ` · Library v${remoteMeta.version}` : ""}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="battery-install-status" role="status">
              {installedBatteryDefinition
                ? `${installedBatteryDefinition.name} installed`
                : "No battery installed"}
            </div>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("controller")}
            >
              Continue to Controller
            </button>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("foundation")}
            >
              ← Back to Foundation
            </button>
          </>
        ) : stage === "controller" ? (
          <>
            <HardwareLibraryStatusBadge />
            <div className="section-label">CONTROLLER CATALOGUE</div>
            <p className="builder-intro">
              Choose an optional controller board for the robot.
            </p>
            <div className="motor-list">
              {controllerCatalogue.map((controller) => {
                const remoteMeta = libraryStatus.remoteComponentsById[controller.id];
                return (
                  <button
                    key={controller.id}
                    type="button"
                    aria-pressed={selectedControllerCatalogueId === controller.id}
                    className={`motor-card ${
                      selectedControllerCatalogueId === controller.id
                        ? "selected"
                        : ""
                    }`}
                    onClick={() => onSelectControllerCatalogueItem(controller.id)}
                  >
                    <span
                      className="motor-card-icon"
                      style={{ borderColor: controller.color }}
                    >
                      ▤
                    </span>
                    <span>
                      <strong>{controller.name}</strong>
                      <small>
                        {controller.controllerType}
                        {remoteMeta ? ` · Library v${remoteMeta.version}` : ""}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="controller-install-status" role="status">
              {installedControllerDefinition
                ? `${installedControllerDefinition.name} installed`
                : "No controller installed"}
            </div>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("battery")}
            >
              ← Back to Battery
            </button>
          </>
        ) : stage === "motors" ? (
          <>
            <HardwareLibraryStatusBadge />
            <div className="section-label">MOTOR CATALOGUE</div>
            <div className="motor-list">
              {motorCatalogue.map((motor) => {
                const remoteMeta = libraryStatus.remoteComponentsById[motor.id];
                return (
                  <button
                    key={motor.id}
                    type="button"
                    aria-pressed={selectedMotorCatalogueId === motor.id}
                    className={`motor-card ${
                      selectedMotorCatalogueId === motor.id ? "selected" : ""
                    }`}
                    onClick={() => onSelectMotorCatalogueItem(motor.id)}
                  >
                    <span
                      className="motor-card-icon"
                      style={{ borderColor: motor.color }}
                    >
                      ⚙
                    </span>
                    <span>
                      <strong>{motor.name}</strong>
                      <small>
                        {motor.rpm} RPM · {motor.torque.toFixed(1)} N·m
                        {remoteMeta ? ` · Library v${remoteMeta.version}` : ""}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("controller")}
            >
              ← Back to Controller
            </button>
          </>
        ) : stage === "wheels" ? (
          <>
            <HardwareLibraryStatusBadge />
            <div className="section-label">WHEEL CATALOGUE</div>
            <div className="wheel-list">
              {wheelCatalogue.map((wheel) => {
                const remoteMeta = libraryStatus.remoteComponentsById[wheel.id];
                return (
                  <button
                    key={wheel.id}
                    type="button"
                    aria-pressed={selectedWheelCatalogueId === wheel.id}
                    className={`wheel-card ${
                      selectedWheelCatalogueId === wheel.id ? "selected" : ""
                    }`}
                    onClick={() => onSelectWheelCatalogueItem(wheel.id)}
                  >
                    <span className="wheel-card-icon">◉</span>
                    <span>
                      <strong>{wheel.name}</strong>
                      <small>
                        {formatLength(wheel.diameter, "cm", { decimals: 0 })} ×{" "}
                        {formatLength(wheel.width, "cm", { decimals: 1 })} ·{" "}
                        {wheel.category}
                        {remoteMeta ? ` · Library v${remoteMeta.version}` : ""}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("motors")}
            >
              ← Back to Motors
            </button>
          </>
        ) : stage === "drivetrain" ? (
          <>
            <div className="section-label">DRIVETRAIN CONFIGURATION</div>
            <p className="builder-intro">
              Map mounted motor and wheel assemblies to the left and right
              drive groups.
            </p>
            <div
              className={`drivetrain-status ${
                drivetrainValidation.isValid ? "valid" : "invalid"
              }`}
              role="status"
            >
              {drivetrainValidation.isValid
                ? "Configuration ready"
                : "Configuration needs attention"}
            </div>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("wheels")}
            >
              ← Back to Wheels
            </button>
          </>
        ) : stage === "sensors" ? (
          <>
            <HardwareLibraryStatusBadge />
            <div className="section-label">SENSOR CATALOGUE</div>
            <p className="builder-intro">
              Choose sensors to add sensing capabilities to your robot.
            </p>
            <div className="motor-list">
              {sensorCatalogue.map((sensor) => {
                const remoteMeta = libraryStatus.remoteComponentsById[sensor.id];
                return (
                  <button
                    key={sensor.id}
                    type="button"
                    aria-pressed={selectedSensorCatalogueId === sensor.id}
                    className={`motor-card ${
                      selectedSensorCatalogueId === sensor.id ? "selected" : ""
                    }`}
                    onClick={() => onSelectSensorCatalogueItem(sensor.id)}
                  >
                    <span
                      className="motor-card-icon"
                      style={{ borderColor: sensor.color }}
                    >
                      S
                    </span>
                    <span>
                      <strong>{sensor.name}</strong>
                      <small>
                        {sensor.sensorType}
                        {remoteMeta ? ` · Library v${remoteMeta.version}` : ""}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("drivetrain")}
            >
              ← Back to Drivetrain
            </button>
          </>
        ) : stage === "completed" ? (
          <>
            <div className="section-label">BUILD COMPLETE</div>
            <p className="builder-intro">
              Your robot configuration is ready to review.
            </p>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("wheels")}
            >
              ← Edit Wheels
            </button>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("motors")}
            >
              ← Edit Motors
            </button>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("drivetrain")}
            >
              ← Edit Drivetrain
            </button>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("foundation")}
            >
              ← Edit Foundation
            </button>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("structure")}
            >
              ← Edit Structure
            </button>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("battery")}
            >
              ← Edit Battery
            </button>
            <button
              type="button"
              className="stage-back-button"
              onClick={() => onSetStage("controller")}
            >
              ← Edit Controller
            </button>
          </>
        ) : (
          <div className="placeholder-content">
            <p>Start a new robot build to continue.</p>
          </div>
        )}
        {stage === "foundation" && !foundation && (
          <>
            <div className="section-label">NEW ROBOT</div>
            <p className="builder-intro">
              Choose the foundation that will support your motors and wheels.
            </p>
          </>
        )}
      </div>
      <MvpChecklistCard
        projectName={projectName}
        foundation={foundation}
        parts={parts}
        connections={connections}
        drivetrain={drivetrain}
        electricalConnections={electricalConnections}
        validationReport={validationReport}
        remoteComponentIds={new Set(Object.keys(libraryStatus.remoteComponentsById))}
        onSetStage={onSetStage}
        onResetRightTabToStage={onResetRightTabToStage}
        onOpenElectricalWorkspace={onOpenElectricalWorkspace}
        onOpenValidation={onOpenValidation}
      />
      <div className="panel-heading">
        ROBOT STRUCTURE ({parts.length})
      </div>

      <AssemblyHierarchyTree
        parts={parts}
        connections={connections}
        drivetrain={drivetrain}
        childrenByParent={childrenByParent}
        anchoredRootParts={anchoredRootParts}
        unattachedRootParts={unattachedRootParts}
        hiddenPartIdSet={hiddenPartIdSet}
        collapsedPartIds={collapsedPartIds}
        setCollapsedPartIds={setCollapsedPartIds}
        selectedId={selectedId}
        validationReport={validationReport}
        onSelectPart={onSelectHierarchyPart}
        onToggleVisibility={onTogglePartVisibility}
        onDeletePart={onDeletePart}
      />

      <div className="panel-footer">
        <div className="footer-label">
          BUILD STATUS
        </div>

        <div className="build-status">
          <span className="status-dot" />
          Editable Objects
        </div>
      </div>
    </aside>
  );
}
