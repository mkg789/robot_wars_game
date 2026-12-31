import { useState } from "react";
import type { ElectricalConnection, ElectricalDiagnostic } from "../../features/electrical/types/electrical.types";
import type { AssemblyValidationReport } from "../../features/robot-builder/logic/assemblyValidation";
import { isMultirotorFoundation } from "../../features/robot-builder/logic/multirotorFrame";
import type {
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";
import type { MultirotorHoverTestSummary } from "../../features/simulation/simulationApi";
import { MultirotorFlightTestPanel } from "./MultirotorFlightTestPanel";

export interface WorkshopValidationPanelProps {
  readonly validationReport: AssemblyValidationReport;
  readonly electricalConnectionCount: number;
  readonly lastReplacementWarning: string | null;
  readonly onClearReplacementWarning: () => void;
  readonly onInspectPart: (partId: string) => void;
  readonly onFocusElectricalDiagnostic: (
    diag: Pick<ElectricalDiagnostic, "partId" | "connectionId" | "pinId">
  ) => void;
  readonly onOpenElectricalWorkspace: () => void;
  readonly onOpenPartInspector: () => void;
  readonly foundation?: FoundationConfig | null;
  readonly parts?: readonly RobotPart[];
  readonly connections?: readonly RobotConnection[];
  readonly electricalConnections?: readonly ElectricalConnection[];
  readonly latestFlightTest?: MultirotorHoverTestSummary | null;
  readonly onFlightTestComplete?: (result: MultirotorHoverTestSummary) => void;
  readonly onExplainCrashAndFix?: (result: MultirotorHoverTestSummary) => void;
}

export function WorkshopValidationPanel({
  validationReport,
  electricalConnectionCount,
  lastReplacementWarning,
  onClearReplacementWarning,
  onInspectPart,
  onFocusElectricalDiagnostic,
  onOpenElectricalWorkspace,
  onOpenPartInspector,
  foundation = null,
  parts = [],
  connections = [],
  electricalConnections = [],
  latestFlightTest = null,
  onFlightTestComplete,
  onExplainCrashAndFix,
}: WorkshopValidationPanelProps) {
  const [diagFilter, setDiagFilter] = useState<"all" | "error" | "warning" | "info">(
    "all"
  );

  const filteredDiagnostics = validationReport.diagnostics.filter(
    (d) => diagFilter === "all" || d.severity === diagFilter
  );

  return (
    <div className="workshop-validation-panel">
      <div className="section-label">ENGINEERING HEALTH &amp; DIAGNOSTICS</div>
      <div
        className={`drivetrain-status ${
          validationReport.healthStatus === "error"
            ? "invalid"
            : validationReport.healthStatus === "warning"
              ? "warning"
              : "valid"
        }`}
        role="status"
      >
        {validationReport.errors.length > 0
          ? `${validationReport.errors.length} error(s), ${validationReport.warnings.length} warning(s)`
          : validationReport.warnings.length > 0
            ? `${validationReport.warnings.length} warning(s), ${validationReport.infos.length} notice(s)`
            : validationReport.infos.length > 0
              ? `Ready · ${validationReport.infos.length} advisory notice(s)`
              : "All mechanical checks passed"}
      </div>

      {lastReplacementWarning && (
        <div className="workshop-diag-item warning" role="alert">
          <strong>REPLACEMENT IMPACT</strong>
          <span>{lastReplacementWarning}</span>
          <button
            type="button"
            className="sim-clear-selection-btn"
            onClick={onClearReplacementWarning}
          >
            Dismiss
          </button>
        </div>
      )}

      {validationReport.droneProfile && (() => {
        const dp = validationReport.droneProfile;
        const flightTimeText = dp.flightTime
          ? `${dp.flightTime.minMinutes.toFixed(1)}–${dp.flightTime.maxMinutes.toFixed(1)} min`
          : "N/A";
        const parityBadge =
          dp.parity.status === "ok"
            ? "Props OK (2 CW / 2 CCW)"
            : dp.parity.status === "mismatch"
              ? "Prop Parity Error"
              : `Props ${dp.propulsion.rotorCountWithProps}/4`;
        const becBadge = dp.electrical.becContentionDetected
          ? "BEC Contention"
          : "BEC OK";
        return (
          <div
            className="workshop-mount-target"
            data-testid="drone-readiness-summary"
            style={{
              marginTop: 8,
              padding: "8px 10px",
              borderRadius: 6,
              background: "rgba(15, 23, 42, 0.55)",
              border: "1px solid rgba(56, 189, 248, 0.35)",
              fontSize: 11,
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>DRONE FLIGHT READINESS</strong>
              <span style={{ opacity: 0.85, textTransform: "uppercase", fontSize: 10 }}>
                {dp.propulsion.flightClass}
              </span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px 8px" }}>
              <span>AUW: <strong>{(dp.mass.totalAuwKg * 1000).toFixed(0)} g</strong></span>
              <span>TWR: <strong>{dp.propulsion.thrustToWeightRatio.toFixed(2)}:1</strong></span>
              <span>Hover Thr: <strong>{dp.propulsion.estimatedHoverThrottlePct.toFixed(0)}%</strong></span>
              <span>Est. Hover: <strong>{flightTimeText}</strong></span>
              <span style={{ gridColumn: "1 / -1" }}>
                CoM–CoT Offset: <strong>{(dp.comCotOffset.horizontalM * 1000).toFixed(1)} mm</strong> ({dp.comCotOffset.pctOfWheelbase.toFixed(1)}%)
              </span>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 2 }}>
              <span
                className={`workshop-chip ${dp.parity.status === "ok" ? "active" : ""}`}
                style={{ fontSize: 10, padding: "1px 6px", cursor: "default" }}
              >
                {parityBadge}
              </span>
              <span
                className={`workshop-chip ${dp.electrical.becContentionDetected ? "" : "active"}`}
                style={{ fontSize: 10, padding: "1px 6px", cursor: "default" }}
              >
                {becBadge}
              </span>
            </div>
          </div>
        );
      })()}

      {isMultirotorFoundation(foundation) && onFlightTestComplete && (
        <MultirotorFlightTestPanel
          foundation={foundation}
          parts={parts}
          connections={connections}
          electricalConnections={electricalConnections}
          latestFlightTest={latestFlightTest}
          onFlightTestComplete={onFlightTestComplete}
          onExplainCrashAndFix={onExplainCrashAndFix}
        />
      )}

      <div className="workshop-subsystems-grid">
        {validationReport.subsystems.map((sub) => (
          <div
            key={sub.key}
            className={`workshop-subsystem-card ${sub.status}`}
            title={sub.summary}
          >
            <strong>{sub.label}</strong>
            <small>
              {sub.errorCount > 0
                ? `${sub.errorCount} err`
                : sub.warningCount > 0
                  ? `${sub.warningCount} warn`
                  : sub.unknownCount > 0
                    ? `${sub.unknownCount} unverified`
                    : "OK"}
            </small>
          </div>
        ))}
      </div>

      <div className="workshop-filter-chips" role="group" aria-label="Filter diagnostics severity">
        {(
          [
            { id: "all", label: `All (${validationReport.diagnostics.length})` },
            { id: "error", label: `Errors (${validationReport.errors.length})` },
            { id: "warning", label: `Warnings (${validationReport.warnings.length})` },
            { id: "info", label: `Info (${validationReport.infos.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`workshop-chip ${diagFilter === item.id ? "active" : ""}`}
            onClick={() => setDiagFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filteredDiagnostics.length === 0 ? (
        <p className="builder-intro">
          No diagnostics in this category. Assembly uses 3D OBB SAT checks and explicit interface provenance.
        </p>
      ) : (
        <div className="workshop-diag-list">
          {filteredDiagnostics.map((diag) => (
            <button
              key={diag.id}
              type="button"
              className={`workshop-diag-item ${diag.severity}`}
              onClick={() => {
                if (diag.partId) {
                  onInspectPart(diag.partId);
                }
              }}
            >
              <strong>
                {diag.title ?? diag.severity.toUpperCase()} ·{" "}
                {diag.severity.toUpperCase()}
                {diag.isUnknownAssumption ? " · UNVERIFIED" : ""}
              </strong>
              <span>{diag.message}</span>
              {diag.reason && diag.reason !== diag.message && (
                <small className="workshop-diag-meta">{diag.reason}</small>
              )}
              {diag.correctiveAction && (
                <small className="workshop-diag-action">
                  Fix: {diag.correctiveAction}
                </small>
              )}
            </button>
          ))}
        </div>
      )}

      {validationReport.electricalReport && (() => {
        const powerAnalysis = validationReport.electricalReport.powerAnalysis;
        const railsCount = powerAnalysis?.rails.length ?? 0;
        const consumerStates = powerAnalysis
          ? Object.values(powerAnalysis.consumerStates)
          : [];
        const energizedCount = consumerStates.filter(
          (state) => state.energized
        ).length;
        const unenergizedCount = consumerStates.filter(
          (state) => !state.energized
        ).length;
        const faultedCount = consumerStates.filter(
          (state) => state.hasPathFault
        ).length;
        const showPowerChain =
          railsCount > 0 ||
          consumerStates.length > 0 ||
          electricalConnectionCount > 0;

        return (
          <div className="workshop-mount-target" style={{ marginTop: 12 }}>
            <div className="section-label">
              ELECTRICAL ARCHITECTURE HEALTH ({electricalConnectionCount} CONNECTIONS)
            </div>
            <div
              className={`workshop-subsystem-card ${validationReport.electricalReport.healthStatus}`}
            >
              <strong>
                Electrical Subsystem: {validationReport.electricalReport.healthStatus.toUpperCase()}
              </strong>
              <small>
                {validationReport.electricalReport.errorCount} err ·{" "}
                {validationReport.electricalReport.warningCount} warn ·{" "}
                {validationReport.electricalReport.unknownCount} unverified specs
              </small>
            </div>
            {showPowerChain && (
              <div
                className="workshop-power-chain-summary"
                data-testid="power-chain-summary"
                style={{
                  marginTop: 6,
                  padding: "6px 8px",
                  borderRadius: 6,
                  background: "rgba(15, 23, 42, 0.55)",
                  border: "1px solid rgba(148, 163, 184, 0.2)",
                  fontSize: 11,
                  display: "flex",
                  flexDirection: "column",
                  gap: 2,
                }}
              >
                <strong>Power Chain Continuity</strong>
                <span>
                  {railsCount} active rail{railsCount === 1 ? "" : "s"} ·{" "}
                  {energizedCount} energized · {unenergizedCount} unenergized
                  {faultedCount > 0 ? ` · ${faultedCount} faulted` : ""}
                </span>
              </div>
            )}
            <button
              type="button"
              className="top-button"
              style={{ width: "100%", marginTop: 6 }}
              onClick={onOpenElectricalWorkspace}
            >
              ⚡ Open Electrical Wiring Workspace
            </button>
            {validationReport.electricalReport.diagnostics.length > 0 && (
              <div className="workshop-diag-list" style={{ marginTop: 6 }}>
                {validationReport.electricalReport.diagnostics.map((eDiag) => (
                  <button
                    key={eDiag.id}
                    type="button"
                    className={`workshop-diag-item ${
                      eDiag.severity === "unknown" ? "info" : eDiag.severity
                    }`}
                    onClick={() => {
                      onFocusElectricalDiagnostic(eDiag);
                      if (eDiag.connectionId) {
                        onOpenElectricalWorkspace();
                      } else if (eDiag.partId) {
                        onOpenPartInspector();
                      }
                    }}
                  >
                    <strong>
                      [ELECTRICAL] {eDiag.title} · {eDiag.severity.toUpperCase()}
                    </strong>
                    <span>{eDiag.reason}</span>
                    {eDiag.correctiveAction && (
                      <small className="workshop-diag-action">
                        Fix: {eDiag.correctiveAction}
                      </small>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
