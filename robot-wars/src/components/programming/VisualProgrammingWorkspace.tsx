import { useEffect, useMemo, useRef, useState } from "react";
import {
  createDefaultInstruction,
  doesRoutineMatchVisualProgram,
  duplicateInstruction,
  EMPTY_VISUAL_TRACE,
  insertInstruction,
  isCompiledVisualProgramRoutine,
  moveInstruction,
  removeInstruction,
  resetVisualProgramSession,
  stepOrResumeVisualProgram,
  createEmptyVisualProgram,
  createStarterPresets,
  deleteSavedVisualProgram,
  loadSavedVisualPrograms,
  saveVisualProgram,
  updateInstruction,
  validateVisualProgram,
} from "../../features/programming/programmingApi";
import type {
  InstructionCategory,
  ProgramInstruction,
  ProgramInstructionKind,
  RobotProgramControllerState,
  RobotSensorsSnapshot,
  VisualProgramExecutionTrace,
  VisualRobotProgram,
} from "../../features/programming/programmingApi";
import type { SimulationWorld } from "../../features/simulation/simulationApi";
import type { RobotRuntimeState } from "../../integration/robotRuntimeContracts";
import InstructionBlockCard from "./InstructionBlockCard";

interface VisualProgrammingWorkspaceProps {
  readonly world: SimulationWorld;
  readonly program: VisualRobotProgram;
  readonly onProgramChange: (program: VisualRobotProgram) => void;
  readonly controlState: RobotProgramControllerState;
  readonly sensorsSnapshot: RobotSensorsSnapshot | null;
  readonly trace: VisualProgramExecutionTrace;
  readonly onTraceChange: (trace: VisualProgramExecutionTrace) => void;
  readonly onSwitchTo3DArena: () => void;
  readonly runtimeState: RobotRuntimeState | null;
  readonly runtimeError: string | null;
  readonly focusedInstructionId?: string | null;
  readonly onRunProgram: () => void;
  readonly onPauseProgram: () => void;
  readonly onResumeProgram: () => void;
  readonly onStopProgram: () => void | Promise<void>;
}

const MAX_RENDERED_TRACE_ROWS = 100;

const TOOLBOX_ITEMS: ReadonlyArray<{
  readonly kind: ProgramInstructionKind;
  readonly label: string;
  readonly category: InstructionCategory;
  readonly hint: string;
}> = [
  {
    kind: "drive",
    label: "Drive Forward / Back",
    category: "movement",
    hint: "Power & duration",
  },
  {
    kind: "turn",
    label: "Pivot Turn",
    category: "movement",
    hint: "Left / right turn",
  },
  {
    kind: "set-motors",
    label: "Set Motor Power",
    category: "movement",
    hint: "Left & right throttle",
  },
  {
    kind: "stop",
    label: "Stop Motors / Robot",
    category: "movement",
    hint: "Safe zero throttle",
  },
  {
    kind: "set-twist-velocity",
    label: "Set Twist Velocity",
    category: "movement",
    hint: "Linear & angular m/s",
  },
  {
    kind: "track-velocity",
    label: "Track Velocity (PID)",
    category: "movement",
    hint: "Closed-loop hold",
  },
  {
    kind: "drive-distance",
    label: "Drive Distance",
    category: "movement",
    hint: "Odometry PID meters",
  },
  {
    kind: "turn-to-heading",
    label: "Turn To Heading",
    category: "movement",
    hint: "Target angle (deg)",
  },
  {
    kind: "turn-by-angle",
    label: "Turn By Angle",
    category: "movement",
    hint: "Relative delta (deg)",
  },
  {
    kind: "navigate-waypoint",
    label: "Navigate Waypoint",
    category: "movement",
    hint: "Go to X / Z point",
  },
  {
    kind: "navigate-waypoints",
    label: "Navigate Route",
    category: "movement",
    hint: "Ordered X / Z sequence",
  },
  {
    kind: "cancel-motion",
    label: "Cancel Motion / Nav",
    category: "movement",
    hint: "Abort active goal",
  },
  {
    kind: "read-ultrasonic",
    label: "Read Ultrasonic",
    category: "sensor",
    hint: "Sample obstacle cm",
  },
  {
    kind: "configure-obstacle-avoidance",
    label: "Obstacle Avoidance",
    category: "sensor",
    hint: "Enable & tune thresholds",
  },
  {
    kind: "wait",
    label: "Wait",
    category: "logic",
    hint: "Hold for seconds",
  },
  {
    kind: "if-ultrasonic",
    label: "If Ultrasonic Distance",
    category: "logic",
    hint: "Conditional Then / Else",
  },
  {
    kind: "if-robotics-condition",
    label: "If Robotics State",
    category: "logic",
    hint: "Motion / Nav / Obstacle",
  },
  {
    kind: "repeat",
    label: "Repeat Sequence",
    category: "logic",
    hint: "Loop N times",
  },
];

function findInstructionLabel(
  instructions: readonly ProgramInstruction[],
  targetId: string,
  prefix = ""
): string | null {
  for (let i = 0; i < instructions.length; i++) {
    const instr = instructions[i];
    const stepLabel = prefix ? `${prefix}.${i + 1}` : `#${i + 1}`;
    if (instr.id === targetId) {
      return `${stepLabel} ${instr.kind}`;
    }
    if (
      instr.kind === "if-ultrasonic" ||
      instr.kind === "if-robotics-condition"
    ) {
      const inThen = findInstructionLabel(
        instr.thenInstructions,
        targetId,
        `${stepLabel}T`
      );
      if (inThen) return inThen;
      const inElse = findInstructionLabel(
        instr.elseInstructions,
        targetId,
        `${stepLabel}E`
      );
      if (inElse) return inElse;
    } else if (instr.kind === "repeat") {
      const inBody = findInstructionLabel(
        instr.bodyInstructions,
        targetId,
        stepLabel
      );
      if (inBody) return inBody;
    }
  }
  return null;
}

export default function VisualProgrammingWorkspace({
  world,
  program,
  onProgramChange,
  controlState,
  sensorsSnapshot,
  trace,
  onTraceChange,
  onSwitchTo3DArena,
  runtimeState,
  runtimeError,
  focusedInstructionId = null,
  onRunProgram,
  onPauseProgram,
  onResumeProgram,
  onStopProgram,
}: VisualProgrammingWorkspaceProps) {
  const [savedPrograms, setSavedPrograms] = useState<VisualRobotProgram[]>(() =>
    loadSavedVisualPrograms()
  );
  const [justSaved, setJustSaved] = useState(false);
  const saveFeedbackTimerRef = useRef<number | null>(null);
  const presets = useMemo(() => createStarterPresets(), []);

  useEffect(() => {
    return () => {
      if (saveFeedbackTimerRef.current !== null) {
        window.clearTimeout(saveFeedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!focusedInstructionId) return;
    const el = document.getElementById(`prog-block-${focusedInstructionId}`);
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [focusedInstructionId]);

  const issues = useMemo(
    () =>
      validateVisualProgram(program, sensorsSnapshot?.installedSensors),
    [program, sensorsSnapshot]
  );

  const { errorCount, globalIssues } = useMemo(() => {
    let errors = 0;
    const unscoped = [];
    for (const issue of issues) {
      if (issue.severity === "error") errors += 1;
      if (!issue.instructionId) unscoped.push(issue);
    }
    return { errorCount: errors, globalIssues: unscoped };
  }, [issues]);

  const activeBlockSummary = useMemo(() => {
    if (!trace.activeInstructionId) return "None";
    return (
      findInstructionLabel(program.instructions, trace.activeInstructionId) ??
      trace.activeInstructionId
    );
  }, [program.instructions, trace.activeInstructionId]);

  const visibleTraceHistory = useMemo(() => {
    if (trace.history.length <= MAX_RENDERED_TRACE_ROWS) {
      return { rows: trace.history, offset: 0 };
    }
    const offset = trace.history.length - MAX_RENDERED_TRACE_ROWS;
    return { rows: trace.history.slice(offset), offset };
  }, [trace.history]);

  const isRunning = controlState.programStatus === "running";
  const isPaused = controlState.programStatus === "paused";
  const isFault = controlState.programStatus === "fault";
  const canExecute =
    program.instructions.length > 0 &&
    errorCount === 0 &&
    controlState.binding.canDrive;

  const applyProgramEdit = (nextProgram: VisualRobotProgram) => {
    const activeRoutine = world.getActiveRoutine();
    const didStructureOrIdChange =
      nextProgram.id !== program.id ||
      nextProgram.instructions !== program.instructions;
    onProgramChange(nextProgram);
    if (
      didStructureOrIdChange &&
      isCompiledVisualProgramRoutine(activeRoutine) &&
      !doesRoutineMatchVisualProgram(activeRoutine, nextProgram)
    ) {
      if (isRunning || isPaused) {
        void Promise.resolve(onStopProgram()).then(() => {
          world.setProgramRoutine(null);
          onTraceChange(EMPTY_VISUAL_TRACE);
        });
      } else {
        world.setProgramRoutine(null);
        onTraceChange(EMPTY_VISUAL_TRACE);
      }
    }
  };

  const handleStepRoutine = () => {
    stepOrResumeVisualProgram(world, program, onTraceChange);
  };

  const handleResetSimulation = async () => {
    if (isRunning || isPaused) {
      await Promise.resolve(onStopProgram());
    }
    resetVisualProgramSession(world, onTraceChange);
  };

  const handleSave = () => {
    const updated = saveVisualProgram(program);
    setSavedPrograms(updated);
    setJustSaved(true);
    if (saveFeedbackTimerRef.current !== null) {
      window.clearTimeout(saveFeedbackTimerRef.current);
    }
    saveFeedbackTimerRef.current = window.setTimeout(() => {
      setJustSaved(false);
      saveFeedbackTimerRef.current = null;
    }, 1500);
  };

  const categories: readonly InstructionCategory[] = [
    "movement",
    "sensor",
    "logic",
  ];

  return (
    <>
      {/* LEFT TOOLBOX & SAVED PROGRAMS */}
      <aside className="left-panel">
        <div className="panel-heading">INSTRUCTION TOOLBOX</div>
        <div className="panel-content">
          {categories.map((cat) => (
            <div key={cat} style={{ marginBottom: 10 }}>
              <div className="section-label">
                {cat === "movement"
                  ? "MOVEMENT"
                  : cat === "sensor"
                    ? "SENSORS"
                    : "LOGIC & FLOW"}
              </div>
              <div className="prog-toolbox-grid">
                {TOOLBOX_ITEMS.filter((t) => t.category === cat).map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    className={`prog-toolbox-btn cat-${item.category}`}
                    onClick={() =>
                      applyProgramEdit({
                        ...program,
                        instructions: insertInstruction(
                          program.instructions,
                          createDefaultInstruction(item.kind)
                        ),
                      })
                    }
                  >
                    <strong>+ {item.label}</strong>
                    <small>{item.hint}</small>
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div className="section-label" style={{ marginTop: 10 }}>
            STARTER TEMPLATES
          </div>
          <div className="workshop-compat-checks">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="top-button"
                style={{ textAlign: "left" }}
                onClick={() => {
                  onTraceChange(EMPTY_VISUAL_TRACE);
                  applyProgramEdit({
                    ...preset,
                    id: createEmptyVisualProgram().id,
                  });
                }}
              >
                Load: {preset.name}
              </button>
            ))}
          </div>

          <div className="section-label" style={{ marginTop: 12 }}>
            SAVED ROUTINES ({savedPrograms.length})
          </div>
          {savedPrograms.length === 0 ? (
            <small className="builder-intro">
              Click Save Routine to store routines locally in this browser.
            </small>
          ) : (
            <div className="workshop-compat-checks">
              {savedPrograms.map((saved) => (
                <div className="electrical-installed-item" key={saved.id}>
                  <button
                    type="button"
                    className="electrical-installed-select"
                    onClick={() => {
                      onTraceChange(EMPTY_VISUAL_TRACE);
                      applyProgramEdit(saved);
                    }}
                  >
                    <strong style={{ fontSize: 11 }}>{saved.name}</strong>
                    <small className="workshop-compat-hint">
                      {saved.instructions.length} step
                      {saved.instructions.length === 1 ? "" : "s"}
                    </small>
                  </button>
                  <button
                    type="button"
                    className="sim-clear-selection-btn"
                    onClick={() =>
                      setSavedPrograms(deleteSavedVisualProgram(saved.id))
                    }
                    title={`Delete saved routine "${saved.name}"`}
                    aria-label={`Delete saved routine ${saved.name}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* CENTER ROUTINE WORKSPACE */}
      <main className="viewport prog-workspace-main">
        <div className="prog-toolbar">
          <input
            aria-label="Routine name"
            type="text"
            className="electrical-search-input prog-name-input"
            value={program.name}
            onChange={(e) =>
              onProgramChange({ ...program, name: e.target.value })
            }
          />
          <button
            type="button"
            className="primary-button"
            disabled={!canExecute}
            onClick={onRunProgram}
          >
            ▶ Run Routine
          </button>
          {isPaused ? (
            <button
              type="button"
              className="primary-button"
              disabled={!canExecute}
              onClick={onResumeProgram}
            >
              ▶ Resume
            </button>
          ) : (
            <button
              type="button"
              className="top-button"
              disabled={!isRunning}
              onClick={onPauseProgram}
            >
              ⏸ Pause
            </button>
          )}
          <button
            type="button"
            className="top-button"
            disabled={
              !canExecute ||
              isRunning ||
              controlState.programStatus === "completed" ||
              controlState.programStatus === "stopped" ||
              isFault
            }
            onClick={handleStepRoutine}
          >
            ⏭ Step
          </button>
          <button
            type="button"
            className="top-button"
            onClick={onStopProgram}
          >
            ■ Stop
          </button>
          <button
            type="button"
            className="top-button"
            onClick={handleResetSimulation}
          >
            ↺ Reset
          </button>
          <button type="button" className="top-button" onClick={handleSave}>
            {justSaved ? "Saved ✓" : "Save Routine"}
          </button>
          <button
            type="button"
            className="top-button"
            onClick={() => {
              onTraceChange(EMPTY_VISUAL_TRACE);
              applyProgramEdit(createEmptyVisualProgram());
            }}
          >
            New Blank
          </button>
          <button
            type="button"
            className="top-button"
            onClick={onSwitchTo3DArena}
          >
            View 3D Arena
          </button>
        </div>

        {/* Live Execution Status & Sensor Banner */}
        <div className="prog-status-bar">
          {runtimeState && (
            <span>
              Runtime: <strong>{runtimeState.toUpperCase()}</strong>
            </span>
          )}
          <span>
            State:{" "}
            <strong
              style={{
                color: isFault
                  ? "#fca5a5"
                  : isPaused
                    ? "#fde68a"
                    : isRunning
                      ? "#86efac"
                      : undefined,
              }}
            >
              {controlState.programStatus.toUpperCase()}
            </strong>
          </span>
          {runtimeError && (
            <span className="sim-runtime-error" role="alert">
              Runtime: {runtimeError}
            </span>
          )}
          <span>
            Motors:{" "}
            <strong>
              L {controlState.leftPower.toFixed(2)} · R{" "}
              {controlState.rightPower.toFixed(2)}
            </strong>
          </span>
          {trace.statusMessage && <span>Trace: {trace.statusMessage}</span>}
          {trace.lastSensorSummary && (
            <span
              style={{
                color:
                  trace.lastSensorStatus === "error"
                    ? "#fca5a5"
                    : trace.lastSensorStatus === "unavailable"
                      ? "#fde68a"
                      : "#38bdf8",
              }}
            >
              {trace.lastSensorSummary}
            </span>
          )}
          {trace.lastBranchOutcome && (
            <span style={{ color: "#d8b4fe" }}>
              Branch: {trace.lastBranchOutcome}
            </span>
          )}
          {controlState.motion?.kind && (
            <span>
              Motion: <strong>{controlState.motion.kind}</strong> ({controlState.motion.status})
            </span>
          )}
          {controlState.navigation && controlState.navigation.status !== "idle" && (
            <span>
              Nav: <strong>{controlState.navigation.status}</strong> ({controlState.navigation.completedWaypoints}/{controlState.navigation.totalWaypoints})
            </span>
          )}
          {controlState.avoidance?.enabled && (
            <span>
              Avoid: <strong>{controlState.avoidance.status}</strong>
            </span>
          )}
        </div>

        {(isFault || trace.errorMessage || controlState.lastError) && (
          <div className="prog-fault-banner" role="alert">
            <div>
              <strong>Runtime Fault Halted Robot Safely</strong>
              <div>
                {trace.errorMessage ??
                  controlState.lastError ??
                  "Program execution faulted."}
                {trace.failedInstructionId
                  ? ` (Instruction ID: ${trace.failedInstructionId})`
                  : ""}
              </div>
            </div>
            <button
              type="button"
              className="top-button"
              onClick={handleResetSimulation}
            >
              Reset &amp; Clear Fault
            </button>
          </div>
        )}

        {globalIssues.length > 0 && (
          <div className="prog-validation-strip">
            {globalIssues.map((iss, idx) => (
              <small
                key={`global-iss-${idx}`}
                style={{
                  color: iss.severity === "error" ? "#fca5a5" : "#fde68a",
                }}
              >
                {iss.severity === "error" ? "✕" : "⚠"} {iss.message}
              </small>
            ))}
          </div>
        )}

        <div className="prog-sequence-scroll">
          {program.instructions.length === 0 ? (
            <div className="prog-empty-state">
              <div className="foundation-start-icon">◫</div>
              <h3>Empty Robot Routine</h3>
              <p>
                Add Movement, Sensor, or Logic instructions from the toolbox on
                the left, or load a starter template to drive your assembled
                robot cleanly through physics.
              </p>
              <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() =>
                    applyProgramEdit({
                      ...program,
                      instructions: [createDefaultInstruction("drive")],
                    })
                  }
                >
                  + Add First Drive Step
                </button>
                {presets[0] && (
                  <button
                    type="button"
                    className="top-button"
                    onClick={() => {
                      onTraceChange(EMPTY_VISUAL_TRACE);
                      applyProgramEdit({
                        ...presets[0],
                        id: createEmptyVisualProgram().id,
                      });
                    }}
                  >
                    Load Repeat Demo
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="prog-sequence-list">
              {program.instructions.map((instr, idx) => (
                <InstructionBlockCard
                  key={instr.id}
                  instruction={instr}
                  index={idx}
                  totalCount={program.instructions.length}
                  trace={trace}
                  issues={issues}
                  focusedInstructionId={focusedInstructionId}
                  onUpdate={(id, updater) =>
                    applyProgramEdit({
                      ...program,
                      instructions: updateInstruction(
                        program.instructions,
                        id,
                        updater
                      ),
                    })
                  }
                  onMove={(id, dir) =>
                    applyProgramEdit({
                      ...program,
                      instructions: moveInstruction(
                        program.instructions,
                        id,
                        dir
                      ),
                    })
                  }
                  onDuplicate={(id) =>
                    applyProgramEdit({
                      ...program,
                      instructions: duplicateInstruction(
                        program.instructions,
                        id
                      ),
                    })
                  }
                  onRemove={(id) =>
                    applyProgramEdit({
                      ...program,
                      instructions: removeInstruction(program.instructions, id),
                    })
                  }
                />
              ))}
            </div>
          )}

          {/* Execution Trace & Runtime History Panel */}
          <section className="prog-trace-panel" aria-label="Execution Trace">
            <div className="prog-trace-header">
              <strong>Execution Trace &amp; Sensor Inspector</strong>
              <span>
                {visibleTraceHistory.offset > 0
                  ? `Showing last ${visibleTraceHistory.rows.length} of ${trace.history.length} events`
                  : `${trace.history.length} event${trace.history.length === 1 ? "" : "s"}`}
              </span>
            </div>
            <div className="prog-trace-summary-grid">
              <div>
                <small>Active Block</small>
                <div>{activeBlockSummary}</div>
              </div>
              <div>
                <small>Sensor Status</small>
                <div>
                  {trace.lastSensorStatus
                    ? trace.lastSensorStatus.toUpperCase()
                    : "IDLE"}
                </div>
              </div>
              <div>
                <small>Last Sensor Reading</small>
                <div>{trace.lastSensorSummary ?? "No sensor sample yet"}</div>
              </div>
              <div>
                <small>Last Branch</small>
                <div>{trace.lastBranchOutcome ?? "—"}</div>
              </div>
            </div>
            {trace.history.length === 0 ? (
              <small className="workshop-compat-hint">
                Run or Step through a routine to inspect per-instruction timing,
                motor outputs, skipped branches, and sensor values.
              </small>
            ) : (
              <div className="prog-trace-history">
                {visibleTraceHistory.rows.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className={`prog-trace-row outcome-${entry.outcome}`}
                  >
                    <span className="prog-trace-time">
                      t={entry.timestampSeconds.toFixed(2)}s
                    </span>
                    <span className="prog-trace-title">
                      #{visibleTraceHistory.offset + idx + 1} {entry.title}
                    </span>
                    <span className={`prog-exec-pill ${entry.outcome}`}>
                      {entry.outcome.toUpperCase()}
                    </span>
                    <span className="prog-trace-details">
                      {entry.details} · L={entry.motorPower.left.toFixed(2)} R=
                      {entry.motorPower.right.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}