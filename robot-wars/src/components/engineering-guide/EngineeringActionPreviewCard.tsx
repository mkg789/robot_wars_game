import type {
  EngineeringActionProposal,
} from "../../features/engineering-actions/engineeringActionsApi";

export interface EngineeringActionPreviewCardProps {
  readonly proposal: EngineeringActionProposal;
  readonly isStale?: boolean;
  readonly onApprove: () => void;
  readonly onCancel: () => void;
}

export function EngineeringActionPreviewCard({
  proposal,
  isStale = false,
  onApprove,
  onCancel,
}: EngineeringActionPreviewCardProps) {
  const canApply = proposal.validation.valid && !isStale;

  return (
    <div
      className={`eng-action-preview-box${!proposal.validation.valid || isStale ? " invalid" : ""}`}
      data-testid="engineering-action-preview"
      data-action-state={
        isStale
          ? "stale"
          : !proposal.validation.valid
            ? "validation-failed"
            : "approval-required"
      }
    >
      <div className="eng-action-preview-header">
        <span className="eng-action-state-badge preview">Preview</span>
        <span
          className={`eng-action-state-badge ${
            canApply ? "approval" : "failed"
          }`}
        >
          {isStale
            ? "Stale Proposal"
            : !proposal.validation.valid
              ? "Failed Validation"
              : "Approval Required"}
        </span>
      </div>

      <strong className="eng-action-preview-title">{proposal.title}</strong>
      <p className="eng-action-preview-explanation">{proposal.explanation}</p>

      <div className="eng-action-diff-grid">
        <div className="eng-action-diff-col">
          <div className="eng-action-diff-label">Current</div>
          {proposal.preview.beforeSummary.map((row) => (
            <div key={`before-${row.label}`} className="eng-action-diff-row">
              <span>{row.label}:</span> <strong>{row.value}</strong>
            </div>
          ))}
        </div>

        <div className="eng-action-diff-col proposed">
          <div className="eng-action-diff-label">Proposed</div>
          {proposal.preview.afterSummary.map((row) => (
            <div key={`after-${row.label}`} className="eng-action-diff-row">
              <span>{row.label}:</span> <strong>{row.value}</strong>
            </div>
          ))}
        </div>
      </div>

      {proposal.preview.affectedConnections.length > 0 && (
        <div className="eng-action-connections">
          <div className="eng-action-diff-label">Affected Connections</div>
          {proposal.preview.affectedConnections.map((conn) => (
            <div
              key={conn.connectionId}
              className={`eng-action-conn-item ${conn.outcome}`}
            >
              <div className={`eng-action-conn-row ${conn.outcome}`}>
                <span>{conn.peerName}</span>
                <strong>{conn.outcome}</strong>
              </div>
              {conn.detail && (
                <small className="eng-action-conn-detail">{conn.detail}</small>
              )}
            </div>
          ))}
        </div>
      )}

      {proposal.preview.warnings.length > 0 && (
        <div className="eng-action-warnings">
          {proposal.preview.warnings.map((warn, idx) => (
            <small key={`${proposal.proposalId}-warn-${idx}`}>
              Warning: {warn}
            </small>
          ))}
        </div>
      )}

      {isStale && (
        <div className="eng-action-error-note" role="alert">
          Configuration changed after this preview was created. Cancel and
          generate a fresh preview before applying.
        </div>
      )}

      {!proposal.validation.valid && (
        <div className="eng-action-error-note" role="alert">
          {proposal.validation.blockingReason ??
            proposal.validation.issues[0] ??
            "Pre-apply validation failed."}
        </div>
      )}

      <div className="eng-action-approval-bar">
        <button
          type="button"
          className="primary-button eng-action-approve-btn"
          disabled={!canApply}
          onClick={onApprove}
        >
          Approve &amp; Apply
        </button>
        <button
          type="button"
          className="top-button eng-action-cancel-btn"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
