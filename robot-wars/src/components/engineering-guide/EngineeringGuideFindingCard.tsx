import type {
  EngineeringAction,
  EngineeringActionProposal,
  EngineeringActionResult,
  EngineeringConversationState,
  EngineeringFindingSolution,
} from "../../features/engineering-actions/engineeringActionsApi";
import type {
  EngineeringFinding,
  EngineeringFindingDomain,
  EngineeringFindingKind,
  EngineeringFindingOrigin,
} from "../../features/engineering-guide/engineeringGuideApi";
import { EngineeringActionPreviewCard } from "./EngineeringActionPreviewCard";
import { EngineeringConversationPanel } from "./EngineeringConversationPanel";
import { EngineeringQuickFixPanel } from "./EngineeringQuickFixPanel";

const DOMAIN_LABELS: Readonly<Record<EngineeringFindingDomain, string>> = {
  mechanical: "Mechanical",
  electrical: "Electrical",
  programming: "Programming",
  simulation: "Simulation",
};

const KIND_LABELS: Readonly<Record<EngineeringFindingKind, string>> = {
  error: "Error",
  warning: "Warning",
  suggestion: "Suggestion",
  info: "Info",
  passed: "Passed",
};

const ORIGIN_LABELS: Readonly<Record<EngineeringFindingOrigin, string>> = {
  configuration: "Config Check",
  runtime: "Runtime Observed",
};

export interface EngineeringGuideFindingCardProps {
  readonly finding: EngineeringFinding;
  readonly onInspectTarget?: (finding: EngineeringFinding) => void;
  readonly availableActions?: readonly EngineeringAction[];
  readonly activeSolution?: EngineeringFindingSolution | null;
  readonly activeConversation?: EngineeringConversationState | null;
  readonly activeProposal?: EngineeringActionProposal | null;
  readonly lastActionResult?: EngineeringActionResult | null;
  readonly isActiveProposalStale?: boolean;
  readonly isMultirotor?: boolean;
  readonly onRequestSolution?: (finding: EngineeringFinding) => void;
  readonly onDismissSolution?: () => void;
  readonly onOpenConversation?: (finding: EngineeringFinding) => void;
  readonly onCloseConversation?: () => void;
  readonly onSendConversationMessage?: (
    finding: EngineeringFinding,
    question: string
  ) => void;
  readonly onRefreshConversationContext?: (finding: EngineeringFinding) => void;
  readonly onRequestActionPreview?: (
    finding: EngineeringFinding,
    actionId: string
  ) => void;
  readonly onApproveAction?: () => void;
  readonly onCancelAction?: () => void;
}

export function EngineeringGuideFindingCard({
  finding,
  onInspectTarget,
  availableActions = [],
  activeSolution = null,
  activeConversation = null,
  activeProposal = null,
  lastActionResult = null,
  isActiveProposalStale = false,
  isMultirotor = false,
  onRequestSolution,
  onDismissSolution,
  onOpenConversation,
  onCloseConversation,
  onSendConversationMessage,
  onRefreshConversationContext,
  onRequestActionPreview,
  onApproveAction,
  onCancelAction,
}: EngineeringGuideFindingCardProps) {
  const hasInspectableTarget = Boolean(
    finding.target?.partId ||
      finding.target?.connectionId ||
      finding.target?.instructionId
  );
  const isProgrammingNavigation = Boolean(
    finding.target?.instructionId ||
      (finding.domain === "programming" && !finding.target?.partId)
  );
  const canInspect = Boolean(
    onInspectTarget && (hasInspectableTarget || finding.domain === "programming")
  );
  const isSolutionOpen = Boolean(
    activeSolution && activeSolution.findingId === finding.id
  );
  const isConversationOpen = Boolean(
    activeConversation && activeConversation.findingId === finding.id
  );
  const isPreviewingThisFinding = Boolean(
    activeProposal && activeProposal.findingId === finding.id
  );
  const isResultForThisFinding = Boolean(
    lastActionResult && lastActionResult.findingId === finding.id
  );
  const hasApplicableActions =
    Boolean(onRequestActionPreview) && availableActions.length > 0;

  return (
    <article
      className={`eng-guide-card ${finding.kind}${
        finding.verificationStatus === "unverified" ? " unverified" : ""
      }`}
      data-domain={finding.domain}
      data-kind={finding.kind}
      data-origin={finding.origin ?? "configuration"}
      data-verification={finding.verificationStatus}
    >
      <div className="eng-guide-card-header">
        <span className="eng-guide-domain-badge">
          {DOMAIN_LABELS[finding.domain]}
        </span>
        {finding.category && (
          <span className="eng-guide-category-badge">{finding.category}</span>
        )}
        <span className={`eng-guide-kind-badge ${finding.kind}`}>
          {KIND_LABELS[finding.kind]}
        </span>
        {finding.origin && (
          <span className={`eng-guide-origin-badge ${finding.origin}`}>
            {ORIGIN_LABELS[finding.origin]}
          </span>
        )}
        {finding.verificationStatus === "unverified" && (
          <span className="eng-guide-unverified-badge">Unverified</span>
        )}
        {hasApplicableActions && (
          <span className="eng-action-state-badge available">
            Auto-Fix Available
          </span>
        )}
        {onRequestSolution && (
          <button
            type="button"
            className={`eng-quickfix-bulb-btn${isSolutionOpen ? " active" : ""}`}
            aria-expanded={isSolutionOpen}
            title="Suggest Solution"
            aria-label={`Suggest Solution for ${finding.title}`}
            onClick={() => onRequestSolution(finding)}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 18h6" />
              <path d="M10 22h4" />
              <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
            </svg>
          </button>
        )}
      </div>

      <strong className="eng-guide-card-title">{finding.title}</strong>
      <p className="eng-guide-card-explanation">{finding.explanation}</p>

      {finding.consequence && (
        <small className="eng-guide-card-consequence">
          Impact: {finding.consequence}
        </small>
      )}

      {finding.target?.instructionId && (
        <small className="eng-guide-target-ref">
          Instruction block: <code>{finding.target.instructionId}</code>
        </small>
      )}

      {finding.correctiveAction && (
        <small className="workshop-diag-action">
          Fix: {finding.correctiveAction}
        </small>
      )}

      {(onRequestSolution ||
        onOpenConversation ||
        canInspect ||
        hasApplicableActions) && (
        <div className="eng-guide-card-actions">
          {onRequestSolution && (
            <button
              type="button"
              className={`sim-clear-selection-btn eng-quickfix-suggest-btn${
                isSolutionOpen ? " active" : ""
              }`}
              aria-expanded={isSolutionOpen}
              onClick={() => onRequestSolution(finding)}
            >
              {isSolutionOpen ? "Hide Solution" : "Suggest Solution"}
            </button>
          )}
          {onOpenConversation && (
            <button
              type="button"
              className={`sim-clear-selection-btn eng-chat-toggle-btn${
                isConversationOpen ? " active" : ""
              }`}
              aria-expanded={isConversationOpen}
              onClick={() => onOpenConversation(finding)}
            >
              {isConversationOpen ? "Hide Assistant" : "Discuss"}
            </button>
          )}
          {hasApplicableActions &&
            availableActions.map((action) => (
              <button
                key={action.actionId}
                type="button"
                className="sim-clear-selection-btn eng-action-preview-btn"
                onClick={() =>
                  onRequestActionPreview?.(finding, action.actionId)
                }
              >
                Fix This Issue: {action.title}
              </button>
            ))}
          {canInspect && (
            <button
              type="button"
              className="sim-clear-selection-btn eng-guide-inspect-btn"
              onClick={() => onInspectTarget?.(finding)}
            >
              {isProgrammingNavigation ? "Open Program Builder" : "Inspect target"}
            </button>
          )}
        </div>
      )}

      {isResultForThisFinding && lastActionResult && (
        <div
          className={`eng-quickfix-inline-status ${lastActionResult.status}`}
          data-testid="engineering-finding-action-status"
        >
          <strong>
            {lastActionResult.status === "applied"
              ? lastActionResult.findingResolved
                ? "Verified Resolved"
                : "Applied — Issue Still Present"
              : lastActionResult.status === "apply-failed"
                ? "Application Failed"
                : "Validation Failed"}
          </strong>
          {lastActionResult.verificationNote && (
            <span>{lastActionResult.verificationNote}</span>
          )}
        </div>
      )}

      {isSolutionOpen && activeSolution && onDismissSolution && (
        <EngineeringQuickFixPanel
          finding={finding}
          solution={activeSolution}
          onFixThisIssue={hasApplicableActions ? onRequestActionPreview : undefined}
          onDismiss={onDismissSolution}
        />
      )}

      {isConversationOpen &&
        activeConversation &&
        onSendConversationMessage &&
        onCloseConversation && (
          <EngineeringConversationPanel
            finding={finding}
            conversation={activeConversation}
            isMultirotor={isMultirotor}
            onSendMessage={onSendConversationMessage}
            onRefreshContext={onRefreshConversationContext}
            onRequestActionPreview={onRequestActionPreview}
            onClose={onCloseConversation}
          />
        )}

      {isPreviewingThisFinding &&
        activeProposal &&
        onApproveAction &&
        onCancelAction && (
          <EngineeringActionPreviewCard
            proposal={activeProposal}
            isStale={isActiveProposalStale}
            onApprove={onApproveAction}
            onCancel={onCancelAction}
          />
        )}
    </article>
  );
}
