import type {
  ElectricalConnection,
  ElectricalValidationReport,
} from "../electrical/types/electrical.types";
import { hardwareRegistry } from "../../hardware";
import { generateRobotBom, type RobotBomReport } from "../bom/bomGenerator";
import { validateDrivetrain } from "../robot-builder/logic/drivetrain";
import type { AssemblyValidationReport } from "../robot-builder/logic/assemblyValidation";
import type {
  BuildStage,
  DrivetrainConfiguration,
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../robot-builder/types/robot.types";
import { resolvePartElectricalSpec } from "../electrical/logic/electricalComponentAdapters";

export type MvpStepStatus = "done" | "attention" | "missing";

export type MvpGuideAction =
  | { readonly kind: "stage"; readonly stage: BuildStage }
  | { readonly kind: "workspace"; readonly mode: "electrical" | "simulation" }
  | { readonly kind: "validation" };

export interface MvpChecklistStep {
  readonly id: string;
  readonly label: string;
  readonly status: MvpStepStatus;
  readonly detail: string;
  readonly action: MvpGuideAction;
}

export interface MvpWorkflowChecklist {
  readonly completedCount: number;
  readonly totalCount: number;
  readonly isReady: boolean;
  readonly nextStep: MvpChecklistStep | null;
  readonly steps: readonly MvpChecklistStep[];
  readonly bom: RobotBomReport;
}

/**
 * Evaluates live assembly progress toward the commercial 4WD obstacle-avoiding
 * hobbyist robot MVP configuration using actual installed component specs.
 */
export function evaluateFourWheelMvpChecklist(params: {
  readonly projectName: string;
  readonly foundation: FoundationConfig | null;
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly drivetrain: DrivetrainConfiguration;
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly validationReport: AssemblyValidationReport;
  readonly electricalReport?: ElectricalValidationReport;
  readonly remoteComponentIds?: ReadonlySet<string>;
}): MvpWorkflowChecklist {
  const {
    projectName,
    foundation,
    parts,
    connections,
    drivetrain,
    electricalConnections,
    validationReport,
    electricalReport,
    remoteComponentIds,
  } = params;

  const bom = generateRobotBom({
    projectName,
    parts,
    foundation,
    remoteComponentIds,
  });

  const batteries = parts.filter((p) => p.type === "Battery");
  const controllers = parts.filter((p) => p.type === "Controller");
  const motors = parts.filter((p) => p.type === "Motor");
  const wheels = parts.filter((p) => p.type === "Wheel");
  const sensors = parts.filter((p) => p.type === "Sensor");
  const ultrasonicSensors = sensors.filter((s) => {
    const simKind = s.sensorCatalogueId
      ? hardwareRegistry.get(s.sensorCatalogueId)?.specs.sensorProfile
          ?.simulationKind
      : undefined;
    return (
      simKind === "ultrasonic" ||
      s.name.toLowerCase().includes("ultrasonic") ||
      (s.sensorCatalogueId?.includes("sr04") ?? false) ||
      (s.sensorCatalogueId?.includes("ultrasonic") ?? false)
    );
  });

  const motorDrivers = parts.filter(
    (p) => resolvePartElectricalSpec(p)?.componentType === "motor-driver"
  );

  const dv = validateDrivetrain(drivetrain, parts, connections, foundation);

  const elecErrors = electricalReport?.errorCount ?? 0;
  const elecWarnings = electricalReport?.warningCount ?? 0;

  const steps: MvpChecklistStep[] = [
    {
      id: "mvp-chassis",
      label: "1. Chassis / Foundation",
      status: !foundation
        ? "missing"
        : foundation.confirmed
          ? "done"
          : "attention",
      detail: !foundation
        ? "Select and confirm your 4WD chassis foundation."
        : foundation.confirmed
          ? "Chassis dimensions confirmed."
          : "Confirm foundation dimensions to unlock mounting.",
      action: { kind: "stage", stage: "foundation" },
    },
    {
      id: "mvp-battery",
      label: "2. Battery Pack",
      status: batteries.length > 0 ? "done" : "missing",
      detail:
        batteries.length > 0
          ? `${batteries[0].name} installed.`
          : "Install a compatible battery pack (e.g. 7.4V 2S Li-Ion).",
      action: { kind: "stage", stage: "battery" },
    },
    {
      id: "mvp-controller",
      label: "3. Microcontroller",
      status: controllers.length > 0 ? "done" : "missing",
      detail:
        controllers.length > 0
          ? `${controllers[0].name} installed.`
          : "Install a microcontroller (e.g. Arduino Mega 2560).",
      action: { kind: "stage", stage: "controller" },
    },
    {
      id: "mvp-motors",
      label: "4. Drive Motors (2 or 4 DC)",
      status:
        motors.length === 2 || motors.length === 4
          ? "done"
          : motors.length > 0
            ? "attention"
            : "missing",
      detail:
        motors.length === 2 || motors.length === 4
          ? `${motors.length} DC drive motors installed.`
          : motors.length > 0
            ? `${motors.length} motor(s) installed; install 2 (for 2-motor 4WD) or 4 (for 4-motor 4WD).`
            : "Mount 2 or 4 DC gearmotors onto chassis corners.",
      action: { kind: "stage", stage: "motors" },
    },
    {
      id: "mvp-wheels",
      label: "5. Four Wheels",
      status:
        wheels.length === 4
          ? "done"
          : wheels.length > 0
            ? "attention"
            : "missing",
      detail:
        wheels.length === 4
          ? "All 4 wheels mounted cleanly."
          : `${wheels.length}/4 wheels mounted (${motors.length === 2 ? "2 powered + 2 passive" : "4 powered"}).`,
      action: { kind: "stage", stage: "wheels" },
    },
    {
      id: "mvp-drivetrain",
      label: "6. Drivetrain Mapping",
      status:
        dv.isValid && wheels.length === 4
          ? "done"
          : dv.isValid
            ? "attention"
            : "missing",
      detail:
        dv.isValid && wheels.length === 4
          ? `${drivetrain.type} active across 4 wheels.`
          : dv.errors[0] ?? "Assign powered wheels in Drivetrain stage.",
      action: { kind: "stage", stage: "drivetrain" },
    },
    {
      id: "mvp-ultrasonic",
      label: "7. Ultrasonic Sensor",
      status:
        ultrasonicSensors.length > 0
          ? "done"
          : sensors.length > 0
            ? "attention"
            : "missing",
      detail:
        ultrasonicSensors.length > 0
          ? `${ultrasonicSensors[0].name} mounted.`
          : "Install a front ultrasonic distance sensor (e.g. HC-SR04).",
      action: { kind: "stage", stage: "sensors" },
    },
    {
      id: "mvp-driver",
      label: "8. Motor Driver",
      status: motorDrivers.length > 0 ? "done" : "missing",
      detail:
        motorDrivers.length > 0
          ? `${motorDrivers[0].name} installed.`
          : "Install a motor driver (e.g. L298N) in the Electrical Workspace.",
      action: { kind: "workspace", mode: "electrical" },
    },
    {
      id: "mvp-wiring",
      label: "9. Electrical Wiring",
      status:
        electricalConnections.length === 0
          ? "missing"
          : elecErrors === 0 && elecWarnings === 0
            ? "done"
            : elecErrors > 0
              ? "missing"
              : "attention",
      detail:
        electricalConnections.length === 0
          ? "Wire Battery -> Motor Driver/Controller -> Motors & Sensor."
          : elecErrors > 0
            ? `${elecErrors} electrical error(s) detected.`
            : elecWarnings > 0
              ? `${electricalConnections.length} wire(s) (${elecWarnings} warning(s)).`
              : `${electricalConnections.length} valid electrical connection(s).`,
      action: { kind: "workspace", mode: "electrical" },
    },
    {
      id: "mvp-validate",
      label: "10. Validation & BOM",
      status:
        validationReport.errors.length === 0 &&
        elecErrors === 0 &&
        wheels.length === 4 &&
        motorDrivers.length > 0 &&
        ultrasonicSensors.length > 0 &&
        electricalConnections.length > 0
          ? validationReport.warnings.length > 0
            ? "attention"
            : "done"
          : validationReport.errors.length > 0
            ? "missing"
            : "attention",
      detail:
        validationReport.errors.length > 0
          ? `${validationReport.errors.length} assembly error(s) to resolve.`
          : bom.items.length > 0
            ? `${bom.totalQuantity} parts · Est. known cost $${bom.knownCostUsd.toFixed(2)}`
            : "Complete assembly to generate BOM.",
      action: { kind: "stage", stage: "completed" },
    },
  ];

  const completedCount = steps.filter((s) => s.status === "done").length;
  const nextStep = steps.find((s) => s.status !== "done") ?? null;
  const isReady =
    completedCount === steps.length &&
    validationReport.errors.length === 0 &&
    elecErrors === 0;

  return {
    completedCount,
    totalCount: steps.length,
    isReady,
    nextStep,
    steps,
    bom,
  };
}
