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

const NESTED_ADD_OPTIONS: ReadonlyArray<{
  readonly kind: ProgramInstructionKind;
  readonly label: string;
}> = [
  { kind: "drive", label: "+ Drive" },
  { kind: "turn", label: "+ Turn" },
  { kind: "drive-distance", label: "+ Drive Dist" },
  { kind: "turn-by-angle", label: "+ Turn Angle" },
  { kind: "navigate-waypoint", label: "+ Waypoint" },
  { kind: "wait", label: "+ Wait" },
  { kind: "read-ultrasonic", label: "+ Read Sonar" },
  { kind: "cancel-motion", label: "+ Cancel" },
  { kind: "stop", label: "+ Stop" },
];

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
  const blockIssues = issues.filter((i) => i.instructionId === instruction.id);

  const renderTitle = () => {
    switch (instruction.kind) {
      case "drive":
        return "Drive Straight";
      case "turn":
        return "Pivot Turn";
      case "set-motors":
        return "Set Left / Right Power";
      case "stop":
        return "Stop Motors / Robot";
      case "wait":
        return "Wait (Delay)";
      case "read-ultrasonic":
        return "Read Ultrasonic Distance";
      case "if-ultrasonic":
        return "If Ultrasonic Distance";
      case "repeat":
        return "Repeat Loop";
      case "set-twist-velocity":
        return "Set Twist Velocity (Open-Loop)";
      case "track-velocity":
        return "Track Target Velocity (PID)";
      case "drive-distance":
        return "Drive Exact Distance (Closed-Loop)";
      case "turn-to-heading":
        return "Turn To Heading (Closed-Loop)";
      case "turn-by-angle":
        return "Turn By Angle (Closed-Loop)";
      case "navigate-waypoint":
        return "Navigate To Waypoint (X, Z)";
      case "navigate-waypoints":
        return "Navigate Waypoint Route";
      case "configure-obstacle-avoidance":
        return "Configure Obstacle Avoidance";
      case "cancel-motion":
        return "Stop / Cancel Motion & Navigation";
      case "if-robotics-condition":
        return "If Robotics State";
    }
  };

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
            {index + 1}. {renderTitle()}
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
          >
            ↑
          </button>
          <button
            type="button"
            className="sim-clear-selection-btn"
            disabled={index >= totalCount - 1}
            onClick={() => onMove(instruction.id, "down")}
            title="Move instruction down"
          >
            ↓
          </button>
          <button
            type="button"
            className="sim-clear-selection-btn"
            onClick={() => onDuplicate(instruction.id)}
            title="Duplicate instruction"
          >
            Dup
          </button>
          <button
            type="button"
            className="sim-clear-selection-btn"
            onClick={() => onRemove(instruction.id)}
            title="Delete instruction"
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
              <input
                type="number"
                min={0}
                max={1}
                step={0.05}
                value={instruction.power}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "drive" ? { ...cur, power: val } : cur
                  );
                }}
              />
            </label>
            <label className="inspector-inline-field">
              <span>Duration (s)</span>
              <input
                type="number"
                min={0.1}
                max={60}
                step={0.1}
                value={instruction.durationSeconds}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "drive" ? { ...cur, durationSeconds: val } : cur
                  );
                }}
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
              <input
                type="number"
                min={0}
                max={1}
                step={0.05}
                value={instruction.power}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "turn" ? { ...cur, power: val } : cur
                  );
                }}
              />
            </label>
            <label className="inspector-inline-field">
              <span>Duration (s)</span>
              <input
                type="number"
                min={0.1}
                max={60}
                step={0.1}
                value={instruction.durationSeconds}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "turn" ? { ...cur, durationSeconds: val } : cur
                  );
                }}
              />
            </label>
          </>
        )}

        {instruction.kind === "set-motors" && (
          <>
            <label className="inspector-inline-field">
              <span>Left Power [-1..1]</span>
              <input
                type="number"
                min={-1}
                max={1}
                step={0.05}
                value={instruction.leftPower}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "set-motors" ? { ...cur, leftPower: val } : cur
                  );
                }}
              />
            </label>
            <label className="inspector-inline-field">
              <span>Right Power [-1..1]</span>
              <input
                type="number"
                min={-1}
                max={1}
                step={0.05}
                value={instruction.rightPower}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "set-motors" ? { ...cur, rightPower: val } : cur
                  );
                }}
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
            <input
              type="number"
              min={0.1}
              max={60}
              step={0.1}
              value={instruction.durationSeconds}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (!Number.isFinite(val)) return;
                onUpdate(instruction.id, (cur) =>
                  cur.kind === "wait" ? { ...cur, durationSeconds: val } : cur
                );
              }}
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
              <input
                type="number"
                min={0.05}
                max={4}
                step={0.1}
                value={instruction.thresholdMeters}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "if-ultrasonic"
                      ? { ...cur, thresholdMeters: val }
                      : cur
                  );
                }}
              />
            </label>
          </>
        )}

        {instruction.kind === "repeat" && (
          <label className="inspector-inline-field">
            <span>Repeat Count (1–50)</span>
            <input
              type="number"
              min={1}
              max={50}
              step={1}
              value={instruction.count}
              onChange={(e) => {
                const val = Math.round(Number(e.target.value));
                if (!Number.isFinite(val)) return;
                onUpdate(instruction.id, (cur) =>
                  cur.kind === "repeat" ? { ...cur, count: val } : cur
                );
              }}
            />
          </label>
        )}

        {(instruction.kind === "set-twist-velocity" ||
          instruction.kind === "track-velocity") && (
          <>
            <label className="inspector-inline-field">
              <span>Linear Vel (m/s)</span>
              <input
                type="number"
                step={0.1}
                value={instruction.linearVelocityMps}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "set-twist-velocity" ||
                    cur.kind === "track-velocity"
                      ? { ...cur, linearVelocityMps: val }
                      : cur
                  );
                }}
              />
            </label>
            <label className="inspector-inline-field">
              <span>Angular Vel (rad/s)</span>
              <input
                type="number"
                step={0.1}
                value={instruction.angularVelocityRadPerSec}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "set-twist-velocity" ||
                    cur.kind === "track-velocity"
                      ? { ...cur, angularVelocityRadPerSec: val }
                      : cur
                  );
                }}
              />
            </label>
            {instruction.kind === "track-velocity" && (
              <label className="inspector-inline-field">
                <span>Duration (s)</span>
                <input
                  type="number"
                  min={0.1}
                  max={60}
                  step={0.1}
                  value={instruction.durationSeconds}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isFinite(val)) return;
                    onUpdate(instruction.id, (cur) =>
                      cur.kind === "track-velocity"
                        ? { ...cur, durationSeconds: val }
                        : cur
                    );
                  }}
                />
              </label>
            )}
          </>
        )}

        {instruction.kind === "drive-distance" && (
          <>
            <label className="inspector-inline-field">
              <span>Distance (m)</span>
              <input
                type="number"
                step={0.1}
                value={instruction.distanceMeters}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "drive-distance"
                      ? { ...cur, distanceMeters: val }
                      : cur
                  );
                }}
              />
            </label>
            <label className="inspector-inline-field">
              <span>Max Speed (m/s)</span>
              <input
                type="number"
                min={0.1}
                step={0.1}
                value={instruction.maxLinearSpeedMps ?? 0.9}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "drive-distance"
                      ? { ...cur, maxLinearSpeedMps: val }
                      : cur
                  );
                }}
              />
            </label>
            <label className="inspector-inline-field">
              <span>Timeout (s)</span>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={instruction.timeoutSeconds ?? 10}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "drive-distance"
                      ? { ...cur, timeoutSeconds: val }
                      : cur
                  );
                }}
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
              <input
                type="number"
                step={15}
                value={
                  instruction.kind === "turn-to-heading"
                    ? instruction.targetHeadingDegrees
                    : instruction.deltaAngleDegrees
                }
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "turn-to-heading"
                      ? { ...cur, targetHeadingDegrees: val }
                      : cur.kind === "turn-by-angle"
                        ? { ...cur, deltaAngleDegrees: val }
                        : cur
                  );
                }}
              />
            </label>
            <label className="inspector-inline-field">
              <span>Max ω (rad/s)</span>
              <input
                type="number"
                min={0.2}
                step={0.2}
                value={instruction.maxAngularSpeedRadPerSec ?? 2.5}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "turn-to-heading" || cur.kind === "turn-by-angle"
                      ? { ...cur, maxAngularSpeedRadPerSec: val }
                      : cur
                  );
                }}
              />
            </label>
            <label className="inspector-inline-field">
              <span>Timeout (s)</span>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={instruction.timeoutSeconds ?? 8}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "turn-to-heading" || cur.kind === "turn-by-angle"
                      ? { ...cur, timeoutSeconds: val }
                      : cur
                  );
                }}
              />
            </label>
          </>
        )}

        {instruction.kind === "navigate-waypoint" && (
          <>
            <label className="inspector-inline-field">
              <span>Target X (m)</span>
              <input
                type="number"
                step={0.1}
                value={instruction.xMeters}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "navigate-waypoint"
                      ? { ...cur, xMeters: val }
                      : cur
                  );
                }}
              />
            </label>
            <label className="inspector-inline-field">
              <span>Target Z (m)</span>
              <input
                type="number"
                step={0.1}
                value={instruction.zMeters}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "navigate-waypoint"
                      ? { ...cur, zMeters: val }
                      : cur
                  );
                }}
              />
            </label>
            <label className="inspector-inline-field">
              <span>Radius (m)</span>
              <input
                type="number"
                min={0.05}
                step={0.05}
                value={instruction.acceptanceRadiusMeters ?? 0.15}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "navigate-waypoint"
                      ? { ...cur, acceptanceRadiusMeters: val }
                      : cur
                  );
                }}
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
                <small style={{ minWidth: 36 }}>#{wpIdx + 1}</small>
                <input
                  aria-label={`Waypoint ${wpIdx + 1} X`}
                  type="number"
                  step={0.1}
                  value={wp.xMeters}
                  style={{ width: 68 }}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isFinite(val)) return;
                    onUpdate(instruction.id, (cur) =>
                      cur.kind === "navigate-waypoints"
                        ? {
                            ...cur,
                            waypoints: cur.waypoints.map((w, i) =>
                              i === wpIdx ? { ...w, xMeters: val } : w
                            ),
                          }
                        : cur
                    );
                  }}
                />
                <input
                  aria-label={`Waypoint ${wpIdx + 1} Z`}
                  type="number"
                  step={0.1}
                  value={wp.zMeters}
                  style={{ width: 68 }}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isFinite(val)) return;
                    onUpdate(instruction.id, (cur) =>
                      cur.kind === "navigate-waypoints"
                        ? {
                            ...cur,
                            waypoints: cur.waypoints.map((w, i) =>
                              i === wpIdx ? { ...w, zMeters: val } : w
                            ),
                          }
                        : cur
                    );
                  }}
                />
                {instruction.waypoints.length > 1 && (
                  <button
                    type="button"
                    className="sim-clear-selection-btn"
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
                onUpdate(instruction.id, (cur) =>
                  cur.kind === "navigate-waypoints"
                    ? {
                        ...cur,
                        waypoints: [
                          ...cur.waypoints,
                          { xMeters: 1.0, zMeters: 0.0 },
                        ],
                      }
                    : cur
                )
              }
            >
              + Add Waypoint
            </button>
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
              <input
                type="number"
                min={0.1}
                step={0.05}
                value={instruction.safetyDistanceMeters ?? 0.5}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "configure-obstacle-avoidance"
                      ? { ...cur, safetyDistanceMeters: val }
                      : cur
                  );
                }}
              />
            </label>
            <label className="inspector-inline-field">
              <span>Slowdown (m)</span>
              <input
                type="number"
                min={0.2}
                step={0.05}
                value={instruction.slowdownDistanceMeters ?? 1.0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onUpdate(instruction.id, (cur) =>
                    cur.kind === "configure-obstacle-avoidance"
                      ? { ...cur, slowdownDistanceMeters: val }
                      : cur
                  );
                }}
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
              <div className="prog-branch-add-row">
                {NESTED_ADD_OPTIONS.map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    className="workshop-chip"
                    onClick={() =>
                      onUpdate(instruction.id, (cur) =>
                        cur.kind === "if-ultrasonic" ||
                        cur.kind === "if-robotics-condition"
                          ? {
                              ...cur,
                              thenInstructions: [
                                ...cur.thenInstructions,
                                createDefaultInstruction(opt.kind),
                              ],
                            }
                          : cur
                      )
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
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
              <div className="prog-branch-add-row">
                {NESTED_ADD_OPTIONS.map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    className="workshop-chip"
                    onClick={() =>
                      onUpdate(instruction.id, (cur) =>
                        cur.kind === "if-ultrasonic" ||
                        cur.kind === "if-robotics-condition"
                          ? {
                              ...cur,
                              elseInstructions: [
                                ...cur.elseInstructions,
                                createDefaultInstruction(opt.kind),
                              ],
                            }
                          : cur
                      )
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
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
              <div className="prog-branch-add-row">
                {NESTED_ADD_OPTIONS.map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    className="workshop-chip"
                    onClick={() =>
                      onUpdate(instruction.id, (cur) =>
                        cur.kind === "repeat"
                          ? {
                              ...cur,
                              bodyInstructions: [
                                ...cur.bodyInstructions,
                                createDefaultInstruction(opt.kind),
                              ],
                            }
                          : cur
                      )
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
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
