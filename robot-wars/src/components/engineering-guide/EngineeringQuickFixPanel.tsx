import type {
  EngineeringFindingSolution,
} from "../../features/engineering-actions/engineeringActionsApi";
import type { EngineeringFinding } from "../../features/engineering-guide/engineeringGuideApi";

export interface EngineeringQuickFixPanelProps {
  readonly finding: EngineeringFinding;
  readonly solution: EngineeringFindingSolution;
  readonly onFixThisIssue?: (
    finding: EngineeringFinding,
    actionId: string
  ) => void;
  readonly onDismiss: () => void;
}

export function EngineeringQuickFixPanel({
  finding,
  solution,
  onFixThisIssue,
  onDismiss,
}: EngineeringQuickFixPanelProps) {
  const hasAuto =
    solution.automationStatus === "automatic-available" &&
    solution.availableActions.length > 0 &&
    Boolean(onFixThisIssue);

  return (
    <div
      className={`eng-quickfix-panel ${solution.automationStatus}`}
      data-testid="engineering-quickfix-panel"
      data-automation-status={solution.automationStatus}
      data-finding-id={finding.id}
    >
      <div className="eng-quickfix-header">
        <span
          className={`eng-action-state-badge ${
            solution.automationStatus === "automatic-available"
              ? "available"
              : solution.automationStatus === "informational-passed"
                ? "preview"
                : "manual"
          }`}
        >
          {solution.automationStatus === "automatic-available"
            ? "Auto-Fix Available"
            : solution.automationStatus === "informational-passed"
              ? "Verified Check"
              : "Manual Fix Required"}
        </span>
        <span className="eng-quickfix-workspace">
          {solution.recommendedWorkspace}
        </span>
        <button
          type="button"
          className="sim-clear-selection-btn"
          onClick={onDismiss}
          aria-label="Close solution panel"
        >
          Close
        </button>
      </div>

      <div className="eng-quickfix-section">
        <span className="eng-quickfix-label">What is wrong</span>
        <p className="eng-quickfix-text">{solution.whatIsWrong}</p>
      </div>

      <div className="eng-quickfix-section">
        <span className="eng-quickfix-label">Why it is happening</span>
        <p className="eng-quickfix-text">{solution.whyItIsHappening}</p>
      </div>

      <div className="eng-quickfix-section">
        <span className="eng-quickfix-label">Robot impact</span>
        <p className="eng-quickfix-text">{solution.impactOnRobot}</p>
      </div>

      <div className="eng-quickfix-section">
        <span className="eng-quickfix-label">Recommended correction</span>
        <p className="eng-quickfix-text">{solution.recommendedCorrection}</p>
      </div>

      {solution.manualSteps.length > 0 && (
        <div className="eng-quickfix-section">
          <span className="eng-quickfix-label">Steps</span>
          <ul className="eng-quickfix-steps">
            {solution.manualSteps.map((step, idx) => (
              <li key={`${finding.id}-step-${idx}`}>{step}</li>
            ))}
          </ul>
        </div>
      )}

      {solution.affectedTargets.length > 0 && (
        <div className="eng-quickfix-section">
          <span className="eng-quickfix-label">Affected</span>
          <div className="eng-quickfix-targets">
            {solution.affectedTargets.map((target) => (
              <code key={target} className="eng-quickfix-target-chip">
                {target}
              </code>
            ))}
          </div>
        </div>
      )}

      {solution.unavailabilityReason && (
        <div
          className="eng-quickfix-manual-note"
          data-testid="engineering-quickfix-unavailable"
        >
          <strong>Why automatic fix is unavailable:</strong>{" "}
          {solution.unavailabilityReason}
        </div>
      )}

      {hasAuto && (
        <div className="eng-action-approval-bar">
          {solution.availableActions.map((action) => (
            <button
              key={`qf-${action.actionId}`}
              type="button"
              className="primary-button eng-quickfix-fix-btn"
              onClick={() => onFixThisIssue?.(finding, action.actionId)}
            >
              Fix This Issue
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
