import { useState } from "react";
import type {
  EngineeringAction,
  EngineeringActionProposal,
  EngineeringActionResult,
  EngineeringConversationState,
  EngineeringFindingSolution,
} from "../../features/engineering-actions/engineeringActionsApi";
import {
  CONNECTIVITY_AND_CONNECTOR_GUIDANCE,
  DRONE_ENGINEERING_KNOWLEDGE,
  ENGINEERING_GUIDE_FILTERS,
  filterEngineeringFindings,
  getEngineeringGuideFilterCount,
  type EngineeringFinding,
  type EngineeringGuideFilter,
  type EngineeringGuideReport,
} from "../../features/engineering-guide/engineeringGuideApi";
import { EngineeringActionPreviewCard } from "./EngineeringActionPreviewCard";
import { EngineeringGuideFindingCard } from "./EngineeringGuideFindingCard";

export interface EngineeringGuidePanelProps {
  readonly report: EngineeringGuideReport | null;
  readonly isAnalyzing?: boolean;
  readonly error?: string | null;
  readonly initialFilter?: EngineeringGuideFilter;
  readonly defaultWiringRefExpanded?: boolean;
  readonly defaultDroneRefExpanded?: boolean;
  readonly onRefresh?: () => void;
  readonly onInspectTarget?: (finding: EngineeringFinding) => void;
  readonly actionsByFindingId?: Readonly<
    Record<string, readonly EngineeringAction[]>
  >;
  readonly activeSolution?: EngineeringFindingSolution | null;
  readonly activeConversation?: EngineeringConversationState | null;
  readonly activeProposal?: EngineeringActionProposal | null;
  readonly lastActionResult?: EngineeringActionResult | null;
  readonly isActiveProposalStale?: boolean;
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
  readonly onDismissActionResult?: () => void;
}

function getStatusBannerClass(report: EngineeringGuideReport | null): string {
  if (!report) return "warning";
  switch (report.overallStatus) {
    case "errors":
      return "invalid";
    case "incomplete":
    case "warnings":
    case "unverified":
      return "warning";
    case "healthy":
      return "valid";
  }
}

function getStatusSummary(
  report: EngineeringGuideReport | null,
  isAnalyzing: boolean
): string {
  if (!report) {
    return isAnalyzing
      ? "Running engineering analysis..."
      : "Engineering analysis not available yet.";
  }

  const parts = [
    `${report.counts.error} err`,
    `${report.counts.warning} warn`,
    `${report.counts.passed} passed`,
  ];
  if (report.counts.unverified > 0) {
    parts.push(`${report.counts.unverified} unverified`);
  }
  const suffix = isAnalyzing ? " · Updating..." : "";
  return `${parts.join(" · ")}${suffix}`;
}

export function EngineeringGuidePanel({
  report,
  isAnalyzing = false,
  error = null,
  initialFilter = "all",
  defaultWiringRefExpanded = false,
  defaultDroneRefExpanded = false,
  onRefresh,
  onInspectTarget,
  actionsByFindingId = {},
  activeSolution = null,
  activeConversation = null,
  activeProposal = null,
  lastActionResult = null,
  isActiveProposalStale = false,
  onRequestSolution,
  onDismissSolution,
  onOpenConversation,
  onCloseConversation,
  onSendConversationMessage,
  onRefreshConversationContext,
  onRequestActionPreview,
  onApproveAction,
  onCancelAction,
  onDismissActionResult,
}: EngineeringGuidePanelProps) {
  const [activeFilter, setActiveFilter] =
    useState<EngineeringGuideFilter>(initialFilter);
  const [showWiringRef, setShowWiringRef] = useState(defaultWiringRefExpanded);
  const [showDroneRef, setShowDroneRef] = useState(defaultDroneRefExpanded);
  const guidanceEntries = Object.values(CONNECTIVITY_AND_CONNECTOR_GUIDANCE);
  const componentGuidance = guidanceEntries.filter(
    (entry) => entry.category === "component"
  );
  const connectorGuidance = guidanceEntries.filter(
    (entry) => entry.category === "connector"
  );

  const visibleFindings = report
    ? filterEngineeringFindings(report.findings, activeFilter)
    : [];
  const proposalInVisibleList = Boolean(
    activeProposal &&
      visibleFindings.some((finding) => finding.id === activeProposal.findingId)
  );

  return (
    <div className="eng-guide-panel" data-testid="engineering-guide-panel">
      <div className="eng-guide-header-row">
        <div className="section-label">ENGINEERING GUIDE</div>
        {onRefresh && (
          <button
            type="button"
            className="sim-clear-selection-btn"
            onClick={onRefresh}
            disabled={isAnalyzing}
          >
            Refresh
          </button>
        )}
      </div>

      <div
        className={`drivetrain-status ${getStatusBannerClass(report)}`}
        role="status"
      >
        {getStatusSummary(report, isAnalyzing)}
      </div>

      {error && (
        <div className="workshop-diag-item error" role="alert">
          <strong>Engineering Guide Error</strong>
          <span>{error}</span>
        </div>
      )}

      {report?.isIncomplete && (
        <div className="workshop-diag-item warning" role="alert">
          <strong>Incomplete Analysis</strong>
          <span>
            Some domains failed to analyze:{" "}
            {report.incompleteDomains.join(", ")}.
          </span>
        </div>
      )}

      {lastActionResult && (
        <div
          className={`workshop-diag-item ${
            lastActionResult.status === "applied"
              ? lastActionResult.findingResolved
                ? "valid"
                : "warning"
              : "error"
          }`}
          role="status"
          data-testid="engineering-action-result"
          data-result-status={lastActionResult.status}
        >
          <div className="eng-action-result-header">
            <strong>
              {lastActionResult.status === "applied"
                ? "Applied Successfully"
                : lastActionResult.status === "stale"
                  ? "Stale Proposal"
                  : lastActionResult.status === "apply-failed"
                    ? "Failed Application"
                    : "Failed Validation"}
            </strong>
            {onDismissActionResult && (
              <button
                type="button"
                className="sim-clear-selection-btn"
                onClick={onDismissActionResult}
              >
                Dismiss
              </button>
            )}
          </div>
          <span>{lastActionResult.message}</span>
          {lastActionResult.verificationNote && (
            <small className="workshop-diag-action">
              {lastActionResult.findingResolved
                ? "Verified Resolved: "
                : "Verification: "}
              {lastActionResult.verificationNote}
            </small>
          )}
          {lastActionResult.error && (
            <small className="eng-action-error-text">
              {lastActionResult.error}
            </small>
          )}
        </div>
      )}

      {activeProposal && !proposalInVisibleList && (
        <EngineeringActionPreviewCard
          proposal={activeProposal}
          isStale={isActiveProposalStale}
          onApprove={() => onApproveAction?.()}
          onCancel={() => onCancelAction?.()}
        />
      )}

      <div
        className="workshop-filter-chips"
        role="group"
        aria-label="Engineering guide filters"
      >
        {ENGINEERING_GUIDE_FILTERS.map((filter) => {
          const count = getEngineeringGuideFilterCount(report, filter.key);
          return (
            <button
              key={filter.key}
              type="button"
              className={`workshop-chip ${
                activeFilter === filter.key ? "active" : ""
              }`}
              aria-pressed={activeFilter === filter.key}
              data-filter={filter.key}
              onClick={() => setActiveFilter(filter.key)}
            >
              {filter.label} ({count})
            </button>
          );
        })}
      </div>

      {visibleFindings.length === 0 ? (
        <p className="builder-intro">
          {report
            ? "No engineering guide findings in this category."
            : "Waiting for initial engineering analysis."}
        </p>
      ) : (
        <div className="eng-guide-list">
          {visibleFindings.map((finding) => (
            <EngineeringGuideFindingCard
              key={finding.id}
              finding={finding}
              onInspectTarget={onInspectTarget}
              availableActions={actionsByFindingId[finding.id]}
              activeSolution={activeSolution}
              activeConversation={activeConversation}
              activeProposal={activeProposal}
              lastActionResult={lastActionResult}
              isActiveProposalStale={isActiveProposalStale}
              onRequestSolution={onRequestSolution}
              onDismissSolution={onDismissSolution}
              onOpenConversation={onOpenConversation}
              onCloseConversation={onCloseConversation}
              isMultirotor={Boolean(report?.droneProfile)}
              onSendConversationMessage={onSendConversationMessage}
              onRefreshConversationContext={onRefreshConversationContext}
              onRequestActionPreview={onRequestActionPreview}
              onApproveAction={onApproveAction}
              onCancelAction={onCancelAction}
            />
          ))}
        </div>
      )}

      {report?.droneProfile && (() => {
        const dp = report.droneProfile;
        const groups = report.causalGroups ?? [];
        const hasDiag = (codes: readonly string[], sev?: "error" | "warning") =>
          dp.diagnostics.some(
            (d) => codes.includes(d.code) && (sev ? d.severity === sev : true)
          );
        const coachSteps: ReadonlyArray<{
          readonly label: string;
          readonly status: "pass" | "warn" | "blocked";
        }> = [
          {
            label: "Frame & Size",
            status: hasDiag(["rotor-clearance-violation", "drone-prop-collision"], "error")
              ? "blocked"
              : hasDiag(["multirotor-arm-asymmetry"])
                ? "warn"
                : "pass",
          },
          {
            label: "Motors & Props",
            status:
              dp.parity.status === "mismatch"
                ? "blocked"
                : dp.propulsion.rotorCountWithProps < 4 || hasDiag(["drone-prop-size-mismatch"])
                  ? "warn"
                  : "pass",
          },
          {
            label: "ESC & PDB",
            status: hasDiag(["drone-current-headroom-exceeded"], "error")
              ? "blocked"
              : hasDiag(["drone-current-headroom-exceeded", "drone-multi-bec-contention"])
                ? "warn"
                : "pass",
          },
          {
            label: "Battery & C-Rating",
            status: !dp.electrical.batteryPartId || hasDiag(["drone-low-twr", "drone-voltage-kv-mismatch"], "error")
              ? "blocked"
              : hasDiag(["drone-low-twr", "drone-com-cot-offset"])
                ? "warn"
                : "pass",
          },
          {
            label: "FC & RX",
            status:
              dp.vibrationEmi.fcSoftMounted === false
                ? "warn"
                : "pass",
          },
          {
            label: "Wiring & EMI",
            status: hasDiag(["drone-wire-in-prop-sweep"], "error")
              ? "blocked"
              : hasDiag(["drone-emi-proximity"])
                ? "warn"
                : "pass",
          },
          {
            label: "Pre-Flight Check",
            status: dp.diagnostics.some((d) => d.severity === "error")
              ? "blocked"
              : dp.diagnostics.some((d) => d.severity === "warning")
                ? "warn"
                : "pass",
          },
        ];

        return (
          <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
            <div
              className="workshop-mount-target"
              data-testid="drone-build-coach"
              style={{
                padding: "8px 10px",
                borderRadius: 6,
                background: "rgba(15, 23, 42, 0.55)",
                border: "1px solid rgba(56, 189, 248, 0.3)",
                fontSize: 11,
              }}
            >
              <div className="section-label" style={{ marginBottom: 4 }}>
                DRONE BUILD COACH
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {coachSteps.map((step) => (
                  <span
                    key={step.label}
                    className={`workshop-chip ${step.status === "pass" ? "active" : ""}`}
                    data-coach-status={step.status}
                    style={{
                      fontSize: 10,
                      padding: "2px 6px",
                      cursor: "default",
                      borderColor:
                        step.status === "blocked"
                          ? "rgba(239, 68, 68, 0.7)"
                          : step.status === "warn"
                            ? "rgba(234, 179, 8, 0.7)"
                            : undefined,
                    }}
                  >
                    {step.status === "blocked" ? "✕ " : step.status === "warn" ? "⚠ " : "✓ "}
                    {step.label}
                  </span>
                ))}
              </div>
            </div>

            {groups.length > 0 && (
              <div
                data-testid="drone-causal-groups"
                style={{ display: "flex", flexDirection: "column", gap: 4 }}
              >
                <div className="section-label">
                  ROOT-CAUSE GROUPS ({groups.length})
                </div>
                {groups.map((group) => (
                  <div
                    key={group.id}
                    className={`workshop-diag-item ${group.severity}`}
                    data-causal-group-id={group.id}
                  >
                    <strong>
                      {group.title} · {group.severity.toUpperCase()}
                    </strong>
                    <span>{group.rootCause}</span>
                    {group.safetyCallout && (
                      <small className="workshop-diag-meta" style={{ fontWeight: 600 }}>
                        {group.safetyCallout}
                      </small>
                    )}
                    <small className="workshop-diag-action">
                      Action: {group.recommendedAction}
                    </small>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {report?.droneProfile && (
        <div
          className="eng-guide-reference"
          data-testid="drone-engineering-reference"
          style={{
            marginTop: 12,
            borderTop: "1px solid rgba(148, 163, 184, 0.2)",
            paddingTop: 8,
          }}
        >
          <button
            type="button"
            className="stage-back-button"
            aria-expanded={showDroneRef}
            onClick={() => setShowDroneRef((prev) => !prev)}
            style={{ width: "100%", textAlign: "left" }}
          >
            {showDroneRef ? "▾" : "▸"} Drone Engineering Reference (
            {DRONE_ENGINEERING_KNOWLEDGE.length})
          </button>
          {showDroneRef && (
            <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
              {DRONE_ENGINEERING_KNOWLEDGE.map((entry) => (
                <div
                  key={entry.id}
                  className="workshop-diag-item info"
                  data-drone-knowledge-id={entry.id}
                >
                  <strong>{entry.title}</strong>
                  <span>{entry.summary}</span>
                  <small className="workshop-diag-meta">
                    {entry.guidelines.join(" · ")}
                  </small>
                  {entry.cautions.length > 0 && (
                    <small className="workshop-diag-action">
                      Caution: {entry.cautions[0]}
                    </small>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div
        className="eng-guide-reference"
        data-testid="wiring-connector-reference"
        style={{
          marginTop: 12,
          borderTop: "1px solid rgba(148, 163, 184, 0.2)",
          paddingTop: 8,
        }}
      >
        <button
          type="button"
          className="stage-back-button"
          aria-expanded={showWiringRef}
          onClick={() => setShowWiringRef((prev) => !prev)}
          style={{ width: "100%", textAlign: "left" }}
        >
          {showWiringRef ? "▾" : "▸"} Wiring, Prototyping &amp; Connector Reference (
          {guidanceEntries.length})
        </button>
        {showWiringRef && (
          <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="section-label">
              PROTOTYPING &amp; CONNECTIVITY ({componentGuidance.length})
            </div>
            {componentGuidance.map((entry) => (
              <div
                key={entry.id}
                className="workshop-diag-item info"
                data-guidance-id={entry.id}
              >
                <strong>{entry.id}</strong>
                <span>{entry.summary}</span>
                <small className="workshop-diag-meta">
                  Limit: {entry.safeLimitNote}
                </small>
                <small className="workshop-diag-action">
                  Tip: {entry.bestPractice}
                </small>
              </div>
            ))}
            <div className="section-label" style={{ marginTop: 4 }}>
              CONNECTOR PLUG TYPES ({connectorGuidance.length})
            </div>
            {connectorGuidance.map((entry) => (
              <div
                key={entry.id}
                className="workshop-diag-item info"
                data-guidance-id={entry.id}
              >
                <strong>{entry.id}</strong>
                <span>{entry.summary}</span>
                <small className="workshop-diag-meta">
                  Limit: {entry.safeLimitNote}
                </small>
                <small className="workshop-diag-action">
                  Tip: {entry.bestPractice}
                </small>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
