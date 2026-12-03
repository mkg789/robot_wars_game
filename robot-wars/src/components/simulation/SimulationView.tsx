import { Canvas } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  compileVisualProgramToRoutine,
  EMPTY_VISUAL_TRACE,
  invalidateStaleVisualProgramRoutine,
} from "../../features/programming/programmingApi";
import type {
  VisualProgramExecutionTrace,
} from "../../features/programming/programmingApi";
import type { RobotControlRoutine } from "../../features/robotics/roboticsApi";
import {
  MissionSession,
  type MissionDefinition,
  type MissionEvaluation,
  type MissionId,
  type MissionLifecycleState,
  type MissionObservation,
} from "../../features/missions/missionApi";
import { buildAssemblyInspectionSummary } from "../../features/simulation/logic/simulationAssembly";
import {
  computeDefaultSimulationCameraPose,
  type SimulationCameraMode,
  type SimulationCameraPreset,
} from "../../features/simulation/logic/simulationCamera";
import { shouldHandleSimulationDriveShortcut } from "../../features/simulation/logic/simulationKeyboard";
import { handleTabListKeyDown } from "../../features/robot-builder/logic/uiAccessibility";
import {
  mapKeyboardKeyToDriveAction,
  NEUTRAL_DRIVE_CONTROLS,
  SIMULATION_ARENA_PRESETS,
  SimulationWorld,
} from "../../features/simulation/simulationApi";
import type {
  SimulationDriveControls,
  SimulationTelemetrySnapshot,
  SimulationRobotConfig,
} from "../../features/simulation/simulationApi";
import { createRobotWarsApplication } from "../../integration/application";
import {
  createProgrammingRuntimeCapability,
  createSimulationRuntimeCapability,
} from "../../integration/robotRuntimeDomainAdapters";
import {
  createRobotRuntimeValidationCapabilities,
  type RuntimeRobotAssemblySnapshot,
} from "../../integration/robotRuntimeDomainCapabilities";
import type {
  RobotRuntime,
} from "../../integration/robotRuntime";
import type {
  RobotRuntimeEvents,
  RobotRuntimeState,
} from "../../integration/robotRuntimeContracts";
import { useRobotStore } from "../../store/robotStore";
import {
  createSimulationRuntimeMonitor,
  DEFAULT_RUNTIME_MONITOR_THROTTLE_MS,
  type EngineeringFinding,
  type SimulationRuntimeObservation,
} from "../../features/engineering-guide/engineeringGuideApi";
import { useEngineeringActions } from "../../hooks/useEngineeringActions";
import { useEngineeringGuide } from "../../hooks/useEngineeringGuide";
import { EngineeringGuidePanel } from "../engineering-guide/EngineeringGuidePanel";
import VisualProgrammingWorkspace from "../programming/VisualProgrammingWorkspace";
import RoboticsTelemetrySection from "./RoboticsTelemetrySection";
import SimulationControlPanel from "./SimulationControlPanel";
import MissionPanel from "./MissionPanel";
import SimulationScene from "./SimulationScene";

interface SimulationViewProps {
  readonly onExitSimulation: () => void;
  readonly initialViewMode?: "arena" | "programming";
  readonly focusedInstructionId?: string | null;
}

type KeyAction = keyof SimulationDriveControls;

type SimulationRuntimeApplication = ReturnType<
  typeof createRobotWarsApplication<
    { applicationName: string },
    RobotRuntimeEvents
  >
>;

interface SimulationRuntimeSession {
  readonly application: SimulationRuntimeApplication;
  readonly runtime: RobotRuntime<SimulationRobotConfig, RobotControlRoutine>;
  readonly subscriptions: Array<() => void>;
  ready: Promise<boolean>;
  cancelled: boolean;
}

const CAMERA_PRESET_OPTIONS: ReadonlyArray<{
  readonly id: SimulationCameraPreset;
  readonly label: string;
}> = [
  { id: "overview", label: "Overview" },
  { id: "front", label: "Front" },
  { id: "rear", label: "Rear" },
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
  { id: "top", label: "Top" },
];

type LeftPanelTab = "controls" | "program" | "missions" | "inspector" | "guide";
const LEFT_PANEL_TABS: readonly LeftPanelTab[] = [
  "controls",
  "program",
  "missions",
  "inspector",
  "guide",
];

function getMissionObservation(world: SimulationWorld): MissionObservation {
  return {
    telemetry: world.getTelemetrySnapshot(),
    odometry: world.getOdometryState(),
    controlState: world.getControlState(),
  };
}

/**
 * Interactive Simulation Environment (Phase 4.2).
 *
 * Coordinates SimulationWorld lifecycle, keyboard/UI drive controls, 3D viewport,
 * collision visualization, and read-only telemetry presentation.
 */
export default function SimulationView({
  onExitSimulation,
  initialViewMode = "arena",
  focusedInstructionId = null,
}: SimulationViewProps) {
  const parts = useRobotStore((state) => state.parts);
  const connections = useRobotStore((state) => state.connections);
  const drivetrain = useRobotStore((state) => state.drivetrain);
  const foundation = useRobotStore((state) => state.foundation);
  const electricalConnections = useRobotStore(
    (state) => state.electricalConnections
  );
  const selectedArenaId = useRobotStore((state) => state.selectedArenaId);
  const setSelectedArenaId = useRobotStore((state) => state.setSelectedArenaId);
  const visualProgram = useRobotStore((state) => state.visualProgram);
  const setVisualProgram = useRobotStore((state) => state.setVisualProgram);

  const selectedPreset = useMemo(
    () =>
      SIMULATION_ARENA_PRESETS.find((p) => p.id === selectedArenaId) ??
      SIMULATION_ARENA_PRESETS[0],
    [selectedArenaId]
  );
  const selectedArenaRef = useRef(selectedPreset.arena);

  // Compile robot configuration once per assembly session
  const initResult = useMemo(
    () =>
      SimulationWorld.fromAssembly({
        parts,
        connections,
        drivetrain,
        foundation,
        electricalConnections,
        arena: SIMULATION_ARENA_PRESETS[0].arena,
      }),
    [parts, connections, drivetrain, foundation, electricalConnections]
  );

  const world = initResult.world;

  const [telemetry, setTelemetry] = useState<SimulationTelemetrySnapshot | null>(
    () => (world ? world.getTelemetrySnapshot() : null)
  );
  const [driveControls, setDriveControls] = useState<SimulationDriveControls>(
    NEUTRAL_DRIVE_CONTROLS
  );
  const [controlState, setControlState] = useState(() =>
    world ? world.getControlState() : null
  );
  const [sensorsSnapshot, setSensorsSnapshot] = useState(() =>
    world ? world.getSensorsSnapshot() : null
  );
  const [simViewMode, setSimViewMode] = useState<"arena" | "programming">(
    initialViewMode
  );
  const [visualTrace, setVisualTrace] =
    useState<VisualProgramExecutionTrace>(EMPTY_VISUAL_TRACE);
  const [cameraMode, setCameraMode] = useState<SimulationCameraMode>("orbit");
  const [cameraPreset, setCameraPreset] =
    useState<SimulationCameraPreset>("overview");
  const [cameraResetKey, setCameraResetKey] = useState(0);
  const [leftPanelTab, setLeftPanelTab] = useState<LeftPanelTab>("controls");
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const pressedKeysRef = useRef<Set<KeyAction>>(new Set());
  const runtimeSessionRef = useRef<SimulationRuntimeSession | null>(null);
  const runtimeSequenceRef = useRef(0);
  const missionSessionRef = useRef<MissionSession | null>(null);
  const isMountedRef = useRef(false);
  const [runtimeState, setRuntimeState] = useState<RobotRuntimeState | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [selectedMissionId, setSelectedMissionId] = useState<MissionId | null>(
    null
  );
  const [missionState, setMissionState] =
    useState<MissionLifecycleState | null>(null);
  const [missionEvaluation, setMissionEvaluation] =
    useState<MissionEvaluation | null>(null);
  const [runtimeObservation, setRuntimeObservation] =
    useState<SimulationRuntimeObservation | null>(null);
  const [guideFocusedInstructionId, setGuideFocusedInstructionId] = useState<
    string | null
  >(null);

  const disposeRuntimeSession = useCallback(
    async (session: SimulationRuntimeSession): Promise<void> => {
      session.cancelled = true;
      try {
        await session.ready;
        await session.application.dispose();
      } finally {
        for (const unsubscribe of session.subscriptions) unsubscribe();
        if (runtimeSessionRef.current === session) {
          runtimeSessionRef.current = null;
        }
      }
    },
    []
  );

  const inspectionSummary = useMemo(() => {
    if (!world) return null;
    return buildAssemblyInspectionSummary({
      parts,
      connections,
      drivetrain,
      foundation,
      robotConfig: world.getRobotConfig(),
      footprint: world.getRobotFootprint(),
    });
  }, [world, parts, connections, drivetrain, foundation]);

  const activeSelectedPartId =
    selectedPartId &&
    inspectionSummary?.items.some((item) => item.partId === selectedPartId)
      ? selectedPartId
      : null;

  const {
    report: guideReport,
    isAnalyzing: isGuideAnalyzing,
    error: guideError,
    refresh: refreshGuide,
  } = useEngineeringGuide({
    enabled: Boolean(world),
    simulationRuntime: runtimeObservation,
  });

  const {
    activeSolution: simActiveSolution,
    activeConversation: simActiveConversation,
    requestSolution: requestSimSolution,
    dismissSolution: dismissSimSolution,
    openConversation: openSimConversation,
    closeConversation: closeSimConversation,
    sendConversationMessage: sendSimConversationMessage,
    refreshConversationContext: refreshSimConversationContext,
  } = useEngineeringActions({
    report: guideReport,
    enabled: Boolean(world),
    allowAutomaticActions: false,
  });

  const handleInspectGuideTarget = useCallback(
    (finding: EngineeringFinding) => {
      const target = finding.target;
      if (
        target?.instructionId ||
        (finding.domain === "programming" && !target?.partId)
      ) {
        setGuideFocusedInstructionId(target?.instructionId ?? null);
        setSimViewMode("programming");
        return;
      }

      if (target?.partId) {
        if (
          inspectionSummary?.items.some(
            (item) => item.partId === target.partId
          )
        ) {
          setSelectedPartId(target.partId);
        }
        setLeftPanelTab("inspector");
      }
    },
    [inspectionSummary]
  );

  const guideIssueCount =
    (guideReport?.counts.error ?? 0) + (guideReport?.counts.warning ?? 0);

  useEffect(() => {
    selectedArenaRef.current = selectedPreset.arena;
  }, [selectedPreset.arena]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Lifecycle subscription & cleanup on unmount
  useEffect(() => {
    if (!world) return;
    if (world.getArena().id !== selectedArenaRef.current.id) {
      world.setArena(selectedArenaRef.current);
    }
    const pressedKeys = pressedKeysRef.current;
    const syncFromWorld = () => {
      const nextControl = world.getControlState();
      setTelemetry(world.getTelemetrySnapshot());
      setDriveControls(world.getActiveControls());
      setControlState(nextControl);
      setSensorsSnapshot(world.getSensorsSnapshot());
      if (
        nextControl.executionTrace === null &&
        nextControl.programStatus === "idle"
      ) {
        setVisualTrace(EMPTY_VISUAL_TRACE);
      }
    };
    syncFromWorld();
    const unsubscribe = world.subscribe(syncFromWorld);
    const runtimeMonitor = createSimulationRuntimeMonitor({
      world,
      throttleMs: DEFAULT_RUNTIME_MONITOR_THROTTLE_MS,
      onObservation: (observation) => {
        if (isMountedRef.current) {
          setRuntimeObservation(observation);
        }
      },
    });
    return () => {
      runtimeMonitor.dispose();
      unsubscribe();
      pressedKeys.clear();
      if (isMountedRef.current) {
        setRuntimeObservation(null);
      }
      const session = runtimeSessionRef.current;
      if (session) {
        void disposeRuntimeSession(session).catch((error: unknown) => {
          console.error("Failed to dispose Robot Runtime.", error);
        });
      }
      world.dispose();
    };
  }, [world, disposeRuntimeSession]);

  useEffect(() => {
    const missionSession = missionSessionRef.current;
    if (
      !world ||
      !missionSession ||
      missionSession.state !== "running" ||
      !telemetry ||
      !controlState
    ) {
      return;
    }
    const evaluation = missionSession.progress(getMissionObservation(world));
    if (evaluation) setMissionEvaluation(evaluation);
  }, [world, telemetry, controlState]);

  // Keyboard drive bindings + blur / visibility loss protection (3D Arena mode only)
  useEffect(() => {
    if (!world || simViewMode !== "arena") return;
    const pressedKeys = pressedKeysRef.current;

    const applyKeysToWorld = () => {
      const next: SimulationDriveControls = {
        forward: pressedKeys.has("forward"),
        reverse: pressedKeys.has("reverse"),
        left: pressedKeys.has("left"),
        right: pressedKeys.has("right"),
      };
      world.setDriveControls(next);
      setDriveControls(world.getActiveControls());
    };

    const clearAllInputs = () => {
      pressedKeys.clear();
      world.clearInputs();
      setDriveControls(NEUTRAL_DRIVE_CONTROLS);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!shouldHandleSimulationDriveShortcut(event)) return;

      if (event.code === "Space") {
        event.preventDefault();
        clearAllInputs();
        return;
      }

      const action = mapKeyboardKeyToDriveAction(event.key);
      if (!action) return;
      event.preventDefault();

      if (!pressedKeys.has(action)) {
        pressedKeys.add(action);
        applyKeysToWorld();
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const action = mapKeyboardKeyToDriveAction(event.key);
      if (!action) return;
      if (pressedKeys.delete(action)) {
        applyKeysToWorld();
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearAllInputs();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", clearAllInputs);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", clearAllInputs);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      const hadPressed = pressedKeys.size > 0;
      pressedKeys.clear();
      const ctrl = world.getControlState();
      if (
        hadPressed ||
        ctrl.controlSource === "manual" ||
        ctrl.programStatus !== "running"
      ) {
        world.clearInputs();
      }
    };
  }, [world, simViewMode]);

  // Invalidate any compiled visual program routine on world when visualProgram source changes
  useEffect(() => {
    if (!world) return;
    invalidateStaleVisualProgramRoutine(world, visualProgram, setVisualTrace);
  }, [world, visualProgram]);

  // Keep simulation ticking when executing visual routines inside the Program Builder view
  useEffect(() => {
    if (!world || simViewMode !== "programming") return;
    let rafId = 0;
    let prevTs = performance.now();
    let telemetryAcc = 0;
    let lastProgramStatus = world.getControlState().programStatus;
    let lastLifecycleStatus = world.getLifecycleStatus();
    let lastHistoryLen = world.getControlState().executionTrace?.history.length ?? 0;
    let lastActiveInstr =
      world.getControlState().executionTrace?.activeInstructionId ?? null;

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0.001, (now - prevTs) / 1000));
      prevTs = now;
      if (world.getLifecycleStatus() === "running") {
        world.stepFrame(dt);
        telemetryAcc += dt;
        const nextControl = world.getControlState();
        const nextLifecycle = world.getLifecycleStatus();
        const nextHistoryLen = nextControl.executionTrace?.history.length ?? 0;
        const nextActiveInstr =
          nextControl.executionTrace?.activeInstructionId ?? null;
        const stateChanged =
          nextControl.programStatus !== lastProgramStatus ||
          nextLifecycle !== lastLifecycleStatus ||
          nextHistoryLen !== lastHistoryLen ||
          nextActiveInstr !== lastActiveInstr;

        if (stateChanged || telemetryAcc >= 0.08) {
          telemetryAcc = 0;
          lastProgramStatus = nextControl.programStatus;
          lastLifecycleStatus = nextLifecycle;
          lastHistoryLen = nextHistoryLen;
          lastActiveInstr = nextActiveInstr;
          setTelemetry(world.getTelemetrySnapshot());
          setControlState(nextControl);
          setSensorsSnapshot(world.getSensorsSnapshot());
        }
      } else {
        telemetryAcc = 0;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (world.getControlState().programStatus !== "running") {
        world.clearInputs();
      }
    };
  }, [world, simViewMode]);

  const handleTelemetryTick = useCallback(
    (t: SimulationTelemetrySnapshot) => {
      setTelemetry(t);
      if (world) {
        setControlState(world.getControlState());
        setSensorsSnapshot(world.getSensorsSnapshot());
      }
    },
    [world]
  );

  const arenaForCamera = world ? world.getArena() : selectedPreset.arena;
  const initialCameraPose = useMemo(
    () => computeDefaultSimulationCameraPose(arenaForCamera),
    [arenaForCamera]
  );

  const setDirectionalControl = (action: KeyAction, active: boolean) => {
    if (!world) return;
    if (active) {
      pressedKeysRef.current.add(action);
    } else {
      pressedKeysRef.current.delete(action);
    }
    world.setDriveControls({
      forward: pressedKeysRef.current.has("forward"),
      reverse: pressedKeysRef.current.has("reverse"),
      left: pressedKeysRef.current.has("left"),
      right: pressedKeysRef.current.has("right"),
    });
    setDriveControls(world.getActiveControls());
  };

  const handleStopAll = () => {
    if (!world) return;
    pressedKeysRef.current.clear();
    world.clearInputs();
    setDriveControls(NEUTRAL_DRIVE_CONTROLS);
  };

  const handleSelectMission = useCallback(
    (mission: MissionDefinition) => {
      const session = new MissionSession(mission);
      const transition = session.select();
      if (!transition.ok) {
        setRuntimeError(transition.error ?? "Unable to select mission.");
        return;
      }
      missionSessionRef.current = session;
      setSelectedMissionId(mission.id);
      setMissionState(session.state);
      setMissionEvaluation(null);
      setRuntimeError(null);
      if (mission.environment) {
        const preset = SIMULATION_ARENA_PRESETS.find(
          (item) => item.id === mission.environment?.arenaPresetId
        );
        if (!preset) {
          setRuntimeError(
            `Mission arena '${mission.environment.arenaPresetId}' is unavailable.`
          );
          return;
        }
        setSelectedArenaId(preset.id);
        world?.setArena(preset.arena);
      }
    },
    [setSelectedArenaId, world]
  );

  const runProgramThroughRuntime = useCallback(
    async (
      compileRoutine: () => RobotControlRoutine,
      missionSession?: MissionSession
    ): Promise<void> => {
      if (!world) return;
      const previousSession = runtimeSessionRef.current;
      if (previousSession) {
        try {
          await disposeRuntimeSession(previousSession);
        } catch (error) {
          setRuntimeError(
            error instanceof Error ? error.message : String(error)
          );
          return;
        }
      }

      if (missionSession) {
        const transition = missionSession.prepare();
        if (!transition.ok) {
          setRuntimeError(transition.error ?? "Unable to prepare mission.");
          return;
        }
        setMissionState(missionSession.state);
        setMissionEvaluation(null);
      }
      setRuntimeError(null);
      setRuntimeState("idle");
      const snapshot: RuntimeRobotAssemblySnapshot = {
        parts,
        connections,
        electricalConnections,
        foundation,
        drivetrain,
      };
      const application = createRobotWarsApplication<
        { applicationName: string },
        RobotRuntimeEvents
      >({ applicationName: "Robot Wars" });
      const validation = createRobotRuntimeValidationCapabilities(
        () => snapshot
      );
      const runtime = application.createRuntime(
        `simulation-${Date.now()}-${++runtimeSequenceRef.current}`,
        {
          ...validation,
          simulation: createSimulationRuntimeCapability(
            world,
            () => snapshot
          ),
          programming: createProgrammingRuntimeCapability(
            world,
            compileRoutine
          ),
        }
      );
      const session: SimulationRuntimeSession = {
        application,
        runtime,
        subscriptions: [],
        ready: Promise.resolve(false),
        cancelled: false,
      };
      runtimeSessionRef.current = session;
      session.subscriptions.push(
        runtime.events.subscribe("runtime.stateChanged", (event) => {
          application.events.publish("runtime.stateChanged", event);
        }),
        runtime.events.subscribe("runtime.failed", (event) => {
          application.events.publish("runtime.failed", event);
        }),
        runtime.events.subscribe("runtime.completed", (event) => {
          application.events.publish("runtime.completed", event);
        }),
        application.events.subscribe("runtime.stateChanged", (event) => {
          if (
            isMountedRef.current &&
            runtimeSessionRef.current === session
          ) {
            setRuntimeState(event.state);
          }
        }),
        application.events.subscribe("runtime.failed", (event) => {
          if (
            isMountedRef.current &&
            runtimeSessionRef.current === session
          ) {
            setRuntimeError(event.error.message);
          }
        })
      );

      session.ready = (async () => {
        try {
          await application.initialize();
          if (session.cancelled) return false;
          const prepared = await runtime.prepare();
          if (!prepared.ok) throw prepared.error;
          if (session.cancelled) return false;
          const validated = await runtime.validate();
          if (!validated.ok) throw validated.error;
          if (session.cancelled) return false;
          const compiled = await runtime.compile();
          if (!compiled.ok) throw compiled.error;
          if (session.cancelled) return false;
          const initialized = await runtime.initialize();
          if (!initialized.ok) throw initialized.error;
          if (missionSession) {
            const started = missionSession.start(getMissionObservation(world));
            if (!started.ok) throw new Error(started.error);
            if (isMountedRef.current) setMissionState(missionSession.state);
          }
          return !session.cancelled;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (missionSession) {
            const evaluation = missionSession.fail(
              getMissionObservation(world),
              message
            );
            if (isMountedRef.current && evaluation) {
              setMissionState(missionSession.state);
              setMissionEvaluation(evaluation);
            }
          }
          if (isMountedRef.current && !session.cancelled) {
            setRuntimeError(message);
          }
          return false;
        }
      })();

      if (!(await session.ready) || session.cancelled) return;
      const result = await runtime.execute();
      if (
        missionSession &&
        missionSession.state !== "cancelled" &&
        !session.cancelled &&
        isMountedRef.current
      ) {
        const observation = getMissionObservation(world);
        const evaluation = result.ok
          ? missionSession.complete(observation)
          : missionSession.fail(observation, result.error.message);
        setMissionState(missionSession.state);
        setMissionEvaluation(evaluation);
      }
      if (!result.ok && isMountedRef.current && !session.cancelled) {
        setRuntimeError(result.error.message);
      }
    },
    [
      world,
      parts,
      connections,
      electricalConnections,
      foundation,
      drivetrain,
      disposeRuntimeSession,
    ]
  );

  const handleStartMission = useCallback(
    (
      mission: MissionDefinition,
      program: RobotControlRoutine | "visual-program"
    ) => {
      let missionSession = missionSessionRef.current;
      if (
        !missionSession ||
        missionSession.mission.id !== mission.id ||
        missionSession.state === "completed" ||
        missionSession.state === "failed" ||
        missionSession.state === "cancelled"
      ) {
        missionSession = new MissionSession(mission);
        const selected = missionSession.select();
        if (!selected.ok) {
          setRuntimeError(selected.error ?? "Unable to select mission.");
          return;
        }
        missionSessionRef.current = missionSession;
        setSelectedMissionId(mission.id);
        setMissionState(missionSession.state);
      }

      const compileRoutine =
        program === "visual-program"
          ? () => compileVisualProgramToRoutine(visualProgram, setVisualTrace)
          : () => program;
      void runProgramThroughRuntime(compileRoutine, missionSession);
    },
    [runProgramThroughRuntime, visualProgram]
  );

  const handlePauseProgram = useCallback(async () => {
    const session = runtimeSessionRef.current;
    if (session?.runtime.state === "executing") {
      const result = await session.runtime.pause();
      if (!result.ok && isMountedRef.current) {
        setRuntimeError(result.error.message);
      }
      return;
    }
    world?.pauseProgram();
  }, [world]);

  const handleResumeProgram = useCallback(async () => {
    const session = runtimeSessionRef.current;
    if (session?.runtime.state === "paused") {
      const result = await session.runtime.resume();
      if (!result.ok && isMountedRef.current) {
        setRuntimeError(result.error.message);
      }
      return;
    }
    world?.resumeProgram();
  }, [world]);

  const handleStopProgram = useCallback(async () => {
    const missionSession = missionSessionRef.current;
    if (
      world &&
      missionSession &&
      ["selected", "preparing", "running"].includes(missionSession.state)
    ) {
      const evaluation = missionSession.cancel(getMissionObservation(world));
      setMissionState(missionSession.state);
      if (evaluation) setMissionEvaluation(evaluation);
    }
    const session = runtimeSessionRef.current;
    if (!session) {
      world?.stopProgram();
      return;
    }
    if (
      session.runtime.state === "stopping" ||
      session.runtime.state === "disposing"
    ) {
      return;
    }
    if (
      ![
        "initialized",
        "executing",
        "paused",
        "completed",
        "stopped",
        "failed",
        "disposed",
      ].includes(session.runtime.state)
    ) {
      world?.stopProgram();
      void disposeRuntimeSession(session).catch((error: unknown) => {
        if (isMountedRef.current) {
          setRuntimeError(error instanceof Error ? error.message : String(error));
        }
      });
      return;
    }
    const result = await session.runtime.stop();
    if (!result.ok && isMountedRef.current) {
      setRuntimeError(result.error.message);
    }
  }, [world, disposeRuntimeSession]);

  const handleManualControl = useCallback(async () => {
    await handleStopProgram();
    world?.setManualControlMode();
  }, [world, handleStopProgram]);

  const handlePauseSimulation = useCallback(async () => {
    pressedKeysRef.current.clear();
    const session = runtimeSessionRef.current;
    if (session?.runtime.state === "executing") {
      const result = await session.runtime.pause();
      if (!result.ok && isMountedRef.current) {
        setRuntimeError(result.error.message);
      }
    }
    world?.pause();
  }, [world]);

  const handleResumeSimulation = useCallback(async () => {
    const session = runtimeSessionRef.current;
    if (session?.runtime.state === "paused") {
      const result = await session.runtime.resume();
      if (!result.ok && isMountedRef.current) {
        setRuntimeError(result.error.message);
      }
    }
    world?.resume();
  }, [world]);

  const handleResetSimulation = useCallback(async () => {
    await handleStopProgram();
    world?.reset();
    setVisualTrace(EMPTY_VISUAL_TRACE);
  }, [world, handleStopProgram]);

  const handleRunVisualProgram = useCallback(() => {
    void runProgramThroughRuntime(() =>
      compileVisualProgramToRoutine(visualProgram, setVisualTrace)
    );
  }, [runProgramThroughRuntime, visualProgram]);

  // Invalid configuration / initialization error state
  if (!initResult.success || !world || !telemetry) {
    return (
      <div className="workshop simulation-shell">
        <header className="topbar">
          <div className="brand">
            <div className="brand-icon">R</div>
            <div>
              <div className="brand-name">ROBOT WARS</div>
              <div className="brand-subtitle">SIMULATION ENVIRONMENT</div>
            </div>
          </div>

          <div className="project-name">
            <span className="status-dot status-dot-error" />
            Simulation Initialization Failed
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="primary-button"
              onClick={onExitSimulation}
            >
              Back to Workshop
            </button>
          </div>
        </header>

        <div className="simulation-error-screen" role="alert">
          <div className="simulation-error-card">
            <div className="section-label">CONFIGURATION VALIDATION</div>
            <h2>Unable to Initialize Simulation</h2>
            <p>
              Complete and validate your robot foundation, battery, motors,
              wheels, and drivetrain mapping in the Workshop before launching
              the physics simulation.
            </p>
            <ul className="simulation-error-list">
              {initResult.errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
            <button
              type="button"
              className="primary-button"
              onClick={onExitSimulation}
            >
              Return to Engineering Workshop
            </button>
          </div>
        </div>
      </div>
    );
  }

  const robotConfig = world.getRobotConfig();
  const footprint = world.getRobotFootprint();
  const arena = world.getArena();
  const status = telemetry.lifecycleStatus;
  const simulationError = world.getLastError();

  const handleSelectCameraPreset = (preset: SimulationCameraPreset) => {
    setCameraPreset(preset);
    if (preset !== "overview") {
      setCameraMode("orbit");
    }
    setCameraResetKey((prev) => prev + 1);
  };

  return (
    <div className="workshop simulation-shell">
      {/* HEADER */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">R</div>
          <div>
            <div className="brand-name">ROBOT WARS</div>
            <div className="brand-subtitle">PLANAR SIMULATION ARENA</div>
          </div>
        </div>

        <div className="project-name">
          <span
            className={`status-dot ${
              status === "running"
                ? ""
                : status === "error"
                  ? "status-dot-error"
                  : "status-dot-paused"
            }`}
          />
          {arena.name} · {status.toUpperCase()}
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className={`top-button ${simViewMode === "arena" ? "active-mode" : ""}`}
            aria-pressed={simViewMode === "arena"}
            onClick={() => setSimViewMode("arena")}
          >
            3D Arena
          </button>
          <button
            type="button"
            className={`top-button ${simViewMode === "programming" ? "active-mode" : ""}`}
            aria-pressed={simViewMode === "programming"}
            onClick={() => setSimViewMode("programming")}
          >
            ◫ Program Builder
          </button>
          <button
            type="button"
            className="top-button"
            onClick={() => {
              pressedKeysRef.current.clear();
              world.dispose();
              onExitSimulation();
            }}
          >
            ← Back to Workshop
          </button>
        </div>
      </header>

      {/* MAIN LAYOUT */}
      <div className="main-layout">
        {simViewMode === "programming" ? (
          <VisualProgrammingWorkspace
            world={world}
            program={visualProgram}
            onProgramChange={setVisualProgram}
            controlState={controlState ?? world.getControlState()}
            sensorsSnapshot={sensorsSnapshot}
            trace={
              controlState?.executionTrace ??
              world.getControlState().executionTrace ??
              visualTrace
            }
            onTraceChange={setVisualTrace}
            onSwitchTo3DArena={() => {
              setGuideFocusedInstructionId(null);
              setSimViewMode("arena");
            }}
            runtimeState={runtimeState}
            runtimeError={runtimeError}
            focusedInstructionId={guideFocusedInstructionId ?? focusedInstructionId}
            onRunProgram={handleRunVisualProgram}
            onPauseProgram={() => void handlePauseProgram()}
            onResumeProgram={() => void handleResumeProgram()}
            onStopProgram={() => void handleStopProgram()}
          />
        ) : (
        <>
        {/* LEFT CONTROL & INSPECTION PANEL */}
        <aside className="left-panel">
          <div className="panel-heading">SIMULATION &amp; ASSEMBLY</div>
          <div className="panel-content">
            <div className="section-label">LIFECYCLE</div>
            <div className="sim-lifecycle-actions">
              {status === "ready" && (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => world.start()}
                >
                  Start Simulation
                </button>
              )}
              {status === "running" && (
                <button
                  type="button"
                  className="top-button sim-pause-button"
                  onClick={() => void handlePauseSimulation()}
                >
                  Pause
                </button>
              )}
              {status === "paused" && (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => void handleResumeSimulation()}
                >
                  Resume
                </button>
              )}
              <button
                type="button"
                className={status === "error" ? "primary-button" : "top-button"}
                onClick={() => void handleResetSimulation()}
              >
                {status === "error" ? "Recover / Reset" : "Reset"}
              </button>
            </div>

            {simulationError && (
              <div className="sim-runtime-error" role="alert">
                {simulationError}
              </div>
            )}

            <div className="sim-panel-tabs" role="tablist" aria-label="Left panel views">
              <button
                type="button"
                role="tab"
                id="sim-tab-controls"
                aria-controls="sim-tabpanel-left"
                aria-selected={leftPanelTab === "controls"}
                tabIndex={leftPanelTab === "controls" ? 0 : -1}
                className={`sim-tab-btn ${leftPanelTab === "controls" ? "active" : ""}`}
                onClick={() => setLeftPanelTab("controls")}
                onKeyDown={(e) =>
                  handleTabListKeyDown(e, LEFT_PANEL_TABS, leftPanelTab, setLeftPanelTab)
                }
              >
                Drive &amp; Arena
              </button>
              <button
                type="button"
                role="tab"
                id="sim-tab-program"
                aria-controls="sim-tabpanel-left"
                aria-selected={leftPanelTab === "program"}
                tabIndex={leftPanelTab === "program" ? 0 : -1}
                className={`sim-tab-btn ${leftPanelTab === "program" ? "active" : ""}`}
                onClick={() => setLeftPanelTab("program")}
                onKeyDown={(e) =>
                  handleTabListKeyDown(e, LEFT_PANEL_TABS, leftPanelTab, setLeftPanelTab)
                }
              >
                Control API
              </button>
              <button
                type="button"
                role="tab"
                id="sim-tab-missions"
                aria-controls="sim-tabpanel-left"
                aria-selected={leftPanelTab === "missions"}
                tabIndex={leftPanelTab === "missions" ? 0 : -1}
                className={`sim-tab-btn ${leftPanelTab === "missions" ? "active" : ""}`}
                onClick={() => setLeftPanelTab("missions")}
                onKeyDown={(e) =>
                  handleTabListKeyDown(e, LEFT_PANEL_TABS, leftPanelTab, setLeftPanelTab)
                }
              >
                Missions
              </button>
              <button
                type="button"
                role="tab"
                id="sim-tab-inspector"
                aria-controls="sim-tabpanel-left"
                aria-selected={leftPanelTab === "inspector"}
                tabIndex={leftPanelTab === "inspector" ? 0 : -1}
                className={`sim-tab-btn ${leftPanelTab === "inspector" ? "active" : ""}`}
                onClick={() => setLeftPanelTab("inspector")}
                onKeyDown={(e) =>
                  handleTabListKeyDown(e, LEFT_PANEL_TABS, leftPanelTab, setLeftPanelTab)
                }
              >
                Inspect ({inspectionSummary?.componentCount ?? 0})
              </button>
              <button
                type="button"
                role="tab"
                id="sim-tab-guide"
                aria-controls="sim-tabpanel-left"
                aria-selected={leftPanelTab === "guide"}
                tabIndex={leftPanelTab === "guide" ? 0 : -1}
                className={`sim-tab-btn ${leftPanelTab === "guide" ? "active" : ""}`}
                onClick={() => setLeftPanelTab("guide")}
                onKeyDown={(e) =>
                  handleTabListKeyDown(e, LEFT_PANEL_TABS, leftPanelTab, setLeftPanelTab)
                }
              >
                Guide ({guideIssueCount})
              </button>
            </div>

            <div
              id="sim-tabpanel-left"
              role="tabpanel"
              aria-labelledby={`sim-tab-${leftPanelTab}`}
            >
            {leftPanelTab === "controls" ? (
              <>
                <div className="section-label">ARENA SELECTION</div>
            <label className="sim-select-field">
              <span>Arena Configuration</span>
              <select
                aria-label="Simulation arena"
                value={selectedArenaId}
                onChange={(event) => {
                  const nextArenaId = event.target.value;
                  setSelectedArenaId(nextArenaId);
                  const nextPreset = SIMULATION_ARENA_PRESETS.find(
                    (p) => p.id === nextArenaId
                  );
                  if (world && nextPreset) {
                    pressedKeysRef.current.clear();
                    world.setArena(nextPreset.arena);
                  }
                }}
              >
                {SIMULATION_ARENA_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="sim-arena-meta">
              <span>
                {arena.dimensions.lengthM}m × {arena.dimensions.widthM}m
              </span>
              <span>
                {arena.barriers.length} obstacle{arena.barriers.length === 1 ? "" : "s"} ·{" "}
                {arena.surfaceZones.length} zone{arena.surfaceZones.length === 1 ? "" : "s"}
              </span>
            </div>
            <p className="builder-intro">{selectedPreset.description}</p>

            <div className="section-label">DRIVE CONTROLS</div>
            <div className="sim-drive-pad" role="group" aria-label="Robot drive controls">
              <div />
              <button
                type="button"
                className={`sim-drive-btn ${driveControls.forward ? "active" : ""}`}
                onPointerDown={() => setDirectionalControl("forward", true)}
                onPointerUp={() => setDirectionalControl("forward", false)}
                onPointerLeave={() => setDirectionalControl("forward", false)}
                onPointerCancel={() => setDirectionalControl("forward", false)}
              >
                ▲ W
              </button>
              <div />
              <button
                type="button"
                className={`sim-drive-btn ${driveControls.left ? "active" : ""}`}
                onPointerDown={() => setDirectionalControl("left", true)}
                onPointerUp={() => setDirectionalControl("left", false)}
                onPointerLeave={() => setDirectionalControl("left", false)}
                onPointerCancel={() => setDirectionalControl("left", false)}
              >
                ◀ A
              </button>
              <button
                type="button"
                className="sim-drive-btn sim-stop-btn"
                onClick={handleStopAll}
              >
                STOP
              </button>
              <button
                type="button"
                className={`sim-drive-btn ${driveControls.right ? "active" : ""}`}
                onPointerDown={() => setDirectionalControl("right", true)}
                onPointerUp={() => setDirectionalControl("right", false)}
                onPointerLeave={() => setDirectionalControl("right", false)}
                onPointerCancel={() => setDirectionalControl("right", false)}
              >
                D ▶
              </button>
              <div />
              <button
                type="button"
                className={`sim-drive-btn ${driveControls.reverse ? "active" : ""}`}
                onPointerDown={() => setDirectionalControl("reverse", true)}
                onPointerUp={() => setDirectionalControl("reverse", false)}
                onPointerLeave={() => setDirectionalControl("reverse", false)}
                onPointerCancel={() => setDirectionalControl("reverse", false)}
              >
                ▼ S
              </button>
              <div />
            </div>
            <p className="sim-key-hint">
              Drive with <strong>W A S D</strong> or <strong>Arrow Keys</strong>.
              Press <strong>Space</strong> to stop.
            </p>

                <div className="section-label">COMPILED ROBOT</div>
                <div className="motor-spec-card">
                  <div className="property-row">
                    <span>Drivetrain</span>
                    <span>{robotConfig.drivetrain.type}</span>
                  </div>
                  <div className="property-row">
                    <span>Mass</span>
                    <span>{robotConfig.totalMassKg.toFixed(2)} kg</span>
                  </div>
                  <div className="property-row">
                    <span>Yaw Inertia (Iyy)</span>
                    <span>{robotConfig.yawInertiaKgM2.toFixed(3)} kg·m²</span>
                  </div>
                  <div className="property-row">
                    <span>OBB Footprint</span>
                    <span>
                      {footprint.lengthM.toFixed(2)} × {footprint.widthM.toFixed(2)} m
                    </span>
                  </div>
                </div>
              </>
            ) : leftPanelTab === "program" ? (
              controlState ? (
                <SimulationControlPanel
                  world={world}
                  controlState={controlState}
                  sensorsSnapshot={sensorsSnapshot}
                  onOpenVisualBuilder={() => setSimViewMode("programming")}
                  runtimeState={runtimeState}
                  runtimeError={runtimeError}
                  onRunRoutine={(routine) =>
                    void runProgramThroughRuntime(() => routine)
                  }
                  onStopProgram={() => void handleStopProgram()}
                  onManualControl={() => void handleManualControl()}
                />
              ) : null
            ) : leftPanelTab === "missions" ? (
              <MissionPanel
                selectedMissionId={selectedMissionId}
                missionState={missionState}
                evaluation={missionEvaluation}
                runtimeState={runtimeState}
                runtimeError={runtimeError}
                onSelectMission={handleSelectMission}
                onStartMission={handleStartMission}
                onCancelMission={() => void handleStopProgram()}
              />
            ) : leftPanelTab === "inspector" ? (
              inspectionSummary && (
                <div className="sim-inspector-section">
                  <div className="section-label">ASSEMBLY SUMMARY</div>
                  <div className="motor-spec-card">
                    <div className="property-row">
                      <span>Foundation</span>
                      <span>{inspectionSummary.foundationLabel}</span>
                    </div>
                    <div className="property-row">
                      <span>Drivetrain</span>
                      <span>{inspectionSummary.drivetrainType}</span>
                    </div>
                    <div className="property-row">
                      <span>Motors / Wheels</span>
                      <span>
                        {inspectionSummary.motorCount} / {inspectionSummary.wheelCount}
                      </span>
                    </div>
                    <div className="property-row">
                      <span>Battery</span>
                      <span>{inspectionSummary.batteryName ?? "None"}</span>
                    </div>
                    <div className="property-row">
                      <span>Controller</span>
                      <span>{inspectionSummary.controllerName ?? "None"}</span>
                    </div>
                    <div className="property-row">
                      <span>Visual Bounds</span>
                      <span>
                        {inspectionSummary.footprint.lengthM.toFixed(2)} ×{" "}
                        {inspectionSummary.footprint.widthM.toFixed(2)} m
                      </span>
                    </div>
                  </div>

                  <div className="sim-inspector-header-row">
                    <div className="section-label">
                      INSTALLED COMPONENTS ({inspectionSummary.componentCount})
                    </div>
                    {activeSelectedPartId && (
                      <button
                        type="button"
                        className="sim-clear-selection-btn"
                        onClick={() => setSelectedPartId(null)}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="sim-component-list">
                    {inspectionSummary.items.map((item) => {
                      const isSelected = activeSelectedPartId === item.partId;
                      return (
                        <button
                          key={item.partId}
                          type="button"
                          className={`sim-component-item ${isSelected ? "selected" : ""}`}
                          aria-pressed={isSelected}
                          onClick={() =>
                            setSelectedPartId((prev) =>
                              prev === item.partId ? null : item.partId
                            )
                          }
                        >
                          <div className="sim-component-top">
                            <span className="sim-component-name">{item.name}</span>
                            <span className="sim-component-badge">{item.categoryLabel}</span>
                          </div>
                          <div className="sim-component-meta">
                            <span>{item.dimensionsLabel}</span>
                            {item.detailTag && <span>{item.detailTag}</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )
            ) : (
              <EngineeringGuidePanel
                report={guideReport}
                isAnalyzing={isGuideAnalyzing}
                error={guideError}
                onRefresh={refreshGuide}
                onInspectTarget={handleInspectGuideTarget}
                activeSolution={simActiveSolution}
                activeConversation={simActiveConversation}
                onRequestSolution={requestSimSolution}
                onDismissSolution={dismissSimSolution}
                onOpenConversation={openSimConversation}
                onCloseConversation={closeSimConversation}
                onSendConversationMessage={sendSimConversationMessage}
                onRefreshConversationContext={refreshSimConversationContext}
              />
            )}
            </div>
          </div>

          <div className="panel-footer">
            <div className="footer-label">PHYSICS LOOP</div>
            <div className="build-status">
              <span className="status-dot" />
              Fixed 120 Hz Runner
            </div>
          </div>
        </aside>

        {/* SIMULATION 3D VIEWPORT */}
        <main className="viewport">
          <Canvas
            shadows
            camera={{ position: [...initialCameraPose.position], fov: 45 }}
            gl={{ antialias: true }}
          >
            <color attach="background" args={["#0d121a"]} />
            <SimulationScene
              world={world}
              arena={arena}
              collidedBarrierIds={telemetry.collision.collidedBarrierIds}
              cameraMode={cameraMode}
              cameraPreset={cameraPreset}
              cameraResetKey={cameraResetKey}
              onTelemetryTick={handleTelemetryTick}
              assemblyParts={parts}
              connections={connections}
              drivetrain={drivetrain}
              selectedPartId={activeSelectedPartId}
            />
          </Canvas>

          <div className="viewport-overlay viewport-top-left">
            <div className="overlay-title">SIMULATION VIEWPORT</div>
            <div className="overlay-subtitle">
              Status: {status.toUpperCase()} · t = {telemetry.timeSeconds.toFixed(2)} s
            </div>
          </div>

          <div className="sim-viewport-top-right">
            <div
              className={`sim-collision-badge ${
                telemetry.collision.hasCollision ? "colliding" : "clear"
              }`}
              role="status"
            >
              {telemetry.collision.hasCollision
                ? `COLLISION (${telemetry.collision.contactCount})`
                : "NO CONTACT"}
            </div>
            <div className="sim-camera-toolbar" role="group" aria-label="Inspection camera views">
              <div className="sim-camera-presets">
                {CAMERA_PRESET_OPTIONS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={cameraPreset === preset.id ? "active" : ""}
                    aria-pressed={cameraPreset === preset.id}
                    onClick={() => handleSelectCameraPreset(preset.id)}
                    title={`Switch to ${preset.label} inspection view without resetting simulation`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="sim-camera-actions">
                <button
                  type="button"
                  className={cameraMode === "follow" ? "active" : ""}
                  aria-pressed={cameraMode === "follow"}
                  onClick={() => {
                    if (cameraMode !== "follow") {
                      setCameraPreset("overview");
                    }
                    setCameraMode((prev) =>
                      prev === "follow" ? "orbit" : "follow"
                    );
                  }}
                  title="Toggle follow camera tracking the robot"
                >
                  {cameraMode === "follow" ? "Following Robot" : "Follow Robot"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCameraPreset("overview");
                    setCameraResetKey((prev) => prev + 1);
                  }}
                  title="Reset camera view without resetting simulation physics"
                >
                  Reset View
                </button>
              </div>
            </div>
          </div>

          <div className="viewport-overlay viewport-bottom">
            <span>Orbit: Left Mouse</span>
            <span>Zoom: Scroll</span>
            <span>Pan: Right Mouse</span>
            <span>Drive: WASD / Arrows</span>
          </div>
        </main>
        </>
        )}

        {/* RIGHT TELEMETRY PANEL */}
        <aside className="right-panel">
          <div className="panel-heading">LIVE TELEMETRY</div>
          <div className="panel-content sim-telemetry-panel">
            <div className="section-label">SESSION</div>
            <div className="motor-spec-card">
              <div className="property-row">
                <span>State</span>
                <span className="sim-mono-val">{status.toUpperCase()}</span>
              </div>
              <div className="property-row">
                <span>Sim Time</span>
                <span className="sim-mono-val">{telemetry.timeSeconds.toFixed(2)} s</span>
              </div>
              <div className="property-row">
                <span>Step Count</span>
                <span className="sim-mono-val">#{telemetry.stepCount}</span>
              </div>
            </div>

            <div className="section-label">POSE (ARENA X-Z)</div>
            <div className="motor-spec-card">
              <div className="property-row">
                <span>Position X</span>
                <span className="sim-mono-val">{telemetry.xMeters.toFixed(3)} m</span>
              </div>
              <div className="property-row">
                <span>Position Z</span>
                <span className="sim-mono-val">{telemetry.zMeters.toFixed(3)} m</span>
              </div>
              <div className="property-row">
                <span>Heading θ</span>
                <span className="sim-mono-val">
                  {telemetry.headingDegrees.toFixed(1)}° ({telemetry.headingRadians.toFixed(2)} rad)
                </span>
              </div>
            </div>

            <div className="section-label">VELOCITIES &amp; ACCELERATION</div>
            <div className="motor-spec-card">
              <div className="property-row">
                <span>Longitudinal Vel</span>
                <span className="sim-mono-val">{telemetry.longitudinalVelocityMps.toFixed(3)} m/s</span>
              </div>
              <div className="property-row">
                <span>Lateral Vel</span>
                <span className="sim-mono-val">{telemetry.lateralVelocityMps.toFixed(3)} m/s</span>
              </div>
              <div className="property-row">
                <span>Angular Vel (ω)</span>
                <span className="sim-mono-val">{telemetry.yawRateRadPerSec.toFixed(3)} rad/s</span>
              </div>
              <div className="property-row">
                <span>Linear Accel</span>
                <span className="sim-mono-val">{telemetry.longitudinalAccelerationMps2.toFixed(3)} m/s²</span>
              </div>
              <div className="property-row">
                <span>Angular Accel</span>
                <span className="sim-mono-val">{telemetry.angularAccelerationRadPerSec2.toFixed(3)} rad/s²</span>
              </div>
            </div>

            <RoboticsTelemetrySection
              odometry={world.getOdometryState()}
              localization={world.getLocalizationState()}
              controlState={controlState}
            />

            <div className="section-label">POWER &amp; BATTERY</div>
            <div
              className={`motor-spec-card ${
                telemetry.isBatteryCutoff ||
                (telemetry.electricalState?.trippedFuseIds.length ?? 0) > 0
                  ? "sim-card-alert"
                  : ""
              }`}
            >
              <div className="property-row">
                <span>Terminal Voltage</span>
                <span className="sim-mono-val">{telemetry.batteryTerminalVoltageV.toFixed(2)} V</span>
              </div>
              <div className="property-row">
                <span>Current Draw</span>
                <span className="sim-mono-val">{telemetry.totalCurrentDrawA.toFixed(2)} A</span>
              </div>
              {telemetry.electricalState && (
                <div className="property-row">
                  <span>Motor / Aux Load</span>
                  <span className="sim-mono-val">
                    {telemetry.electricalState.totalMotorCurrentA.toFixed(2)} A /{" "}
                    {telemetry.electricalState.totalAuxiliaryCurrentA.toFixed(2)} A
                  </span>
                </div>
              )}
              <div className="property-row">
                <span>Cutoff Status</span>
                <span
                  className={
                    telemetry.isBatteryCutoff ? "sim-badge-warn" : "sim-badge-ok"
                  }
                >
                  {telemetry.isBatteryCutoff ? "CUTOFF ACTIVE" : "NORMAL"}
                </span>
              </div>
              {telemetry.electricalState?.isBatteryDischargeLimited && (
                <div className="property-row">
                  <span>Discharge Limit</span>
                  <span className="sim-badge-warn">CLAMPED</span>
                </div>
              )}
              {(world.getRobotConfig().electrical?.switches.length ?? 0) > 0 && (
                <div style={{ marginTop: 6 }}>
                  {world.getRobotConfig().electrical!.switches.map((sw) => {
                    const isClosed =
                      telemetry.electricalState?.switchStates[sw.partId] ??
                      sw.defaultClosed;
                    return (
                      <div className="property-row" key={sw.partId}>
                        <span>{sw.name}</span>
                        <button
                          type="button"
                          className="sim-clear-selection-btn"
                          onClick={() => world.setSwitchState(sw.partId, !isClosed)}
                        >
                          {isClosed ? "CLOSED" : "OPEN"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              {(telemetry.electricalState?.trippedFuseIds.length ?? 0) > 0 && (
                <div className="property-row" style={{ marginTop: 6 }}>
                  <span className="sim-badge-warn">
                    FUSE TRIPPED ({telemetry.electricalState!.trippedFuseIds.length})
                  </span>
                  <button
                    type="button"
                    className="sim-clear-selection-btn"
                    onClick={() => world.resetFuses()}
                  >
                    Reset Fuse
                  </button>
                </div>
              )}
              {(telemetry.electricalState?.activeFaults.length ?? 0) > 0 && (
                <small className="builder-intro" style={{ display: "block", marginTop: 6, color: "#fbbf24" }}>
                  {telemetry.electricalState!.activeFaults[0]}
                </small>
              )}
            </div>

            <div className="section-label">COLLISION DIAGNOSTICS</div>
            <div
              className={`motor-spec-card ${
                telemetry.collision.hasCollision ? "sim-card-alert" : ""
              }`}
            >
              <div className="property-row">
                <span>Contact State</span>
                <span
                  className={
                    telemetry.collision.hasCollision
                      ? "sim-badge-warn"
                      : "sim-badge-ok"
                  }
                >
                  {telemetry.collision.hasCollision ? "CONTACT" : "CLEAR"}
                </span>
              </div>
              <div className="property-row">
                <span>Contact Count</span>
                <span className="sim-mono-val">{telemetry.collision.contactCount}</span>
              </div>
              <div className="property-row">
                <span>Normal Impulse</span>
                <span className="sim-mono-val">{telemetry.collision.totalNormalImpulseNs.toFixed(2)} N·s</span>
              </div>
              <div className="property-row">
                <span>Max Penetration</span>
                <span className="sim-mono-val">{(telemetry.collision.maxPenetrationDepthM * 1000).toFixed(2)} mm</span>
              </div>
              {telemetry.collision.collidedBarrierIds.length > 0 && (
                <div className="sim-barrier-list">
                  {telemetry.collision.collidedBarrierIds.map((id) => (
                    <small key={id}>{id}</small>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="panel-footer">
            <div className="footer-label">SIMULATION STEP</div>
            <div className="build-status">
              <span className="status-dot" />
              Step #{telemetry.stepCount}
            </div>
          </div>
        </aside>
      </div>

      {/* FOOTER */}
      <footer className="statusbar">
        <span>ROBOT WARS / SIMULATION</span>
        <span>ARENA: {arena.dimensions.lengthM}m × {arena.dimensions.widthM}m</span>
        <span>ENGINE: DETERMINISTIC 120 Hz + THREE.JS</span>
      </footer>
    </div>
  );
}
