import { useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import type { WireDisplayMode } from "./features/electrical/logic/wireRouting";
import ElectricalWorkspaceView from "./components/electrical/ElectricalWorkspaceView";
import { HardwareComponentDetailsModal } from "./components/hardware/HardwareComponentDetailsModal";
import { EngineeringGuidePanel } from "./components/engineering-guide/EngineeringGuidePanel";
import SimulationView from "./components/simulation/SimulationView";
import { ConfirmActionDialog } from "./components/workshop/ConfirmActionDialog";
import PartInspectorPanel from "./components/workshop/PartInspectorPanel";
import { WorkshopHeader } from "./components/workshop/WorkshopHeader";
import { WorkshopLeftPanel } from "./components/workshop/WorkshopLeftPanel";
import { WorkshopStageRightPanel } from "./components/workshop/WorkshopStageRightPanel";
import { WorkshopValidationPanel } from "./components/workshop/WorkshopValidationPanel";
import { WorkshopViewport } from "./components/workshop/WorkshopViewport";
import {
  clearProjectAutosave,
  downloadRobotProjectFile,
  hasProjectAutosave,
  loadProjectAutosave,
  readProjectFileText,
  rehydrateMeshAssetsFromIndexedDb,
  saveProjectAutosave,
  shouldPersistProjectAutosave,
} from "./features/persistence/logic/projectStorage";
import type { MountCandidate } from "./features/robot-builder/logic/mounting";
import { isMultirotorFoundation } from "./features/robot-builder/logic/multirotorFrame";
import { evaluateMultirotorLaunchReadiness } from "./features/robot-builder/logic/multirotorReadiness";
import {
  assessDestructivePartDelete,
  handleTabListKeyDown,
  shouldOpenPartInspectorOnSelect,
} from "./features/robot-builder/logic/uiAccessibility";
import {
  getComponentFocusFrame,
  type CameraFocusFrame,
  type CameraFocusRequest,
} from "./features/robot-builder/logic/viewportFocus";
import type { EngineeringFinding } from "./features/engineering-guide/engineeringGuideApi";
import { serializeRobotProject } from "./features/persistence/logic/projectSerialization";
import {
  buildStarterDronePreset,
  type StarterDronePresetId,
} from "./features/robot-builder/logic/multirotorStarterPresets";
import type { MultirotorHoverTestSummary } from "./features/simulation/simulationApi";
import {
  hardwareRegistry,
  useHardwareLibraryLifecycle,
  useHardwareRegistryVersion,
} from "./hardware";
import { useEngineeringActions } from "./hooks/useEngineeringActions";
import { useEngineeringGuide } from "./hooks/useEngineeringGuide";
import { useWorkshopDerivedState } from "./hooks/useWorkshopDerivedState";
import {
  exportProjectFromStore,
  importProjectIntoStore,
} from "./store/projectStoreAdapter";
import { useRobotStore } from "./store/robotStore";
import "./App.css";

const WORKSHOP_RIGHT_TABS = [
  "stage",
  "inspector",
  "validation",
  "guide",
] as const;

function App() {
  const [workspaceMode, setWorkspaceMode] = useState<
    "workshop" | "electrical" | "simulation"
  >("workshop");
  const [mountCandidate, setMountCandidate] = useState<MountCandidate | null>(
    null
  );
  const [wireDisplayMode, setWireDisplayMode] =
    useState<WireDisplayMode>("realistic");
  const [cameraFocusRequest, setCameraFocusRequest] =
    useState<CameraFocusRequest>({
      key: 0,
      target: [0, 0.175, 0],
      radius: 1,
    });
  const [rightPanelTab, setRightPanelTab] = useState<
    "stage" | "inspector" | "validation" | "guide"
  >("stage");
  const [latestFlightTest, setLatestFlightTest] =
    useState<MultirotorHoverTestSummary | null>(null);
  const latestFlightTestRef = useRef<MultirotorHoverTestSummary | null>(null);
  useEffect(() => {
    latestFlightTestRef.current = latestFlightTest;
  }, [latestFlightTest]);
  const [electricalRightTab, setElectricalRightTab] = useState<
    "wiring" | "inspector" | "diagnostics" | "guide"
  >("wiring");
  const [simNavTarget, setSimNavTarget] = useState<{
    readonly viewMode: "arena" | "programming";
    readonly instructionId?: string;
  } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    readonly title: string;
    readonly description: string;
    readonly confirmLabel: string;
    readonly tone?: "danger" | "warning";
    readonly onConfirm: () => void;
  } | null>(null);
  const [inspectedHardwareModal, setInspectedHardwareModal] = useState<{
    readonly componentId: string;
    readonly sequenceIds?: readonly string[];
  } | null>(null);
  const [hasRecoverableAutosave, setHasRecoverableAutosave] = useState<boolean>(
    () => useRobotStore.getState().foundation === null && hasProjectAutosave()
  );
  const [projectNotice, setProjectNotice] = useState<{
    readonly tone: "info" | "warning" | "error";
    readonly text: string;
  } | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);

  const store = useRobotStore(
    useShallow((state) => ({
      projectName: state.projectName,
      selectedArenaId: state.selectedArenaId,
      visualProgram: state.visualProgram,
      projectRevision: state.projectRevision,
      lastProjectLoadWarnings: state.lastProjectLoadWarnings,
      setProjectName: state.setProjectName,
      clearProjectLoadWarnings: state.clearProjectLoadWarnings,
      loadProjectState: state.loadProjectState,
      parts: state.parts,
      hiddenPartIds: state.hiddenPartIds,
      selectedId: state.selectedId,
      transformMode: state.transformMode,
      moveAxis: state.moveAxis,
      placementSnapEnabled: state.placementSnapEnabled,
      historyPast: state.historyPast,
      historyFuture: state.historyFuture,
      connections: state.connections,
      electricalConnections: state.electricalConnections,
      selectedElectricalConnectionId: state.selectedElectricalConnectionId,
      selectedElectricalPinId: state.selectedElectricalPinId,
      foundation: state.foundation,
      stage: state.stage,
      drivetrain: state.drivetrain,
      selectedMotorCatalogueId: state.selectedMotorCatalogueId,
      selectedMountZoneId: state.selectedMountZoneId,
      selectedWheelCatalogueId: state.selectedWheelCatalogueId,
      selectedWheelMotorId: state.selectedWheelMotorId,
      selectedWheelDiameterCm: state.selectedWheelDiameterCm,
      selectedWheelWidthCm: state.selectedWheelWidthCm,
      selectedBatteryCatalogueId: state.selectedBatteryCatalogueId,
      selectedControllerCatalogueId: state.selectedControllerCatalogueId,
      selectedSensorCatalogueId: state.selectedSensorCatalogueId,
      selectedStructuralCatalogueId: state.selectedStructuralCatalogueId,
      lastReplacementWarning: state.lastReplacementWarning,
      setSelectedId: state.setSelectedId,
      setTransformMode: state.setTransformMode,
      setMoveAxis: state.setMoveAxis,
      togglePlacementSnap: state.togglePlacementSnap,
      resetPartTransform: state.resetPartTransform,
      undo: state.undo,
      redo: state.redo,
      deletePartById: state.deletePartById,
      togglePartVisibility: state.togglePartVisibility,
      mountWheelToMotor: state.mountWheelToMotor,
      setSelectedElectricalConnection: state.setSelectedElectricalConnection,
      focusElectricalDiagnostic: state.focusElectricalDiagnostic,
      installElectricalCatalogueItem: state.installElectricalCatalogueItem,
      replaceElectricalComponent: state.replaceElectricalComponent,
      addElectricalConnection: state.addElectricalConnection,
      updateElectricalConnection: state.updateElectricalConnection,
      assignPinToElectricalConnection: state.assignPinToElectricalConnection,
      assignConnectorToInterface: state.assignConnectorToInterface,
      removeElectricalConnection: state.removeElectricalConnection,
      startNewBuild: state.startNewBuild,
      selectFoundationModel: state.selectFoundationModel,
      updateFoundationDimensions: state.updateFoundationDimensions,
      setFoundationOptions: state.setFoundationOptions,
      confirmFoundation: state.confirmFoundation,
      selectBatteryCatalogueItem: state.selectBatteryCatalogueItem,
      installBattery: state.installBattery,
      removeBattery: state.removeBattery,
      selectControllerCatalogueItem: state.selectControllerCatalogueItem,
      installController: state.installController,
      removeController: state.removeController,
      selectSensorCatalogueItem: state.selectSensorCatalogueItem,
      installSensor: state.installSensor,
      removeSensor: state.removeSensor,
      setStage: state.setStage,
      setDrivetrainType: state.setDrivetrainType,
      setDrivetrainAssignment: state.setDrivetrainAssignment,
      applySuggestedDrivetrainMapping: state.applySuggestedDrivetrainMapping,
      selectMotorCatalogueItem: state.selectMotorCatalogueItem,
      selectMountZone: state.selectMountZone,
      placeMotor: state.placeMotor,
      mountMotorToParent: state.mountMotorToParent,
      replaceMotor: state.replaceMotor,
      removeMotor: state.removeMotor,
      rotateMotor: state.rotateMotor,
      clearReplacementWarning: state.clearReplacementWarning,
      selectWheelCatalogueItem: state.selectWheelCatalogueItem,
      updateSelectedWheelDimensions: state.updateSelectedWheelDimensions,
      selectWheelMotor: state.selectWheelMotor,
      assignWheel: state.assignWheel,
      mountPassiveWheel: state.mountPassiveWheel,
      removeWheel: state.removeWheel,
      finishBuild: state.finishBuild,
      selectStructuralCatalogueItem: state.selectStructuralCatalogueItem,
      addStructuralPart: state.addStructuralPart,
      installHardwareComponent: state.installHardwareComponent,
      replaceStructuralPart: state.replaceStructuralPart,
      configureProceduralFoundation: state.configureProceduralFoundation,
      resetProceduralFoundation: state.resetProceduralFoundation,
      importFoundationStl: state.importFoundationStl,
      importStructuralStl: state.importStructuralStl,
      updateImportedPartConfiguration: state.updateImportedPartConfiguration,
      addCustomMountingInterface: state.addCustomMountingInterface,
      removeCustomMountingInterface: state.removeCustomMountingInterface,
      duplicatePart: state.duplicatePart,
      attachPart: state.attachPart,
      detachPart: state.detachPart,
      previewPartTransform: state.previewPartTransform,
      updatePartTransform: state.updatePartTransform,
    }))
  );

  const derived = useWorkshopDerivedState({
    parts: store.parts,
    connections: store.connections,
    electricalConnections: store.electricalConnections,
    hiddenPartIds: store.hiddenPartIds,
    selectedId: store.selectedId,
    foundation: store.foundation,
    drivetrain: store.drivetrain,
    selectedMotorCatalogueId: store.selectedMotorCatalogueId,
    selectedWheelCatalogueId: store.selectedWheelCatalogueId,
    selectedWheelMotorId: store.selectedWheelMotorId,
    selectedBatteryCatalogueId: store.selectedBatteryCatalogueId,
    selectedControllerCatalogueId: store.selectedControllerCatalogueId,
    selectedSensorCatalogueId: store.selectedSensorCatalogueId,
  });

  const engineeringGuide = useEngineeringGuide({
    enabled: workspaceMode !== "simulation",
    latestFlightTest,
  });

  useHardwareLibraryLifecycle();
  const hardwareRegistryVersion = useHardwareRegistryVersion();

  const openHardwareDetails = (
    componentId: string,
    sequenceIds?: readonly string[]
  ) => {
    const resolvedId = hardwareRegistry.get(componentId)?.id ?? componentId;
    setInspectedHardwareModal({ componentId: resolvedId, sequenceIds });
  };

  const inspectedHardwareId = inspectedHardwareModal?.componentId ?? null;
  const inspectedModule = inspectedHardwareId
    ? hardwareRegistry.get(inspectedHardwareId)
    : undefined;

  const inspectedNavigationIds = (() => {
    if (!inspectedHardwareId) return [];
    void hardwareRegistryVersion;
    if (inspectedHardwareModal?.sequenceIds?.length) {
      const seen = new Set<string>();
      const list: string[] = [];
      for (const rawId of inspectedHardwareModal.sequenceIds) {
        const canonical = hardwareRegistry.get(rawId)?.id ?? rawId;
        if (!seen.has(canonical)) {
          seen.add(canonical);
          list.push(canonical);
        }
      }
      return list;
    }
    return hardwareRegistry.getAll().map((m) => m.id);
  })();

  const inspectedIndex = inspectedHardwareId
    ? inspectedNavigationIds.indexOf(inspectedModule?.id ?? inspectedHardwareId)
    : -1;
  const hasPreviousInspected = inspectedIndex > 0;
  const hasNextInspected =
    inspectedIndex >= 0 && inspectedIndex < inspectedNavigationIds.length - 1;

  const fallbackWheelMotorId =
    store.selectedWheelMotorId &&
    store.parts.some((p) => p.id === store.selectedWheelMotorId && p.type === "Motor")
      ? store.selectedWheelMotorId
      : store.parts.find((p) => p.type === "Motor")?.id;

  const addToRobotDisabled = Boolean(
    inspectedModule &&
      !inspectedModule.specs.foundationProfile &&
      (!store.foundation?.confirmed ||
        (inspectedModule.category === "wheels" && !fallbackWheelMotorId))
  );
  const addToRobotDisabledReason =
    inspectedModule && !inspectedModule.specs.foundationProfile
      ? !store.foundation?.confirmed
        ? "Confirm the robot foundation before adding parts."
        : inspectedModule.category === "wheels" && !fallbackWheelMotorId
          ? "Mount a drivetrain motor first to assign this wheel."
          : undefined
      : undefined;

  const handleAddInspectedToRobot = (componentId: string) => {
    const mod = hardwareRegistry.get(componentId);
    if (!mod) return;
    if (mod.specs.foundationProfile) {
      store.selectFoundationModel(mod.id);
      return;
    }
    if (!store.foundation?.confirmed) return;
    const placedId = store.installHardwareComponent(mod.id, {
      parentId: "foundation-chassis",
      motorId: mod.category === "wheels" ? fallbackWheelMotorId : undefined,
    });
    if (placedId) {
      const placed = useRobotStore
        .getState()
        .parts.find((p) => p.id === placedId);
      if (placed) {
        requestCameraFocus(getComponentFocusFrame(placed));
      }
    }
  };

  const handleAddInspectedToSchematic = (componentId: string) => {
    const mod = hardwareRegistry.get(componentId);
    const elecId = mod?.specs.electricalCatalogueProfile?.id;
    if (!elecId) return;
    const createdId = store.installElectricalCatalogueItem(elecId, {
      parentId: "foundation-chassis",
    });
    if (createdId) {
      store.setSelectedId(createdId);
    }
  };

  const engineeringActions = useEngineeringActions({
    report: engineeringGuide.report,
    enabled: workspaceMode !== "simulation",
    latestFlightTest,
    onRefreshGuide: engineeringGuide.refresh,
  });

  const handleLoadDronePreset = (presetId: StarterDronePresetId) => {
    const built = buildStarterDronePreset(presetId);
    const project = serializeRobotProject({
      projectName: built.projectName,
      createdAtIso: new Date().toISOString(),
      stage: "completed",
      foundationId: built.foundation.modelId,
      foundation: built.foundation,
      parts: built.parts,
      connections: built.connections,
      electricalConnections: built.electricalConnections,
      drivetrain: built.drivetrain,
      hiddenPartIds: [],
      selectedId: null,
      selectedArenaId: store.selectedArenaId,
      visualProgram: store.visualProgram,
    });
    const loaded = importProjectIntoStore(project);
    if (loaded.success) {
      setLatestFlightTest(null);
      setRightPanelTab("validation");
      engineeringGuide.refresh();
    }
  };

  const handleExplainCrashAndFix = (result: MultirotorHoverTestSummary) => {
    setLatestFlightTest(result);
    const primaryFailure = result.failures[0];
    const existingFinding = engineeringGuide.report?.findings.find(
      (f) =>
        primaryFailure
          ? f.code === primaryFailure.code
          : f.code === "flight-stable-hover" || f.code.startsWith("flight-")
    );
    const targetFinding: EngineeringFinding = existingFinding ?? {
      id: primaryFailure
        ? `sim:flight:${primaryFailure.code}`
        : `sim:flight:${result.outcome}`,
      code: primaryFailure?.code ?? `flight-${result.outcome}`,
      domain: "simulation",
      kind: primaryFailure
        ? primaryFailure.severity === "error"
          ? "error"
          : "warning"
        : "passed",
      verificationStatus: "verified",
      origin: "runtime",
      category: "6-DoF Flight Test",
      title: primaryFailure?.title ?? `Flight Test: ${result.outcome}`,
      explanation:
        primaryFailure?.message ??
        `Hover test outcome: ${result.outcome} (alt ${result.finalAltitudeM.toFixed(2)} m).`,
      correctiveAction: primaryFailure?.rootCauseHint,
      target: { partId: "foundation-chassis" },
    };
    setRightPanelTab("guide");
    engineeringGuide.refresh();
    engineeringActions.sendConversationMessage(
      targetFinding,
      "Explain crash & fix",
      result
    );
  };

  const handleAutoMatchMultirotor = () => {
    const initial = useRobotStore.getState();
    if (!initial.foundation || !isMultirotorFoundation(initial.foundation)) {
      return;
    }
    const wheelbaseM =
      initial.foundation.multirotor?.wheelbaseM ??
      initial.foundation.procedural?.multirotor?.wheelbaseM ??
      0.45;
    const has5045 = initial.parts.some((p) =>
      p.wheelCatalogueId?.includes("5045")
    );
    const propSize = has5045 || wheelbaseM <= 0.3 ? "5045" : "1045";

    const readiness = evaluateMultirotorLaunchReadiness({
      foundation: initial.foundation,
      parts: initial.parts,
      connections: initial.connections,
      electricalConnections: initial.electricalConnections,
    });

    for (const slot of readiness.slots) {
      let motorId = slot.motorPartId;
      if (!motorId) {
        motorId = initial.installHardwareComponent("brushless-2212-outrunner", {
          parentId: "foundation-chassis",
          parentInterfaceId: `arm-tip-${slot.id}`,
        });
      }
      if (!motorId) continue;

      if (slot.status === "spin-mismatch" && slot.propPartId) {
        initial.deletePartById(slot.propPartId);
      }
      if (slot.status === "missing-motor" || slot.status === "missing-prop" || slot.status === "spin-mismatch") {
        const targetPropId = `prop-${propSize}-${slot.expectedSpin}`;
        initial.installHardwareComponent(targetPropId, { motorId });
      }
    }
  };

  const requestCameraFocus = (frame: CameraFocusFrame | null) => {
    if (!frame) return;
    setCameraFocusRequest((request) => ({
      ...frame,
      key: request.key + 1,
    }));
  };

  const cancelPendingAutosave = () => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  };

  useEffect(() => {
    const latest = useRobotStore.getState();
    if (!shouldPersistProjectAutosave(latest)) {
      cancelPendingAutosave();
      return;
    }
    cancelPendingAutosave();
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      const snapshotState = useRobotStore.getState();
      if (!shouldPersistProjectAutosave(snapshotState)) return;
      const project = exportProjectFromStore(snapshotState, latestFlightTestRef.current);
      const res = saveProjectAutosave(project);
      setHasRecoverableAutosave(false);
      if (res.warning) {
        setProjectNotice({
          tone: "warning",
          text: res.warning,
        });
      }
    }, 450);
    return () => {
      cancelPendingAutosave();
    };
  }, [
    store.foundation,
    store.parts,
    store.connections,
    store.electricalConnections,
    store.drivetrain,
    store.stage,
    store.projectName,
    store.selectedArenaId,
    store.visualProgram,
    store.historyPast,
    latestFlightTest,
  ]);

  // Flush unsaved project changes synchronously before page unload/hide so edits inside
  // the debounce window are not lost across refreshes or browser navigation.
  useEffect(() => {
    const handleBeforeUnload = () => {
      cancelPendingAutosave();
      const latest = useRobotStore.getState();
      if (!shouldPersistProjectAutosave(latest)) return;
      saveProjectAutosave(exportProjectFromStore(latest, latestFlightTestRef.current));
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("pagehide", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("pagehide", handleBeforeUnload);
    };
  }, []);

  const handleSaveProject = () => {
    cancelPendingAutosave();
    const project = exportProjectFromStore(useRobotStore.getState(), latestFlightTestRef.current);
    downloadRobotProjectFile(project);
    const res = saveProjectAutosave(project);
    setProjectNotice({
      tone: res.warning ? "warning" : "info",
      text: res.warning
        ? `${res.warning} (Downloaded "${project.metadata.name}".)`
        : `Saved project "${project.metadata.name}" (${project.build.parts.length} parts, ${project.assets.length} STL assets).`,
    });
  };

  const applyLoadResult = (
    result: ReturnType<typeof importProjectIntoStore>,
    sourceLabel: string
  ) => {
    if (!result.success || !result.project) {
      setProjectNotice({
        tone: "error",
        text: result.errors[0] ?? `Failed to load ${sourceLabel}.`,
      });
      return;
    }
    setMountCandidate(null);
    setWorkspaceMode("workshop");
    setRightPanelTab("stage");
    setLatestFlightTest(result.project.simulation.latestFlightTest ?? null);
    setHasRecoverableAutosave(false);
    setProjectNotice({
      tone: result.warnings.length > 0 ? "warning" : "info",
      text:
        result.warnings.length > 0
          ? `Loaded "${result.project.metadata.name}" with ${result.warnings.length} notice(s): ${result.warnings[0]}`
          : `Loaded project "${result.project.metadata.name}".`,
    });
  };

  const handleImportProjectFile = async (file: File) => {
    try {
      cancelPendingAutosave();
      const rawText = await readProjectFileText(file);
      const result = importProjectIntoStore(rawText);
      applyLoadResult(result, file.name);
    } catch (err) {
      setProjectNotice({
        tone: "error",
        text: err instanceof Error ? err.message : `Unable to read "${file.name}".`,
      });
    }
  };

  const handleRecoverAutosave = () => {
    cancelPendingAutosave();
    const autosaved = loadProjectAutosave();
    if (!autosaved || !autosaved.success) {
      setHasRecoverableAutosave(false);
      setProjectNotice({
        tone: "error",
        text: autosaved?.errors[0] ?? "No valid autosaved project found.",
      });
      return;
    }
    store.loadProjectState(autosaved);
    applyLoadResult(autosaved, "browser autosave");
    if (autosaved.orphanedAssetIds.length > 0) {
      void rehydrateMeshAssetsFromIndexedDb(autosaved.orphanedAssetIds).then(
        (restored) => {
          if (restored.length > 0) {
            store.clearProjectLoadWarnings();
            setProjectNotice({
              tone: "info",
              text: `Loaded "${autosaved.project?.metadata.name ?? "autosaved project"}" and rehydrated ${restored.length} STL asset(s) from browser cache.`,
            });
          }
        }
      );
    }
  };

  const performResetBuild = () => {
    cancelPendingAutosave();
    store.startNewBuild();
    setLatestFlightTest(null);
    clearProjectAutosave();
    setHasRecoverableAutosave(false);
    setProjectNotice(null);
    setPendingConfirm(null);
  };

  const handleRequestResetBuild = () => {
    setPendingConfirm({
      title: "Start a new build?",
      description:
        "Starting a new build resets the current robot, clears undo history, and discards the browser autosave backup.",
      confirmLabel: "Start New Build",
      tone: "danger",
      onConfirm: performResetBuild,
    });
  };

  const handleRequestDeletePart = (partId: string) => {
    const plan = assessDestructivePartDelete(partId, store.parts, store.connections);
    if (plan) {
      setPendingConfirm({
        ...plan,
        tone: "danger",
        onConfirm: () => {
          setPendingConfirm(null);
          store.deletePartById(partId);
        },
      });
      return;
    }
    store.deletePartById(partId);
  };

  const handleSelectAssemblyPart = (partId: string | null) => {
    store.setSelectedId(partId);
    if (shouldOpenPartInspectorOnSelect(partId)) {
      setRightPanelTab("inspector");
    }
  };

  const handleOpenValidation = () => {
    if (workspaceMode === "electrical") {
      setElectricalRightTab("diagnostics");
      return;
    }
    setRightPanelTab("validation");
  };

  const handleInspectEngineeringFinding = (finding: EngineeringFinding) => {
    const target = finding.target;
    if (
      target?.instructionId ||
      (finding.domain === "programming" && !target?.partId)
    ) {
      setSimNavTarget({
        viewMode: "programming",
        instructionId: target?.instructionId,
      });
      setWorkspaceMode("simulation");
      return;
    }
    if (!target) {
      return;
    }
    if (target.connectionId || finding.domain === "electrical") {
      if (target.partId || target.connectionId || target.pinId) {
        store.focusElectricalDiagnostic({
          partId: target.partId,
          connectionId: target.connectionId,
          pinId: target.pinId,
        });
      }
      if (workspaceMode !== "electrical") {
        setWorkspaceMode("electrical");
      }
      setElectricalRightTab(
        target.connectionId ? "wiring" : target.partId ? "inspector" : "diagnostics"
      );
      return;
    }
    if (target.partId) {
      store.setSelectedId(target.partId);
      if (workspaceMode === "electrical") {
        setElectricalRightTab("inspector");
      } else {
        setRightPanelTab("inspector");
      }
    }
  };

  if (workspaceMode === "simulation") {
    return (
      <SimulationView
        key={store.projectRevision}
        initialViewMode={simNavTarget?.viewMode ?? "arena"}
        focusedInstructionId={simNavTarget?.instructionId ?? null}
        latestFlightTest={latestFlightTest}
        onFlightTestComplete={(res) => setLatestFlightTest(res)}
        onExitSimulation={() => {
          setSimNavTarget(null);
          setWorkspaceMode("workshop");
        }}
      />
    );
  }

  return (
    <div className="workshop">
      <WorkshopHeader
        projectName={store.projectName}
        workspaceMode={workspaceMode}
        historyPastCount={store.historyPast.length}
        historyFutureCount={store.historyFuture.length}
        validationReport={derived.validationReport}
        electricalConnectionCount={store.electricalConnections.length}
        hasRecoverableAutosave={hasRecoverableAutosave}
        onChangeProjectName={store.setProjectName}
        onSaveProject={handleSaveProject}
        onImportProjectFile={(file) => {
          void handleImportProjectFile(file);
        }}
        onRecoverAutosave={handleRecoverAutosave}
        onDismissRecoverAutosave={() => {
          clearProjectAutosave();
          setHasRecoverableAutosave(false);
        }}
        onUndo={() => store.undo()}
        onRedo={() => store.redo()}
        onOpenValidation={handleOpenValidation}
        onSetWorkspaceMode={setWorkspaceMode}
        onResetBuild={handleRequestResetBuild}
      />

      {projectNotice && (
        <div
          className={`project-notice-banner ${projectNotice.tone}`}
          role={projectNotice.tone === "error" ? "alert" : "status"}
        >
          <span>{projectNotice.text}</span>
          <button
            type="button"
            className="sim-clear-selection-btn"
            onClick={() => {
              setProjectNotice(null);
              store.clearProjectLoadWarnings();
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      {workspaceMode === "electrical" ? (
        <ElectricalWorkspaceView
          parts={store.parts}
          connections={store.connections}
          foundation={store.foundation}
          electricalConnections={store.electricalConnections}
          validationReport={derived.validationReport}
          selectedId={store.selectedId}
          selectedElectricalConnectionId={store.selectedElectricalConnectionId}
          selectedElectricalPinId={store.selectedElectricalPinId}
          onSelectPart={store.setSelectedId}
          onSelectConnection={store.setSelectedElectricalConnection}
          onFocusDiagnostic={store.focusElectricalDiagnostic}
          onInstallCatalogueItem={store.installElectricalCatalogueItem}
          onReplaceElectricalComponent={store.replaceElectricalComponent}
          onDeletePart={handleRequestDeletePart}
          rightTab={electricalRightTab}
          onRightTabChange={setElectricalRightTab}
          engineeringGuideReport={engineeringGuide.report}
          engineeringGuideIsAnalyzing={engineeringGuide.isAnalyzing}
          engineeringGuideError={engineeringGuide.error}
          onRefreshEngineeringGuide={engineeringGuide.refresh}
          onInspectEngineeringFinding={handleInspectEngineeringFinding}
          engineeringActionsByFindingId={engineeringActions.actionsByFindingId}
          activeEngineeringSolution={engineeringActions.activeSolution}
          activeEngineeringConversation={engineeringActions.activeConversation}
          activeEngineeringActionProposal={engineeringActions.activeProposal}
          lastEngineeringActionResult={engineeringActions.lastActionResult}
          isActiveEngineeringActionStale={engineeringActions.isActiveProposalStale}
          onRequestEngineeringSolution={engineeringActions.requestSolution}
          onDismissEngineeringSolution={engineeringActions.dismissSolution}
          onOpenEngineeringConversation={engineeringActions.openConversation}
          onCloseEngineeringConversation={engineeringActions.closeConversation}
          onSendEngineeringConversationMessage={
            engineeringActions.sendConversationMessage
          }
          onRefreshEngineeringConversationContext={
            engineeringActions.refreshConversationContext
          }
          onRequestEngineeringActionPreview={engineeringActions.requestActionPreview}
          onApproveEngineeringAction={engineeringActions.approveActiveProposal}
          onCancelEngineeringAction={engineeringActions.cancelActiveProposal}
          onDismissEngineeringActionResult={engineeringActions.clearActionResult}
          onCreateConnection={store.addElectricalConnection}
          onUpdateConnection={store.updateElectricalConnection}
          onAssignPin={store.assignPinToElectricalConnection}
          onAssignConnector={store.assignConnectorToInterface}
          onRemoveConnection={store.removeElectricalConnection}
          onPreviewTransform={store.previewPartTransform}
          onApplyTransform={store.updatePartTransform}
          onReplaceStructuralPart={store.replaceStructuralPart}
          onDuplicatePart={store.duplicatePart}
          onAttachPart={store.attachPart}
          onDetachPart={store.detachPart}
          onUpdateImportedConfig={store.updateImportedPartConfiguration}
          onAddCustomInterface={store.addCustomMountingInterface}
          onRemoveCustomInterface={store.removeCustomMountingInterface}
          onInspectHardwareDetails={openHardwareDetails}
        />
      ) : (
        <div className="main-layout">
          <WorkshopLeftPanel
            stage={store.stage}
            foundation={store.foundation}
            parts={store.parts}
            connections={store.connections}
            drivetrain={store.drivetrain}
            selectedPart={derived.selectedPart}
            selectedId={store.selectedId}
            hiddenPartIdSet={derived.hiddenPartIdSet}
            childrenByParent={derived.childrenByParent}
            anchoredRootParts={derived.anchoredRootParts}
            unattachedRootParts={derived.unattachedRootParts}
            validationReport={derived.validationReport}
            drivetrainValidation={derived.drivetrainValidation}
            selectedStructuralCatalogueId={store.selectedStructuralCatalogueId}
            selectedBatteryCatalogueId={store.selectedBatteryCatalogueId}
            selectedControllerCatalogueId={store.selectedControllerCatalogueId}
            selectedSensorCatalogueId={store.selectedSensorCatalogueId}
            selectedMotorCatalogueId={store.selectedMotorCatalogueId}
            selectedWheelCatalogueId={store.selectedWheelCatalogueId}
            selectedWheelMotorId={store.selectedWheelMotorId}
            installedBatteryDefinition={derived.installedBatteryDefinition}
            installedControllerDefinition={derived.installedControllerDefinition}
            onSetStage={store.setStage}
            onResetRightTabToStage={() => setRightPanelTab("stage")}
            onSelectHierarchyPart={handleSelectAssemblyPart}
            onTogglePartVisibility={store.togglePartVisibility}
            onDeletePart={handleRequestDeletePart}
            onSelectFoundationModel={store.selectFoundationModel}
            onUpdateFoundationDimensions={store.updateFoundationDimensions}
            onConfigureProcedural={store.configureProceduralFoundation}
            onResetProcedural={store.resetProceduralFoundation}
            onLoadDronePreset={handleLoadDronePreset}
            onImportFoundationStl={store.importFoundationStl}
            onSelectStructuralCatalogueItem={store.selectStructuralCatalogueItem}
            onAddStructuralPart={store.addStructuralPart}
            onReplaceStructuralPart={store.replaceStructuralPart}
            onDuplicatePart={store.duplicatePart}
            onImportStructuralStl={store.importStructuralStl}
            onSelectBatteryCatalogueItem={store.selectBatteryCatalogueItem}
            onSelectControllerCatalogueItem={store.selectControllerCatalogueItem}
            onSelectSensorCatalogueItem={store.selectSensorCatalogueItem}
            onSelectMotorCatalogueItem={store.selectMotorCatalogueItem}
            onSelectWheelCatalogueItem={store.selectWheelCatalogueItem}
            onInstallHardwareComponent={store.installHardwareComponent}
            onFocusInstalledPart={(partId) => {
              const placed = useRobotStore
                .getState()
                .parts.find((p) => p.id === partId);
              if (placed) {
                requestCameraFocus(getComponentFocusFrame(placed));
              }
            }}
            projectName={store.projectName}
            electricalConnections={store.electricalConnections}
            onOpenElectricalWorkspace={() => setWorkspaceMode("electrical")}
            onOpenValidation={() => setRightPanelTab("validation")}
            onInspectHardwareDetails={openHardwareDetails}
          />

          <WorkshopViewport
            parts={store.parts}
            connections={store.connections}
            electricalConnections={store.electricalConnections}
            selectedElectricalConnectionId={store.selectedElectricalConnectionId}
            selectedElectricalPinId={store.selectedElectricalPinId}
            wireDisplayMode={wireDisplayMode}
            onSetWireDisplayMode={setWireDisplayMode}
            onSelectElectricalConnection={store.setSelectedElectricalConnection}
            visibleParts={derived.visibleParts}
            foundation={store.foundation}
            selectedId={store.selectedId}
            selectedPart={derived.selectedPart}
            focusableSelectedPart={derived.focusableSelectedPart}
            selectedPartIsHidden={derived.selectedPartIsHidden}
            transformMode={store.transformMode}
            moveAxis={store.moveAxis}
            placementSnapEnabled={store.placementSnapEnabled}
            mountCandidate={mountCandidate}
            cameraFocusRequest={cameraFocusRequest}
            onSetSelectedId={handleSelectAssemblyPart}
            onSetMountCandidate={setMountCandidate}
            onMountWheelToMotor={store.mountWheelToMotor}
            onRequestCameraFocus={requestCameraFocus}
            onSetTransformMode={store.setTransformMode}
            onSetMoveAxis={store.setMoveAxis}
            onTogglePlacementSnap={store.togglePlacementSnap}
            onResetTransform={store.resetPartTransform}
            onStartNewBuild={store.startNewBuild}
          />

          <aside className="right-panel">
            <div className="panel-heading">
              PROPERTIES &amp; DIAGNOSTICS
            </div>

            <div className="workshop-right-tabs" role="tablist" aria-label="Right inspector tabs">
              <button
                id="workshop-tab-stage"
                type="button"
                role="tab"
                aria-selected={rightPanelTab === "stage"}
                aria-controls="workshop-tabpanel-stage"
                tabIndex={rightPanelTab === "stage" ? 0 : -1}
                className={`sim-tab-btn ${rightPanelTab === "stage" ? "active" : ""}`}
                onClick={() => setRightPanelTab("stage")}
                onKeyDown={(event) =>
                  handleTabListKeyDown(event, WORKSHOP_RIGHT_TABS, rightPanelTab, setRightPanelTab)
                }
              >
                Build Step
              </button>
              <button
                id="workshop-tab-inspector"
                type="button"
                role="tab"
                aria-selected={rightPanelTab === "inspector"}
                aria-controls="workshop-tabpanel-inspector"
                tabIndex={rightPanelTab === "inspector" ? 0 : -1}
                className={`sim-tab-btn ${rightPanelTab === "inspector" ? "active" : ""}`}
                onClick={() => setRightPanelTab("inspector")}
                onKeyDown={(event) =>
                  handleTabListKeyDown(event, WORKSHOP_RIGHT_TABS, rightPanelTab, setRightPanelTab)
                }
              >
                Part
              </button>
              <button
                id="workshop-tab-validation"
                type="button"
                role="tab"
                aria-selected={rightPanelTab === "validation"}
                aria-controls="workshop-tabpanel-validation"
                tabIndex={rightPanelTab === "validation" ? 0 : -1}
                className={`sim-tab-btn ${rightPanelTab === "validation" ? "active" : ""}`}
                onClick={() => setRightPanelTab("validation")}
                onKeyDown={(event) =>
                  handleTabListKeyDown(event, WORKSHOP_RIGHT_TABS, rightPanelTab, setRightPanelTab)
                }
              >
                Validate ({derived.validationReport.diagnostics.length})
              </button>
              <button
                id="workshop-tab-guide"
                type="button"
                role="tab"
                aria-selected={rightPanelTab === "guide"}
                aria-controls="workshop-tabpanel-guide"
                tabIndex={rightPanelTab === "guide" ? 0 : -1}
                className={`sim-tab-btn ${rightPanelTab === "guide" ? "active" : ""}`}
                onClick={() => setRightPanelTab("guide")}
                onKeyDown={(event) =>
                  handleTabListKeyDown(event, WORKSHOP_RIGHT_TABS, rightPanelTab, setRightPanelTab)
                }
              >
                Guide
              </button>
            </div>

            <div
              id={`workshop-tabpanel-${rightPanelTab}`}
              role="tabpanel"
              aria-labelledby={`workshop-tab-${rightPanelTab}`}
              className="panel-content"
            >
              {rightPanelTab === "inspector" ? (
                derived.selectedPart ? (
                  <PartInspectorPanel
                    key={derived.selectedPart.id}
                    part={derived.selectedPart}
                    parts={store.parts}
                    connections={store.connections}
                    foundation={store.foundation}
                    diagnostics={derived.selectedPartDiagnostics}
                    onPreviewTransform={store.previewPartTransform}
                    onApplyTransform={store.updatePartTransform}
                    onUpdateFoundationDimensions={store.updateFoundationDimensions}
                    onReplaceStructuralPart={store.replaceStructuralPart}
                    onDuplicatePart={store.duplicatePart}
                    onAttachPart={store.attachPart}
                    onDetachPart={store.detachPart}
                    onDeletePart={handleRequestDeletePart}
                    onUpdateImportedConfig={store.updateImportedPartConfiguration}
                    onAddCustomInterface={store.addCustomMountingInterface}
                    onRemoveCustomInterface={store.removeCustomMountingInterface}
                    electricalConnections={store.electricalConnections}
                    onRemoveElectricalConnection={store.removeElectricalConnection}
                    onViewComponentDetails={(componentId) =>
                      openHardwareDetails(componentId)
                    }
                  />
                ) : (
                  <div className="placeholder-content">
                    <div className="placeholder-icon">⊞</div>
                    <p>Select any installed component in the Assembly Tree or 3D Viewport to adjust Position, Rotation, Dimensions, or Mounting.</p>
                  </div>
                )
              ) : rightPanelTab === "validation" ? (
                <WorkshopValidationPanel
                  validationReport={derived.validationReport}
                  electricalConnectionCount={store.electricalConnections.length}
                  lastReplacementWarning={store.lastReplacementWarning}
                  onClearReplacementWarning={store.clearReplacementWarning}
                  onInspectPart={(partId) => {
                    store.setSelectedId(partId);
                    setRightPanelTab("inspector");
                  }}
                  onFocusElectricalDiagnostic={store.focusElectricalDiagnostic}
                  onOpenElectricalWorkspace={() => setWorkspaceMode("electrical")}
                  onOpenPartInspector={() => setRightPanelTab("inspector")}
                  foundation={store.foundation}
                  parts={store.parts}
                  connections={store.connections}
                  electricalConnections={store.electricalConnections}
                  latestFlightTest={latestFlightTest}
                  onFlightTestComplete={(res) => setLatestFlightTest(res)}
                  onExplainCrashAndFix={handleExplainCrashAndFix}
                />
              ) : rightPanelTab === "guide" ? (
                <EngineeringGuidePanel
                  report={engineeringGuide.report}
                  isAnalyzing={engineeringGuide.isAnalyzing}
                  error={engineeringGuide.error}
                  onRefresh={engineeringGuide.refresh}
                  onInspectTarget={handleInspectEngineeringFinding}
                  actionsByFindingId={engineeringActions.actionsByFindingId}
                  activeSolution={engineeringActions.activeSolution}
                  activeConversation={engineeringActions.activeConversation}
                  activeProposal={engineeringActions.activeProposal}
                  lastActionResult={engineeringActions.lastActionResult}
                  isActiveProposalStale={engineeringActions.isActiveProposalStale}
                  onRequestSolution={engineeringActions.requestSolution}
                  onDismissSolution={engineeringActions.dismissSolution}
                  onOpenConversation={engineeringActions.openConversation}
                  onCloseConversation={engineeringActions.closeConversation}
                  onSendConversationMessage={
                    engineeringActions.sendConversationMessage
                  }
                  onRefreshConversationContext={
                    engineeringActions.refreshConversationContext
                  }
                  onRequestActionPreview={engineeringActions.requestActionPreview}
                  onApproveAction={engineeringActions.approveActiveProposal}
                  onCancelAction={engineeringActions.cancelActiveProposal}
                  onDismissActionResult={engineeringActions.clearActionResult}
                />
              ) : (
                <WorkshopStageRightPanel
                  projectName={store.projectName}
                  stage={store.stage}
                  foundation={store.foundation}
                  parts={store.parts}
                  selectedPart={derived.selectedPart}
                  drivetrain={store.drivetrain}
                  drivetrainSlotCount={derived.drivetrainSlotCount}
                  drivetrainValidation={derived.drivetrainValidation}
                  poweredWheelAssemblies={derived.poweredWheelAssemblies}
                  mountedMotors={derived.mountedMotors}
                  mountedWheels={derived.mountedWheels}
                  wheelByMotorId={derived.wheelByMotorId}
                  motorMountZones={derived.motorMountZones}
                  occupiedZoneIds={derived.occupiedZoneIds}
                  structuralMotorCarriers={derived.structuralMotorCarriers}
                  selectedMotorDefinition={derived.selectedMotorDefinition}
                  selectedMountZoneId={store.selectedMountZoneId}
                  selectedWheelDefinition={derived.selectedWheelDefinition}
                  selectedWheelMotor={derived.selectedWheelMotor}
                  selectedWheelMotorId={store.selectedWheelMotorId}
                  selectedWheelMotorDefinition={derived.selectedWheelMotorDefinition}
                  selectedMotorWheel={derived.selectedMotorWheel}
                  selectedWheelDiameterCm={store.selectedWheelDiameterCm}
                  selectedWheelWidthCm={store.selectedWheelWidthCm}
                  selectedBatteryCatalogueId={store.selectedBatteryCatalogueId}
                  selectedBatteryDefinition={derived.selectedBatteryDefinition}
                  installedBattery={derived.installedBattery}
                  installedBatteryDefinition={derived.installedBatteryDefinition}
                  selectedControllerCatalogueId={store.selectedControllerCatalogueId}
                  selectedControllerDefinition={derived.selectedControllerDefinition}
                  installedController={derived.installedController}
                  installedControllerDefinition={derived.installedControllerDefinition}
                  selectedSensorCatalogueId={store.selectedSensorCatalogueId}
                  selectedSensorDefinition={derived.selectedSensorDefinition}
                  installedSensors={derived.installedSensors}
                  performanceProfile={derived.performanceProfile}
                  stabilityProfile={derived.stabilityProfile}
                  inertiaProfile={derived.inertiaProfile}
                  getMotorLocationLabel={derived.getMotorLocationLabel}
                  onSetStage={store.setStage}
                  onInspectFoundationChassis={() => {
                    store.setSelectedId("foundation-chassis");
                    setRightPanelTab("inspector");
                  }}
                  onOpenPartInspector={() => setRightPanelTab("inspector")}
                  onUpdateFoundationDimensions={store.updateFoundationDimensions}
                  onConfigureProceduralFoundation={store.configureProceduralFoundation}
                  onSetFoundationOptions={store.setFoundationOptions}
                  onConfirmFoundation={store.confirmFoundation}
                  onInstallBattery={store.installBattery}
                  onRemoveBattery={store.removeBattery}
                  onInstallController={store.installController}
                  onRemoveController={store.removeController}
                  onInstallSensor={store.installSensor}
                  onRemoveSensor={store.removeSensor}
                  onSelectMountZone={store.selectMountZone}
                  onPlaceMotor={store.placeMotor}
                  onMountMotorToParent={store.mountMotorToParent}
                  onReplaceMotor={store.replaceMotor}
                  onRemoveMotor={store.removeMotor}
                  onRotateMotor={store.rotateMotor}
                  onUpdateSelectedWheelDimensions={store.updateSelectedWheelDimensions}
                  onSelectWheelMotor={store.selectWheelMotor}
                  onAssignWheel={store.assignWheel}
                  onMountPassiveWheel={store.mountPassiveWheel}
                  onRemoveWheel={store.removeWheel}
                  onSetDrivetrainType={store.setDrivetrainType}
                  onSetDrivetrainAssignment={store.setDrivetrainAssignment}
                  onApplySuggestedDrivetrainMapping={
                    store.applySuggestedDrivetrainMapping
                  }
                  onFinishBuild={store.finishBuild}
                  connections={store.connections}
                  electricalConnections={store.electricalConnections}
                  onAutoMatchMultirotor={handleAutoMatchMultirotor}
                  onOpenValidation={handleOpenValidation}
                  onLaunchSimulation={() => setWorkspaceMode("simulation")}
                  onSelectPart={handleSelectAssemblyPart}
                  onDeletePart={handleRequestDeletePart}
                />
              )}
            </div>

            <div className="panel-footer">
              <div className="footer-label">
                SYSTEM
              </div>

              <div className="build-status">
                <span className="status-dot" />
                Editor Online
              </div>
            </div>
          </aside>
        </div>
      )}

      <footer className="statusbar">
        <span>
          {workspaceMode === "electrical"
            ? "ROBOT WARS / ELECTRICAL WORKSPACE"
            : "ROBOT WARS / WORKSHOP"}
        </span>
        <span>OBJECTS: {store.parts.length}</span>
        <span>WIRES: {store.electricalConnections.length}</span>
      </footer>

      <ConfirmActionDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? ""}
        description={pendingConfirm?.description ?? ""}
        confirmLabel={pendingConfirm?.confirmLabel ?? "Confirm"}
        tone={pendingConfirm?.tone ?? "danger"}
        onConfirm={() => pendingConfirm?.onConfirm()}
        onCancel={() => setPendingConfirm(null)}
      />

      <HardwareComponentDetailsModal
        componentId={inspectedHardwareId}
        displayLengthUnit="cm"
        activeWorkspaceMode={workspaceMode}
        onClose={() => setInspectedHardwareModal(null)}
        hasPrevious={hasPreviousInspected}
        hasNext={hasNextInspected}
        onPrevious={
          hasPreviousInspected
            ? () =>
                setInspectedHardwareModal((prev) =>
                  prev
                    ? {
                        ...prev,
                        componentId: inspectedNavigationIds[inspectedIndex - 1],
                      }
                    : null
                )
            : undefined
        }
        onNext={
          hasNextInspected
            ? () =>
                setInspectedHardwareModal((prev) =>
                  prev
                    ? {
                        ...prev,
                        componentId: inspectedNavigationIds[inspectedIndex + 1],
                      }
                    : null
                )
            : undefined
        }
        onAddToRobot={handleAddInspectedToRobot}
        addToRobotDisabled={addToRobotDisabled}
        addToRobotDisabledReason={addToRobotDisabledReason}
        onAddToSchematic={handleAddInspectedToSchematic}
      />
    </div>
  );
}

export default App;
