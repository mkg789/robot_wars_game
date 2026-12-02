import { useState } from "react";
import {
  BUILTIN_CONTROL_ROUTINES,
  type RobotControlRoutine,
} from "../../features/programming/programmingApi";
import {
  MISSION_CATALOGUE,
  type MissionDefinition,
  type MissionEvaluation,
  type MissionId,
  type MissionLifecycleState,
  type MissionMetricResult,
} from "../../features/missions/missionApi";
import type { RobotRuntimeState } from "../../integration/robotRuntimeContracts";

type MissionProgramChoice = string | "visual-program";

interface MissionPanelProps {
  readonly selectedMissionId: MissionId | null;
  readonly missionState: MissionLifecycleState | null;
  readonly evaluation: MissionEvaluation | null;
  readonly runtimeState: RobotRuntimeState | null;
  readonly runtimeError: string | null;
  readonly onSelectMission: (mission: MissionDefinition) => void;
  readonly onStartMission: (
    mission: MissionDefinition,
    program: RobotControlRoutine | "visual-program"
  ) => void;
  readonly onCancelMission: () => void;
}

function formatMetric(metric: MissionMetricResult): string {
  if (!metric.available || metric.value === null) {
    return `Unavailable${metric.reason ? ` — ${metric.reason}` : ""}`;
  }
  if (typeof metric.value === "boolean") {
    return metric.value ? "Completed" : "Not completed";
  }
  const value = Number.isInteger(metric.value)
    ? String(metric.value)
    : metric.value.toFixed(2);
  return metric.unit ? `${value} ${metric.unit}` : value;
}

export default function MissionPanel({
  selectedMissionId,
  missionState,
  evaluation,
  runtimeState,
  runtimeError,
  onSelectMission,
  onStartMission,
  onCancelMission,
}: MissionPanelProps) {
  const [programChoice, setProgramChoice] = useState<MissionProgramChoice>(
    BUILTIN_CONTROL_ROUTINES[0]?.id ?? "visual-program"
  );
  const selectedMission =
    MISSION_CATALOGUE.find((mission) => mission.id === selectedMissionId) ?? null;
  const isActive = missionState === "preparing" || missionState === "running";
  const isTerminal =
    missionState === "completed" ||
    missionState === "failed" ||
    missionState === "cancelled";

  const handleStart = () => {
    if (!selectedMission) return;
    const routine = BUILTIN_CONTROL_ROUTINES.find(
      (item) => item.id === programChoice
    );
    onStartMission(selectedMission, routine ?? "visual-program");
  };

  return (
    <div className="sim-inspector-section mission-panel">
      <div className="section-label">BUILT-IN MISSIONS</div>
      <div className="mission-list">
        {MISSION_CATALOGUE.map((mission) => (
          <div className="motor-spec-card mission-card" key={mission.id}>
            <div className="mission-card-heading">
              <strong>{mission.name}</strong>
              <span>{mission.difficulty}</span>
            </div>
            <p>{mission.description}</p>
            <button
              type="button"
              className={
                selectedMissionId === mission.id
                  ? "primary-button"
                  : "top-button"
              }
              disabled={isActive}
              onClick={() => onSelectMission(mission)}
            >
              {selectedMissionId === mission.id ? "Selected" : "View mission"}
            </button>
          </div>
        ))}
      </div>

      {selectedMission && (
        <section className="mission-detail" aria-label={`${selectedMission.name} details`}>
          <div className="section-label">MISSION BRIEFING</div>
          <p>{selectedMission.description}</p>
          <div className="mission-detail-row">
            <strong>Difficulty</strong>
            <span>{selectedMission.difficulty}</span>
          </div>
          {selectedMission.environment && (
            <div className="mission-detail-row">
              <strong>Arena</strong>
              <span>{selectedMission.environment.arenaPresetId}</span>
            </div>
          )}
          <div className="mission-subheading">Objectives</div>
          <ul>
            {selectedMission.objectives.map((objective) => (
              <li key={objective.id}>
                {objective.label}
                {!objective.required && " (optional)"}
              </li>
            ))}
          </ul>
          <div className="mission-subheading">Prerequisites</div>
          <ul>
            {selectedMission.prerequisites.map((requirement) => (
              <li key={requirement}>{requirement}</li>
            ))}
          </ul>
          {selectedMission.constraints.map((constraint) => (
            <p className="mission-constraint" key={constraint}>
              {constraint}
            </p>
          ))}

          <label className="sim-select-field">
            <span>Program to run</span>
            <select
              aria-label="Mission program"
              value={programChoice}
              disabled={isActive}
              onChange={(event) => setProgramChoice(event.target.value)}
            >
              {BUILTIN_CONTROL_ROUTINES.map((routine) => (
                <option key={routine.id} value={routine.id}>
                  {routine.name}
                </option>
              ))}
              <option value="visual-program">Current visual program</option>
            </select>
          </label>

          {missionState && (
            <div className="mission-state" aria-live="polite">
              Mission status: <strong>{missionState.toUpperCase()}</strong>
              {runtimeState && ` · Runtime: ${runtimeState.toUpperCase()}`}
            </div>
          )}
          {runtimeError && (
            <div className="sim-runtime-error" role="alert">
              {runtimeError}
            </div>
          )}
          <div className="mission-actions">
            <button
              type="button"
              className="primary-button"
              disabled={isActive || !selectedMission}
              onClick={handleStart}
            >
              {isTerminal ? "Run again" : "Start mission"}
            </button>
            {isActive && (
              <button
                type="button"
                className="top-button"
                onClick={onCancelMission}
              >
                Cancel mission
              </button>
            )}
          </div>

          {evaluation && (
            <div className="mission-results" aria-live="polite">
              <div className="section-label">MISSION RESULTS</div>
              <strong className={`mission-verdict mission-verdict-${evaluation.verdict}`}>
                {evaluation.verdict.toUpperCase()}
              </strong>
              {evaluation.failureReason && (
                <p className="mission-constraint">{evaluation.failureReason}</p>
              )}
              <div className="mission-objectives">
                {evaluation.objectives.map((objective) => (
                  <div className="mission-detail-row" key={objective.id}>
                    <span>{objective.label}</span>
                    <strong>{objective.status}</strong>
                  </div>
                ))}
              </div>
              <div className="mission-metrics">
                {evaluation.metrics.map((item) => (
                  <div className="mission-detail-row" key={item.id}>
                    <span>{item.label}</span>
                    <span>{formatMetric(item)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
