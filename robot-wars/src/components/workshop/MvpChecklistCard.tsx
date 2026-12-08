import { useState } from "react";
import {
  evaluateFourWheelMvpChecklist,
  type MvpChecklistStep,
} from "../../features/mvp-guide/mvpWorkflowGuide";
import type { ElectricalConnection } from "../../features/electrical/types/electrical.types";
import type { AssemblyValidationReport } from "../../features/robot-builder/logic/assemblyValidation";
import type {
  BuildStage,
  DrivetrainConfiguration,
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";

export interface MvpChecklistCardProps {
  readonly projectName: string;
  readonly foundation: FoundationConfig | null;
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly drivetrain: DrivetrainConfiguration;
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly validationReport: AssemblyValidationReport;
  readonly remoteComponentIds?: ReadonlySet<string>;
  readonly onSetStage: (stage: BuildStage) => void;
  readonly onResetRightTabToStage: () => void;
  readonly onOpenElectricalWorkspace?: () => void;
  readonly onOpenValidation?: () => void;
}

const STATUS_BADGE_MAP: Record<MvpChecklistStep["status"], string> = {
  done: "✓",
  attention: "!",
  missing: "○",
};

export function MvpChecklistCard({
  projectName,
  foundation,
  parts,
  connections,
  drivetrain,
  electricalConnections,
  validationReport,
  remoteComponentIds,
  onSetStage,
  onResetRightTabToStage,
  onOpenElectricalWorkspace,
  onOpenValidation,
}: MvpChecklistCardProps) {
  const [expanded, setExpanded] = useState(false);

  const checklist = evaluateFourWheelMvpChecklist({
    projectName,
    foundation,
    parts,
    connections,
    drivetrain,
    electricalConnections,
    validationReport,
    electricalReport: validationReport.electricalReport,
    remoteComponentIds,
  });

  const handleStepAction = (step: MvpChecklistStep) => {
    switch (step.action.kind) {
      case "stage":
        if (step.action.stage === "foundation" || foundation?.confirmed) {
          onSetStage(step.action.stage);
          onResetRightTabToStage();
        }
        break;
      case "workspace":
        if (step.action.mode === "electrical") {
          onOpenElectricalWorkspace?.();
        }
        break;
      case "validation":
        onOpenValidation?.();
        break;
    }
  };

  return (
    <div className="mvp-guide-card" data-testid="mvp-checklist-card">
      <button
        type="button"
        className="mvp-guide-header"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <span>
          <strong>4WD Obstacle Kit Guide</strong>
          <small>
            {checklist.completedCount}/{checklist.totalCount} ready
          </small>
        </span>
        <span>{expanded ? "▾" : "▸"}</span>
      </button>

      {!expanded && checklist.nextStep && (
        <div className="mvp-guide-next">
          <span className="mvp-guide-next-text">
            Next: {checklist.nextStep.label}
          </span>
          <button
            type="button"
            className="hwlib-refresh-btn"
            onClick={() => handleStepAction(checklist.nextStep!)}
          >
            Go
          </button>
        </div>
      )}

      {expanded && (
        <div className="mvp-guide-list">
          {checklist.steps.map((step) => (
            <button
              key={step.id}
              type="button"
              className={`mvp-guide-step status-${step.status}`}
              onClick={() => handleStepAction(step)}
              title={step.detail}
            >
              <span className="mvp-guide-step-icon">
                {STATUS_BADGE_MAP[step.status]}
              </span>
              <span className="mvp-guide-step-body">
                <strong>{step.label}</strong>
                <small>{step.detail}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
