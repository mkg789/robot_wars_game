import { useEffect, useMemo, useState } from "react";
import {
  getInstructionCategory,
  type ProgramInstruction,
  type ProgramInstructionKind,
  type ProgramValidationIssue,
  type RoboticsBranchCondition,
  type VisualProgramExecutionTrace,
} from "../../features/programming/types/programWorkspace.types";
import { createDefaultInstruction } from "../../features/programming/logic/programWorkspaceCompiler";

interface InstructionBlockCardProps {
  readonly instruction: ProgramInstruction;
  readonly index: number;
  readonly totalCount: number;
  readonly trace: VisualProgramExecutionTrace;
  readonly issues: readonly ProgramValidationIssue[];
  readonly focusedInstructionId?: string | null;
  readonly onUpdate: (
    id: string,
    updater: (cur: ProgramInstruction) => ProgramInstruction
  ) => void;
  readonly onMove: (id: string, direction: "up" | "down") => void;
  readonly onDuplicate: (id: string) => void;
  readonly onRemove: (id: string) => void;
}

const INSTRUCTION_TITLES: Readonly<Record<ProgramInstructionKind, string>> = {
  drive: "Drive Straight",
  turn: "Pivot Turn",
  "set-motors": "Set Left / Right Power",
  stop: "Stop Motors / Robot",
  wait: "Wait (Delay)",
  "read-ultrasonic": "Read Ultrasonic Distance",
  "if-ultrasonic": "If Ultrasonic Distance",
  repeat: "Repeat Loop",
  "set-twist-velocity": "Set Twist Velocity (Open-Loop)",
  "track-velocity": "Track Target Velocity (PID)",
  "drive-distance": "Drive Exact Distance (Closed-Loop)",
  "turn-to-heading": "Turn To Heading (Closed-Loop)",
  "turn-by-angle": "Turn By Angle (Closed-Loop)",
  "navigate-waypoint": "Navigate To Waypoint (X, Z)",
  "navigate-waypoints": "Navigate Waypoint Route",
  "configure-obstacle-avoidance": "Configure Obstacle Avoidance",
  "cancel-motion": "Stop / Cancel Motion & Navigation",
  "if-robotics-condition": "If Robotics State",
};

const QUICK_NESTED_OPTIONS: ReadonlyArray<{
  readonly kind: ProgramInstructionKind;
  readonly label: string;
}> = [
  { kind: "drive", label: "+ Drive" },
  { kind: "turn", label: "+ Turn" },
  { kind: "wait", label: "+ Wait" },
  { kind: "stop", label: "+ Stop" },
];

const MORE_NESTED_OPTIONS: ReadonlyArray<{
  readonly kind: ProgramInstructionKind;
  readonly label: string;
}> = [
  { kind: "drive-distance", label: "Drive Exact Distance" },
  { kind: "turn-by-angle", label: "Turn By Angle" },
  { kind: "turn-to-heading", label: "Turn To Heading" },
  { kind: "navigate-waypoint", label: "Navigate To Waypoint" },
  { kind: "set-motors", label: "Set Left / Right Power" },
  { kind: "read-ultrasonic", label: "Read Ultrasonic Distance" },
  { kind: "cancel-motion", label: "Cancel Motion" },
];

function NumericParamInput({
  value,
  min,
  max,
  step,
  integer = false,
  ariaLabel,
  style,
  onCommit,
}: {
  readonly value: number;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly integer?: boolean;
  readonly ariaLabel?: string;
  readonly style?: React.CSSProperties;
  readonly onCommit: (nextValue: number) => void;
}) {
  const [draft, setDraft] = useState(() => String(value));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(String(value));
    }
  }, [value, isFocused]);

  const clampValue = (rawNum: number): number => {
    let next = integer ? Math.round(rawNum) : rawNum;
    if (min !== undefined && next < min) next = min;
    if (max !== undefined && next > max) next = max;
    return next;
  };

  const commitDraft = () => {
    const trimmed = draft.trim();
    if (trimmed === "") {
      setDraft(String(value));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = clampValue(parsed);
    setDraft(String(clamped));
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  return (
    <input
      aria-label={ariaLabel}
      type="number"
      min={min}
      max={max}
      step={step}
      style={style}
      value={draft}
      onFocus={() => setIsFocused(true)}
      onChange={(e) => {
        const nextDraft = e.target.value;
        setDraft(nextDraft);
        const trimmed = nextDraft.trim();
        if (trimmed === "" || trimmed === "-" || trimmed === ".") return;
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed)) return;
        const normalized = integer ? Math.round(parsed) : parsed;
        const withinMin = min === undefined || normalized >= min;
        const withinMax = max === undefined || normalized <= max;
        if (withinMin && withinMax && normalized !== value) {
          onCommit(normalized);
        }
      }}
      onBlur={() => {
        setIsFocused(false);
        commitDraft();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function BranchAddControls({
  onAddKind,
}: {
  readonly onAddKind: (kind: ProgramInstructionKind) => void;
}) {
  return (
    <div className="prog-branch-add-row">
      {QUICK_NESTED_OPTIONS.map((opt) => (
        <button
          key={opt.kind}
          type="button"
          className="workshop-chip"
          onClick={() => onAddKind(opt.kind)}
        >
          {opt.label}
        </button>
      ))}
      <select
        aria-label="Add nested instruction"
        className="workshop-chip"
        value=""
        onChange={(e) => {
          const kind = e.target.value as ProgramInstructionKind | "";
          if (!kind) return;
          onAddKind(kind);
        }}
      >
        <option value="">+ More…</option>
        {MORE_NESTED_OPTIONS.map((opt) => (
          <option key={opt.kind} value={opt.kind}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function InstructionBlockCard({
  instruction,
  index,
  totalCount,
  trace,
  issues,
  focusedInstructionId = null,
  onUpdate,
  onMove,
  onDuplicate,
  onRemove,
}: InstructionBlockCardProps) {
  const category = getInstructionCategory(instruction.kind);
  const isFocused = focusedInstructionId === instruction.id;
  const isActive = trace.activeInstructionId === instruction.id;
  const isFailed = trace.failedInstructionId === instruction.id;
  const isCompleted = trace.completedInstructionIds.includes(instruction.id);
  const isSkipped =
    !isActive &&
    !isFailed &&
    !isCompleted &&
    trace.skippedInstructionIds.includes(instruction.id);
  const repeatProgress =
    instruction.kind === "repeat"
      ? trace.repeatProgressById[instruction.id]
      : undefined;

  const blockIssues = useMemo(
    () => issues.filter((i) => i.instructionId === instruction.id),
    [issues, instruction.id]
  );

  const title = INSTRUCTION_TITLES[instruction.kind] ?? instruction.kind;

  return (
    <div
      id={`prog-block-${instruction.id}`}
      className={`prog-block cat-${category} ${isActive ? "is-active" : ""} ${
        isFailed ? "is-failed" : ""
      } ${isCompleted && !isActive && !isFailed ? "is-done" : ""} ${
        isSkipped ? "is-skipped" : ""
      } ${isFocused ? "is-focused" : ""}`}
    >
      <div className="prog-block-header">
        <div className="prog-block-title-group">
          <span className={`prog-cat-pill cat-${category}`}>
            {category.toUpperCase()}
          </span>
          <strong>
            {index + 1}. {title}
          </strong>
          {isFocused && (
            <span className="prog-exec-pill active">TARGET</span>
          )}
          {isActive && <span className="prog-exec-pill active">RUNNING</span>}
          {isFailed && <span className="prog-exec-pill fault">✕ FAILED</span>}
          {isCompleted && !isActive && !isFailed && (
            <span className="prog-exec-pill done">✓ DONE</span>
          )}
          {isSkipped && (
            <span className="prog-exec-pill skipped">↷ SKIPPED</span>
          )}
          {repeatProgress && (
            <span className="prog-exec-pill repeat">
              Iter {repeatProgress.currentIteration}/{repeatProgress.totalIterations}
            </span>
          )}
        </div>

        <div className="prog-block-actions">
          <button
            type="button"
            className="sim-clear-selection-btn"
            disabled={index === 0}
            onClick={() => onMove(instruction.id, "up")}
            title="Move instruction up"
            aria-label="Move instruction up"
          >
            ↑
          </button>
          <button
            type="button"
            className="sim-clear-selection-btn"
            disabled={index >= totalCount - 1}
            onClick={() => onMove(instruction.id, "down")}
            title="Move instruction down"
            aria-label="Move instruction down"
          >
            ↓
          </button>
          <button
            type="button"
            className="sim-clear-selection-btn"
            onClick={() => onDuplicate(instruction.id)}
            title="Duplicate instruction"
            aria-label="Duplicate instruction"
          >
            Dup
          </button>
          <button
            type="button"
            className="sim-clear-selection-btn"
            onClick={() => onRemove(instruction.id)}
            title="Delete instruction"
            aria-label="Delete instruction"
          >
            ×
          </button>
        </div>
      </div>

      {/* Inline Human-Readable Parameter Controls */}
      <div className="prog-block-params">
        {instruction.kind === "drive" && (
          <>
            <label className="inspector-inline-field">
              <span>Direction</span>
              <select
                value={instruction.direction}
                onChange={(e) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "drive"
                      ? {
                          ...cur,
                          direction: e.target.value as "forward" | "backward",
                        }
                      : cur
                  )
                }
              >
                <option value="forward">Forward</option>
                <option value="backward">Backward</option>
              </select>
            </label>
            <label className="inspector-inline-field">
              <span>Power (0–1)</span>
              <NumericParamInput
                min={0}
                max={1}
                step={0.05}
                value={instruction.power}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "drive" ? { ...cur, power: val } : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Duration (s)</span>
              <NumericParamInput
                min={0.1}
                max={60}
                step={0.1}
                value={instruction.durationSeconds}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "drive" ? { ...cur, durationSeconds: val } : cur
                  )
                }
              />
            </label>
          </>
        )}

        {instruction.kind === "turn" && (
          <>
            <label className="inspector-inline-field">
              <span>Direction</span>
              <select
                value={instruction.direction}
                onChange={(e) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "turn"
                      ? { ...cur, direction: e.target.value as "left" | "right" }
                      : cur
                  )
                }
              >
                <option value="left">Turn Left</option>
                <option value="right">Turn Right</option>
              </select>
            </label>
            <label className="inspector-inline-field">
              <span>Power (0–1)</span>
              <NumericParamInput
                min={0}
                max={1}
                step={0.05}
                value={instruction.power}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "turn" ? { ...cur, power: val } : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Duration (s)</span>
              <NumericParamInput
                min={0.1}
                max={60}
                step={0.1}
                value={instruction.durationSeconds}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "turn" ? { ...cur, durationSeconds: val } : cur
                  )
                }
              />
            </label>
          </>
        )}

        {instruction.kind === "set-motors" && (
          <>
            <label className="inspector-inline-field">
              <span>Left Power [-1..1]</span>
              <NumericParamInput
                min={-1}
                max={1}
                step={0.05}
                value={instruction.leftPower}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "set-motors" ? { ...cur, leftPower: val } : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Right Power [-1..1]</span>
              <NumericParamInput
                min={-1}
                max={1}
                step={0.05}
                value={instruction.rightPower}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "set-motors" ? { ...cur, rightPower: val } : cur
                  )
                }
              />
            </label>
          </>
        )}

        {instruction.kind === "stop" && (
          <label className="inspector-inline-field">
            <span>Target</span>
            <select
              value={instruction.target}
              onChange={(e) =>
                onUpdate(instruction.id, (cur) =>
                  cur.kind === "stop"
                    ? {
                        ...cur,
                        target: e.target.value as
                          | "robot"
                          | "both"
                          | "left"
                          | "right",
                      }
                    : cur
                )
              }
            >
              <option value="robot">Stop Entire Robot</option>
              <option value="both">Stop Both Drive Channels</option>
              <option value="left">Stop Left Motors</option>
              <option value="right">Stop Right Motors</option>
            </select>
          </label>
        )}

        {instruction.kind === "wait" && (
          <label className="inspector-inline-field">
            <span>Wait Time (seconds)</span>
            <NumericParamInput
              min={0.1}
              max={60}
              step={0.1}
              value={instruction.durationSeconds}
              onCommit={(val) =>
                onUpdate(instruction.id, (cur) =>
                  cur.kind === "wait" ? { ...cur, durationSeconds: val } : cur
                )
              }
            />
          </label>
        )}

        {instruction.kind === "read-ultrasonic" && (
          <small className="workshop-compat-hint">
            Samples installed Ultrasonic sensor distance (cm/m) and records status cleanly.
          </small>
        )}

        {instruction.kind === "if-ultrasonic" && (
          <>
            <label className="inspector-inline-field">
              <span>Condition</span>
              <select
                value={instruction.operator}
                onChange={(e) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "if-ultrasonic"
                      ? {
                          ...cur,
                          operator: e.target.value as "below" | "above",
                        }
                      : cur
                  )
                }
              >
                <option value="below">Distance &lt; Threshold</option>
                <option value="above">Distance &gt; Threshold</option>
              </select>
            </label>
            <label className="inspector-inline-field">
              <span>Threshold (m)</span>
              <NumericParamInput
                min={0.05}
                max={4}
                step={0.1}
                value={instruction.thresholdMeters}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "if-ultrasonic"
                      ? { ...cur, thresholdMeters: val }
                      : cur
                  )
                }
              />
            </label>
          </>
        )}

        {instruction.kind === "repeat" && (
          <label className="inspector-inline-field">
            <span>Repeat Count (1–50)</span>
            <NumericParamInput
              min={1}
              max={50}
              step={1}
              integer
              value={instruction.count}
              onCommit={(val) =>
                onUpdate(instruction.id, (cur) =>
                  cur.kind === "repeat" ? { ...cur, count: val } : cur
                )
              }
            />
          </label>
        )}

        {(instruction.kind === "set-twist-velocity" ||
          instruction.kind === "track-velocity") && (
          <>
            <label className="inspector-inline-field">
              <span>Linear Vel (m/s)</span>
              <NumericParamInput
                step={0.1}
                value={instruction.linearVelocityMps}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "set-twist-velocity" ||
                    cur.kind === "track-velocity"
                      ? { ...cur, linearVelocityMps: val }
                      : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Angular Vel (rad/s)</span>
              <NumericParamInput
                step={0.1}
                value={instruction.angularVelocityRadPerSec}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "set-twist-velocity" ||
                    cur.kind === "track-velocity"
                      ? { ...cur, angularVelocityRadPerSec: val }
                      : cur
                  )
                }
              />
            </label>
            {instruction.kind === "track-velocity" && (
              <label className="inspector-inline-field">
                <span>Duration (s)</span>
                <NumericParamInput
                  min={0.1}
                  max={60}
                  step={0.1}
                  value={instruction.durationSeconds}
                  onCommit={(val) =>
                    onUpdate(instruction.id, (cur) =>
                      cur.kind === "track-velocity"
                        ? { ...cur, durationSeconds: val }
                        : cur
                    )
                  }
                />
              </label>
            )}
          </>
        )}

        {instruction.kind === "drive-distance" && (
          <>
            <label className="inspector-inline-field">
              <span>Distance (m)</span>
              <NumericParamInput
                step={0.1}
                value={instruction.distanceMeters}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "drive-distance"
                      ? { ...cur, distanceMeters: val }
                      : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Max Speed (m/s)</span>
              <NumericParamInput
                min={0.1}
                step={0.1}
                value={instruction.maxLinearSpeedMps ?? 0.9}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "drive-distance"
                      ? { ...cur, maxLinearSpeedMps: val }
                      : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Timeout (s)</span>
              <NumericParamInput
                min={0.5}
                step={0.5}
                value={instruction.timeoutSeconds ?? 10}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "drive-distance"
                      ? { ...cur, timeoutSeconds: val }
                      : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Continue on failure</span>
              <input
                type="checkbox"
                checked={Boolean(instruction.continueOnFailure)}
                onChange={(e) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "drive-distance"
                      ? { ...cur, continueOnFailure: e.target.checked }
                      : cur
                  )
                }
              />
            </label>
          </>
        )}

        {(instruction.kind === "turn-to-heading" ||
          instruction.kind === "turn-by-angle") && (
          <>
            <label className="inspector-inline-field">
              <span>
                {instruction.kind === "turn-to-heading"
                  ? "Target Heading (°)"
                  : "Delta Angle (°)"}
              </span>
              <NumericParamInput
                step={15}
                value={
                  instruction.kind === "turn-to-heading"
                    ? instruction.targetHeadingDegrees
                    : instruction.deltaAngleDegrees
                }
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "turn-to-heading"
                      ? { ...cur, targetHeadingDegrees: val }
                      : cur.kind === "turn-by-angle"
                        ? { ...cur, deltaAngleDegrees: val }
                        : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Max ω (rad/s)</span>
              <NumericParamInput
                min={0.2}
                step={0.2}
                value={instruction.maxAngularSpeedRadPerSec ?? 2.5}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "turn-to-heading" || cur.kind === "turn-by-angle"
                      ? { ...cur, maxAngularSpeedRadPerSec: val }
                      : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Timeout (s)</span>
              <NumericParamInput
                min={0.5}
                step={0.5}
                value={instruction.timeoutSeconds ?? 8}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "turn-to-heading" || cur.kind === "turn-by-angle"
                      ? { ...cur, timeoutSeconds: val }
                      : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Continue on failure</span>
              <input
                type="checkbox"
                checked={Boolean(instruction.continueOnFailure)}
                onChange={(e) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "turn-to-heading" || cur.kind === "turn-by-angle"
                      ? { ...cur, continueOnFailure: e.target.checked }
                      : cur
                  )
                }
              />
            </label>
          </>
        )}

        {instruction.kind === "navigate-waypoint" && (
          <>
            <label className="inspector-inline-field">
              <span>Target X (m)</span>
              <NumericParamInput
                step={0.1}
                value={instruction.xMeters}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "navigate-waypoint"
                      ? { ...cur, xMeters: val }
                      : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Target Z (m)</span>
              <NumericParamInput
                step={0.1}
                value={instruction.zMeters}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "navigate-waypoint"
                      ? { ...cur, zMeters: val }
                      : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Radius (m)</span>
              <NumericParamInput
                min={0.05}
                step={0.05}
                value={instruction.acceptanceRadiusMeters ?? 0.15}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "navigate-waypoint"
                      ? { ...cur, acceptanceRadiusMeters: val }
                      : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Continue on failure</span>
              <input
                type="checkbox"
                checked={Boolean(instruction.continueOnFailure)}
                onChange={(e) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "navigate-waypoint"
                      ? { ...cur, continueOnFailure: e.target.checked }
                      : cur
                  )
                }
              />
            </label>
          </>
        )}

        {instruction.kind === "navigate-waypoints" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, width: "100%" }}>
            {instruction.waypoints.map((wp, wpIdx) => (
              <div
                key={`wp-${instruction.id}-${wpIdx}`}
                style={{ display: "flex", gap: 6, alignItems: "center" }}
              >
                <small style={{ minWidth: 32 }}>#{wpIdx + 1}</small>
                <small>X</small>
                <NumericParamInput
                  ariaLabel={`Waypoint ${wpIdx + 1} X`}
                  step={0.1}
                  value={wp.xMeters}
                  style={{ width: 64 }}
                  onCommit={(val) =>
                    onUpdate(instruction.id, (cur) =>
                      cur.kind === "navigate-waypoints"
                        ? {
                            ...cur,
                            waypoints: cur.waypoints.map((w, i) =>
                              i === wpIdx ? { ...w, xMeters: val } : w
                            ),
                          }
                        : cur
                    )
                  }
                />
                <small>Z</small>
                <NumericParamInput
                  ariaLabel={`Waypoint ${wpIdx + 1} Z`}
                  step={0.1}
                  value={wp.zMeters}
                  style={{ width: 64 }}
                  onCommit={(val) =>
                    onUpdate(instruction.id, (cur) =>
                      cur.kind === "navigate-waypoints"
                        ? {
                            ...cur,
                            waypoints: cur.waypoints.map((w, i) =>
                              i === wpIdx ? { ...w, zMeters: val } : w
                            ),
                          }
                        : cur
                    )
                  }
                />
                {instruction.waypoints.length > 1 && (
                  <button
                    type="button"
                    className="sim-clear-selection-btn"
                    title={`Remove waypoint #${wpIdx + 1}`}
                    aria-label={`Remove waypoint ${wpIdx + 1}`}
                    onClick={() =>
                      onUpdate(instruction.id, (cur) =>
                        cur.kind === "navigate-waypoints"
                          ? {
                              ...cur,
                              waypoints: cur.waypoints.filter((_, i) => i !== wpIdx),
                            }
                          : cur
                      )
                    }
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              className="workshop-chip"
              onClick={() =>
                onUpdate(instruction.id, (cur) => {
                  if (cur.kind !== "navigate-waypoints") return cur;
                  const lastWp = cur.waypoints[cur.waypoints.length - 1];
                  return {
                    ...cur,
                    waypoints: [
                      ...cur.waypoints,
                      {
                        xMeters: Number(((lastWp?.xMeters ?? 0.5) + 0.5).toFixed(2)),
                        zMeters: lastWp?.zMeters ?? 0.0,
                      },
                    ],
                  };
                })
              }
            >
              + Add Waypoint
            </button>
            <label className="inspector-inline-field">
              <span>Continue on failure</span>
              <input
                type="checkbox"
                checked={Boolean(instruction.continueOnFailure)}
                onChange={(e) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "navigate-waypoints"
                      ? { ...cur, continueOnFailure: e.target.checked }
                      : cur
                  )
                }
              />
            </label>
          </div>
        )}

        {instruction.kind === "configure-obstacle-avoidance" && (
          <>
            <label className="inspector-inline-field">
              <span>Avoidance</span>
              <select
                value={instruction.enabled ? "on" : "off"}
                onChange={(e) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "configure-obstacle-avoidance"
                      ? { ...cur, enabled: e.target.value === "on" }
                      : cur
                  )
                }
              >
                <option value="on">Enabled</option>
                <option value="off">Disabled</option>
              </select>
            </label>
            <label className="inspector-inline-field">
              <span>Safety (m)</span>
              <NumericParamInput
                min={0.1}
                step={0.05}
                value={instruction.safetyDistanceMeters ?? 0.5}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "configure-obstacle-avoidance"
                      ? { ...cur, safetyDistanceMeters: val }
                      : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Slowdown (m)</span>
              <NumericParamInput
                min={0.2}
                step={0.05}
                value={instruction.slowdownDistanceMeters ?? 1.0}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "configure-obstacle-avoidance"
                      ? { ...cur, slowdownDistanceMeters: val }
                      : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Detection (m)</span>
              <NumericParamInput
                min={0.2}
                step={0.05}
                value={instruction.detectionDistanceMeters ?? 1.6}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "configure-obstacle-avoidance"
                      ? { ...cur, detectionDistanceMeters: val }
                      : cur
                  )
                }
              />
            </label>
            <label className="inspector-inline-field">
              <span>Max Attempts</span>
              <NumericParamInput
                min={1}
                step={1}
                value={instruction.maxAvoidanceAttempts ?? 3}
                onCommit={(val) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "configure-obstacle-avoidance"
                      ? { ...cur, maxAvoidanceAttempts: Math.max(1, Math.round(val)) }
                      : cur
                  )
                }
              />
            </label>
          </>
        )}

        {instruction.kind === "cancel-motion" && (
          <small className="workshop-compat-hint">
            Safely cancels active motion, waypoint navigation, and avoidance and zeroes drive throttles.
          </small>
        )}

        {instruction.kind === "if-robotics-condition" && (
          <label className="inspector-inline-field">
            <span>Condition</span>
            <select
              value={instruction.condition}
              onChange={(e) =>
                onUpdate(instruction.id, (cur) =>
                  cur.kind === "if-robotics-condition"
                    ? {
                        ...cur,
                        condition: e.target.value as RoboticsBranchCondition,
                      }
                    : cur
                )
              }
            >
              <option value="obstacle-detected">Obstacle Detected</option>
              <option value="obstacle-blocked">Obstacle Blocked</option>
              <option value="motion-completed">Motion Completed</option>
              <option value="motion-failed">Motion Failed / Timed Out</option>
              <option value="navigation-completed">Navigation Completed</option>
              <option value="navigation-failed">Navigation Failed</option>
            </select>
          </label>
        )}
      </div>

      {/* Nested Branch Containers for Conditional & Repeat */}
      {(instruction.kind === "if-ultrasonic" ||
        instruction.kind === "if-robotics-condition") && (
        <div className="prog-branch-wrapper">
          <div className="prog-branch-box">
            <div className="prog-branch-header">
              <span>THEN ({instruction.thenInstructions.length})</span>
              <BranchAddControls
                onAddKind={(kind) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "if-ultrasonic" ||
                    cur.kind === "if-robotics-condition"
                      ? {
                          ...cur,
                          thenInstructions: [
                            ...cur.thenInstructions,
                            createDefaultInstruction(kind),
                          ],
                        }
                      : cur
                  )
                }
              />
            </div>
            {instruction.thenInstructions.map((child, cIdx) => (
              <InstructionBlockCard
                key={child.id}
                instruction={child}
                index={cIdx}
                totalCount={instruction.thenInstructions.length}
                trace={trace}
                issues={issues}
                focusedInstructionId={focusedInstructionId}
                onUpdate={onUpdate}
                onMove={onMove}
                onDuplicate={onDuplicate}
                onRemove={onRemove}
              />
            ))}
          </div>

          <div className="prog-branch-box">
            <div className="prog-branch-header">
              <span>ELSE ({instruction.elseInstructions.length})</span>
              <BranchAddControls
                onAddKind={(kind) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "if-ultrasonic" ||
                    cur.kind === "if-robotics-condition"
                      ? {
                          ...cur,
                          elseInstructions: [
                            ...cur.elseInstructions,
                            createDefaultInstruction(kind),
                          ],
                        }
                      : cur
                  )
                }
              />
            </div>
            {instruction.elseInstructions.map((child, cIdx) => (
              <InstructionBlockCard
                key={child.id}
                instruction={child}
                index={cIdx}
                totalCount={instruction.elseInstructions.length}
                trace={trace}
                issues={issues}
                focusedInstructionId={focusedInstructionId}
                onUpdate={onUpdate}
                onMove={onMove}
                onDuplicate={onDuplicate}
                onRemove={onRemove}
              />
            ))}
          </div>
        </div>
      )}

      {instruction.kind === "repeat" && (
        <div className="prog-branch-wrapper">
          <div className="prog-branch-box">
            <div className="prog-branch-header">
              <span>LOOP BODY ({instruction.bodyInstructions.length})</span>
              <BranchAddControls
                onAddKind={(kind) =>
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "repeat"
                      ? {
                          ...cur,
                          bodyInstructions: [
                            ...cur.bodyInstructions,
                            createDefaultInstruction(kind),
                          ],
                        }
                      : cur
                  )
                }
              />
            </div>
            {instruction.bodyInstructions.map((child, cIdx) => (
              <InstructionBlockCard
                key={child.id}
                instruction={child}
                index={cIdx}
                totalCount={instruction.bodyInstructions.length}
                trace={trace}
                issues={issues}
                focusedInstructionId={focusedInstructionId}
                onUpdate={onUpdate}
                onMove={onMove}
                onDuplicate={onDuplicate}
                onRemove={onRemove}
              />
            ))}
          </div>
        </div>
      )}

      {blockIssues.length > 0 && (
        <div className="prog-block-issues">
          {blockIssues.map((iss, idx) => (
            <small
              key={`${instruction.id}-iss-${idx}`}
              style={{
                color: iss.severity === "error" ? "#fca5a5" : "#fde68a",
              }}
            >
              {iss.severity === "error" ? "✕" : "⚠"} {iss.message}
            </small>
          ))}
        </div>
      )}
    </div>
  );
}