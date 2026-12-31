import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../store/robotStore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../store/robotStore")>();
  const realStore = actual.useRobotStore;
  const patchedStore = Object.assign(
    <T,>(selector?: (state: ReturnType<typeof realStore.getState>) => T) => {
      const state = realStore.getState();
      return selector ? selector(state) : state;
    },
    realStore
  );
  return {
    ...actual,
    useRobotStore: patchedStore,
  };
});
import SimulationView from "../simulation/SimulationView";
import { validateRobotAssembly } from "../../features/robot-builder/logic/assemblyValidation";
import { validateDrivetrain } from "../../features/robot-builder/logic/drivetrain";
import { evaluateMultirotorLaunchReadiness } from "../../features/robot-builder/logic/multirotorReadiness";
import {
  buildF450TrainerQuadPreset,
  EMPTY_MULTIROTOR_DRIVETRAIN,
} from "../../features/robot-builder/logic/multirotorStarterPresets";
import {
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
} from "../../features/robot-builder/logic/proceduralFoundation";
import { compileRobotInertiaProfile } from "../../features/robot-builder/logic/robotInertia";
import { compileRobotPerformanceProfile } from "../../features/robot-builder/logic/robotKinematics";
import { compileRobotStabilityProfile } from "../../features/robot-builder/logic/robotStability";
import type { FoundationConfig } from "../../features/robot-builder/types/robot.types";
import { runMultirotorHoverTest } from "../../features/simulation/logic/multirotorFlightDiagnosis";
import { useRobotStore } from "../../store/robotStore";
import { WorkshopLeftPanel } from "./WorkshopLeftPanel";
import { WorkshopStageRightPanel } from "./WorkshopStageRightPanel";

function renderDrivetrainRightPanel() {
  const state = useRobotStore.getState();
  const stabilityProfile = compileRobotStabilityProfile(
    state.parts,
    state.connections,
    state.drivetrain,
    state.foundation
  );
  const performanceProfile = compileRobotPerformanceProfile(
    state.parts,
    state.connections,
    state.drivetrain,
    stabilityProfile
  );
  const inertiaProfile = compileRobotInertiaProfile(state.parts);
  const drivetrainValidation = validateDrivetrain(
    state.drivetrain,
    state.parts,
    state.connections,
    state.foundation
  );

  return renderToStaticMarkup(
    createElement(WorkshopStageRightPanel, {
      stage: state.stage,
      foundation: state.foundation,
      parts: state.parts,
      selectedPart: null,
      drivetrain: state.drivetrain,
      drivetrainSlotCount: 2,
      drivetrainValidation,
      poweredWheelAssemblies: [],
      mountedMotors: state.parts.filter((p) => p.type === "Motor"),
      mountedWheels: state.parts.filter((p) => p.type === "Wheel"),
      wheelByMotorId: new Map(),
      motorMountZones: [],
      occupiedZoneIds: new Set<string | undefined>(),
      structuralMotorCarriers: [],
      selectedMotorDefinition: undefined,
      selectedMountZoneId: null,
      selectedWheelDefinition: undefined,
      selectedWheelMotor: undefined,
      selectedWheelMotorId: null,
      selectedWheelMotorDefinition: undefined,
      selectedMotorWheel: undefined,
      selectedWheelDiameterCm: 10,
      selectedWheelWidthCm: 4,
      selectedBatteryCatalogueId: null,
      selectedBatteryDefinition: undefined,
      installedBattery: undefined,
      installedBatteryDefinition: undefined,
      selectedControllerCatalogueId: null,
      selectedControllerDefinition: undefined,
      installedController: undefined,
      installedControllerDefinition: undefined,
      selectedSensorCatalogueId: null,
      selectedSensorDefinition: undefined,
      installedSensors: [],
      performanceProfile,
      stabilityProfile,
      inertiaProfile,
      getMotorLocationLabel: () => "",
      onSetStage: () => {},
      onInspectFoundationChassis: () => {},
      onOpenPartInspector: () => {},
      onUpdateFoundationDimensions: () => {},
      onConfigureProceduralFoundation: () => {},
      onSetFoundationOptions: () => {},
      onConfirmFoundation: () => {},
      onInstallBattery: () => {},
      onRemoveBattery: () => {},
      onInstallController: () => {},
      onRemoveController: () => {},
      onInstallSensor: () => {},
      onRemoveSensor: () => {},
      onSelectMountZone: () => {},
      onPlaceMotor: () => {},
      onMountMotorToParent: () => null,
      onReplaceMotor: () => {},
      onRemoveMotor: () => {},
      onRotateMotor: () => {},
      onUpdateSelectedWheelDimensions: () => {},
      onSelectWheelMotor: () => {},
      onAssignWheel: () => {},
      onRemoveWheel: () => {},
      onSetDrivetrainType: () => false,
      onSetDrivetrainAssignment: () => {},
      onApplySuggestedDrivetrainMapping: () => false,
      onFinishBuild: () => {},
      connections: state.connections,
      electricalConnections: state.electricalConnections,
      onAutoMatchMultirotor: () => {},
      onOpenValidation: () => {},
      onLaunchSimulation: () => {},
    })
  );
}

function renderDrivetrainLeftPanel() {
  const state = useRobotStore.getState();
  const drivetrainValidation = validateDrivetrain(
    state.drivetrain,
    state.parts,
    state.connections,
    state.foundation
  );
  const validationReport = validateRobotAssembly({
    parts: state.parts,
    connections: state.connections,
    drivetrain: state.drivetrain,
    foundation: state.foundation,
    electricalConnections: state.electricalConnections,
  });

  return renderToStaticMarkup(
    createElement(WorkshopLeftPanel, {
      stage: state.stage,
      foundation: state.foundation,
      parts: state.parts,
      connections: state.connections,
      drivetrain: state.drivetrain,
      selectedPart: null,
      selectedId: null,
      hiddenPartIdSet: new Set<string>(),
      childrenByParent: new Map(),
      anchoredRootParts: [],
      unattachedRootParts: [],
      validationReport,
      drivetrainValidation,
      selectedStructuralCatalogueId: null,
      selectedBatteryCatalogueId: null,
      selectedControllerCatalogueId: null,
      selectedSensorCatalogueId: null,
      selectedMotorCatalogueId: null,
      selectedWheelCatalogueId: null,
      installedBatteryDefinition: undefined,
      installedControllerDefinition: undefined,
      electricalConnections: state.electricalConnections,
      onSetStage: () => {},
      onResetRightTabToStage: () => {},
      onSelectHierarchyPart: () => {},
      onTogglePartVisibility: () => {},
      onDeletePart: () => {},
      onSelectFoundationModel: () => {},
      onConfigureProcedural: () => {},
      onResetProcedural: () => {},
      onImportFoundationStl: () => {},
      onSelectStructuralCatalogueItem: () => {},
      onAddStructuralPart: () => null,
      onReplaceStructuralPart: () => {},
      onDuplicatePart: () => null,
      onImportStructuralStl: () => null,
      onSelectBatteryCatalogueItem: () => {},
      onSelectControllerCatalogueItem: () => {},
      onSelectSensorCatalogueItem: () => {},
      onSelectMotorCatalogueItem: () => {},
      onSelectWheelCatalogueItem: () => {},
    })
  );
}

describe("Multirotor Drivetrain Step & Simulation Launch Gate", () => {
  beforeEach(() => {
    useRobotStore.getState().startNewBuild();
  });

  it("lets F450 Quad-X preset clear drivetrain without rover errors and launch multirotor Simulation screen", () => {
    const preset = buildF450TrainerQuadPreset();
    useRobotStore.setState({
      projectName: preset.projectName,
      foundation: preset.foundation,
      parts: preset.parts,
      connections: preset.connections,
      electricalConnections: preset.electricalConnections,
      drivetrain: EMPTY_MULTIROTOR_DRIVETRAIN,
      stage: "drivetrain",
    });

    const rightHtml = renderDrivetrainRightPanel();
    expect(rightHtml).toContain("Multirotor Motor &amp; Mixer (Quad-X)");
    expect(rightHtml).toContain("M1 (RR CCW)");
    expect(rightHtml).toContain("M2 (FR CW)");
    expect(rightHtml).toContain("M3 (RL CW)");
    expect(rightHtml).toContain("M4 (FL CCW)");
    expect(rightHtml).toContain("Spin match");
    expect(rightHtml).toContain("Complete Build");
    expect(rightHtml).not.toContain("Left drive group");
    expect(rightHtml).not.toContain("Right drive group");
    expect(rightHtml).not.toContain("Select powered wheel assembly");
    expect(rightHtml).not.toContain("Left drive group requires 2 powered wheel assemblies");

    const leftHtml = renderDrivetrainLeftPanel();
    expect(leftHtml).toContain("MOTOR &amp; MIXER (QUAD-X)");
    expect(leftHtml).not.toContain("left and right drive groups");

    // Assembly validation must NOT emit rover drivetrain errors for multirotor
    const assemblyReport = validateRobotAssembly({
      parts: preset.parts,
      connections: preset.connections,
      drivetrain: EMPTY_MULTIROTOR_DRIVETRAIN,
      foundation: preset.foundation,
      electricalConnections: preset.electricalConnections,
    });
    expect(
      assemblyReport.diagnostics.some((d) => d.id === "drivetrain-incomplete")
    ).toBe(false);

    // Completing build transitions stage cleanly to "completed"
    useRobotStore.getState().finishBuild();
    expect(useRobotStore.getState().stage).toBe("completed");

    // Launching Simulation routes cleanly to MultirotorSimulationView (NOT rover error screen)
    const simHtml = renderToStaticMarkup(
      createElement(SimulationView, { onExitSimulation: () => {} })
    );
    expect(simHtml).toContain("multirotor-simulation-view");
    expect(simHtml).toContain("multirotor-flight-test-panel");
    expect(simHtml).toContain("Return to Engineering Workshop");
    expect(simHtml).not.toContain("Unable to Initialize Simulation");
    expect(simHtml).not.toContain("Drivetrain must have at least one powered wheel assignment");
  });

  it("lets a faulted Quad-X (swapped M1 prop CW) complete build and launch hover test for diagnosis", () => {
    const preset = buildF450TrainerQuadPreset();
    const faultedParts = preset.parts.map((part) =>
      part.id === "prop-m1"
        ? {
            ...part,
            name: "10×4.5\" Propeller (CW)",
            wheelCatalogueId: "prop-1045-cw" as const,
          }
        : part
    );

    useRobotStore.setState({
      projectName: "Faulted F450",
      foundation: preset.foundation,
      parts: faultedParts,
      connections: preset.connections,
      electricalConnections: preset.electricalConnections,
      drivetrain: EMPTY_MULTIROTOR_DRIVETRAIN,
      stage: "drivetrain",
    });

    const readiness = evaluateMultirotorLaunchReadiness({
      foundation: preset.foundation,
      parts: faultedParts,
      connections: preset.connections,
      electricalConnections: preset.electricalConnections,
    });
    expect(readiness.canLaunch).toBe(true);
    expect(readiness.hasWarnings).toBe(true);
    expect(readiness.slots.find((s) => s.id === "m1")?.status).toBe(
      "spin-mismatch"
    );

    const rightHtml = renderDrivetrainRightPanel();
    expect(rightHtml).toContain("Wrong spin (CW)");
    expect(rightHtml).toContain("NON-BLOCKING WARNINGS");
    // Complete Build button must stay enabled (no disabled attribute)
    expect(rightHtml).toMatch(/<button[^>]*>Complete Build<\/button>/);
    expect(rightHtml).not.toMatch(/disabled=""[^>]*>Complete Build<\/button>/);

    // Can complete build despite fault warning
    useRobotStore.getState().finishBuild();
    expect(useRobotStore.getState().stage).toBe("completed");

    // Can still launch multirotor Simulation screen and see fault test trigger
    const simHtml = renderToStaticMarkup(
      createElement(SimulationView, { onExitSimulation: () => {} })
    );
    expect(simHtml).toContain("multirotor-simulation-view");
    expect(simHtml).toContain("multirotor-sim-warnings");
    expect(simHtml).toContain("Run Fault Hover Test Now");
    expect(simHtml).toContain("multirotor-flight-test-panel");
    expect(simHtml).not.toContain("Unable to Initialize Simulation");

    // Headless hover test runs on the faulted drone and diagnoses the issue
    const hoverResult = runMultirotorHoverTest({
      foundation: preset.foundation,
      parts: faultedParts,
      connections: preset.connections,
      electricalConnections: preset.electricalConnections,
      durationS: 2.5,
      faultPreset: "swap-m1-prop-cw",
    });
    expect(hoverResult).not.toBeNull();
    expect(hoverResult!.outcome).not.toBe("stable-hover");
    expect(hoverResult!.failures.length).toBeGreaterThan(0);
  });

  it("blocks empty Quad-X frame (0 motors) without rover left/right wheel error text", () => {
    const proc = createDefaultProceduralFoundationConfig("quad-x");
    const foundation: FoundationConfig = {
      modelId: "standard-rectangular",
      archetype: "multirotor",
      length: proc.length,
      width: proc.width,
      height: proc.height,
      includeTopPlate: false,
      includeFrontCover: false,
      confirmed: true,
      mode: "procedural",
      procedural: proc,
    };
    const assembly = generateProceduralFoundationAssembly(foundation);

    useRobotStore.setState({
      foundation,
      parts: [assembly.rootPart, ...assembly.memberParts],
      connections: [...assembly.memberConnections],
      electricalConnections: [],
      drivetrain: EMPTY_MULTIROTOR_DRIVETRAIN,
      stage: "drivetrain",
    });

    const rightHtml = renderDrivetrainRightPanel();
    expect(rightHtml).toContain("Missing motor");
    expect(rightHtml).toContain("Auto-match M1-M4");
    expect(rightHtml).toContain("Jump to Validation");
    expect(rightHtml).toMatch(/disabled=""[^>]*>Complete Build<\/button>/);

    // Store hard-blocks empty frame completion
    useRobotStore.getState().finishBuild();
    expect(useRobotStore.getState().stage).toBe("drivetrain");

    // Simulation launch gate shows multirotor blocker, NOT rover left/right check
    const simHtml = renderToStaticMarkup(
      createElement(SimulationView, { onExitSimulation: () => {} })
    );
    expect(simHtml).toContain("multirotor-simulation-blocked");
    expect(simHtml).toContain("Unable to Initialize Multirotor Simulation");
    expect(simHtml).toContain("at least 1 motor");
    expect(simHtml).not.toContain("powered wheel assignment on both left and right sides");
  });

  it("keeps rover drivetrain errors and Unable to Initialize Simulation modal untouched", () => {
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.selectFoundationModel("standard-rectangular");
    store.confirmFoundation();
    useRobotStore.setState({
      stage: "drivetrain",
      drivetrain: {
        type: "differential-4",
        left: [null, null],
        right: [null, null],
        mappingCustomized: false,
      },
    });

    const state = useRobotStore.getState();
    const dv = validateDrivetrain(
      state.drivetrain,
      state.parts,
      state.connections,
      state.foundation
    );
    expect(dv.isValid).toBe(false);
    expect(dv.errors).toContain(
      "Left drive group requires 2 powered wheel assemblies."
    );
    expect(dv.errors).toContain(
      "Right drive group requires 2 powered wheel assemblies."
    );

    const rightHtml = renderDrivetrainRightPanel();
    expect(rightHtml).toContain("Left drive group");
    expect(rightHtml).toContain("Right drive group");
    expect(rightHtml).toContain("Select powered wheel assembly");
    expect(rightHtml).toContain(
      "Left drive group requires 2 powered wheel assemblies."
    );
    expect(rightHtml).not.toContain("Multirotor Motor &amp; Mixer (Quad-X)");

    // Rover finishBuild remains blocked
    useRobotStore.getState().finishBuild();
    expect(useRobotStore.getState().stage).toBe("drivetrain");

    // Rover Simulation launch gate keeps exact existing error modal
    const simHtml = renderToStaticMarkup(
      createElement(SimulationView, { onExitSimulation: () => {} })
    );
    expect(simHtml).toContain("Unable to Initialize Simulation");
    expect(simHtml).toContain(
      "Drivetrain must have at least one powered wheel assignment on both left and right sides."
    );
  });
});
