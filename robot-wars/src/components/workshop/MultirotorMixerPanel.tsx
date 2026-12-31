import type { MultirotorLaunchReadiness, MultirotorSlotStatus } from "../../features/robot-builder/logic/multirotorReadiness";

export interface MultirotorMixerPanelProps {
  readonly readiness: MultirotorLaunchReadiness;
  readonly onAutoMatchMultirotor?: () => void;
  readonly onOpenValidation?: () => void;
  readonly onLaunchSimulation?: () => void;
  readonly onFinishBuild: () => void;
  readonly onBackToWheels: () => void;
}

const SLOT_BADGE_STYLES: Readonly<
  Record<MultirotorSlotStatus, { bg: string; color: string; border: string }>
> = {
  matched: {
    bg: "rgba(34, 197, 94, 0.16)",
    color: "#86efac",
    border: "rgba(34, 197, 94, 0.45)",
  },
  "spin-mismatch": {
    bg: "rgba(239, 68, 68, 0.18)",
    color: "#fca5a5",
    border: "rgba(239, 68, 68, 0.55)",
  },
  "missing-prop": {
    bg: "rgba(234, 179, 8, 0.16)",
    color: "#fde047",
    border: "rgba(234, 179, 8, 0.5)",
  },
  "missing-motor": {
    bg: "rgba(148, 163, 184, 0.14)",
    color: "#cbd5e1",
    border: "rgba(148, 163, 184, 0.35)",
  },
};

export function MultirotorMixerPanel({
  readiness,
  onAutoMatchMultirotor,
  onOpenValidation,
  onLaunchSimulation,
  onFinishBuild,
  onBackToWheels,
}: MultirotorMixerPanelProps) {
  const needsAttention =
    !readiness.isFullyAssigned ||
    readiness.slots.some((s) => s.status !== "matched");

  return (
    <div
      data-testid="multirotor-mixer-panel"
      style={{ display: "flex", flexDirection: "column", gap: 10 }}
    >
      <div>
        <div className="section-label">Multirotor Motor &amp; Mixer (Quad-X)</div>
        <p className="builder-intro" style={{ marginBottom: 4 }}>
          Pilot-perspective Betaflight Quad-X mapping (+X Forward · +Y Up · +Z Right).
          Diagonal pairs share spin parity for net-zero hover yaw torque.
        </p>
      </div>

      <table
        aria-label="Betaflight Quad-X M1 to M4 motor and propeller mapping"
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 11,
          background: "rgba(15, 23, 42, 0.55)",
          border: "1px solid rgba(148, 163, 184, 0.25)",
          borderRadius: 6,
          overflow: "hidden",
        }}
      >
        <thead>
          <tr
            style={{
              background: "rgba(30, 41, 59, 0.85)",
              textAlign: "left",
              fontSize: 10,
              color: "#94a3b8",
            }}
          >
            <th style={{ padding: "5px 6px" }}>Slot</th>
            <th style={{ padding: "5px 6px" }}>Motor</th>
            <th style={{ padding: "5px 6px" }}>Prop</th>
            <th style={{ padding: "5px 6px" }}>Status</th>
          </tr>
        </thead>
        <tbody>
          {readiness.slots.map((slot) => {
            const style = SLOT_BADGE_STYLES[slot.status];
            return (
              <tr
                key={slot.id}
                data-mixer-slot={slot.id}
                data-slot-status={slot.status}
                style={{
                  borderTop: "1px solid rgba(148, 163, 184, 0.16)",
                  verticalAlign: "top",
                }}
              >
                <td style={{ padding: "6px 6px", whiteSpace: "nowrap" }}>
                  <strong>
                    {slot.label} ({slot.cornerCode} {slot.expectedSpin.toUpperCase()})
                  </strong>
                </td>
                <td style={{ padding: "6px 6px", opacity: slot.motorName ? 0.95 : 0.5 }}>
                  {slot.motorName ?? "Not mounted"}
                </td>
                <td style={{ padding: "6px 6px", opacity: slot.propName ? 0.95 : 0.5 }}>
                  {slot.propName ?? "None"}
                </td>
                <td style={{ padding: "6px 6px", whiteSpace: "nowrap" }}>
                  <span
                    style={{
                      display: "inline-block",
                      fontSize: 10,
                      fontWeight: 600,
                      padding: "1px 6px",
                      borderRadius: 4,
                      background: style.bg,
                      color: style.color,
                      border: `1px solid ${style.border}`,
                    }}
                  >
                    {slot.badgeText}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {needsAttention && (onAutoMatchMultirotor || onOpenValidation) && (
        <div
          style={{
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
          }}
        >
          {onAutoMatchMultirotor && (
            <button
              type="button"
              className="secondary-button"
              data-testid="auto-match-quad-x-btn"
              style={{ flex: 1, minWidth: 140 }}
              onClick={onAutoMatchMultirotor}
            >
              Auto-match M1-M4
            </button>
          )}
          {onOpenValidation && (
            <button
              type="button"
              className="top-button"
              data-testid="jump-to-validation-btn"
              style={{ flex: 1, minWidth: 120 }}
              onClick={onOpenValidation}
            >
              Jump to Validation
            </button>
          )}
        </div>
      )}

      {!needsAttention && onOpenValidation && (
        <button
          type="button"
          className="top-button"
          data-testid="jump-to-validation-btn"
          style={{ width: "100%" }}
          onClick={onOpenValidation}
        >
          Review Validation &amp; Flight Readiness
        </button>
      )}

      <div
        className={`drivetrain-status ${
          readiness.status === "ready"
            ? "valid"
            : readiness.status === "warning"
              ? "warning"
              : "invalid"
        }`}
        data-testid="multirotor-readiness-badge"
        role="status"
      >
        {readiness.statusLabel}
      </div>

      {readiness.blockers.length > 0 && (
        <ul className="drivetrain-errors" role="alert">
          {readiness.blockers.map((blocker) => (
            <li key={blocker}>{blocker}</li>
          ))}
        </ul>
      )}

      {readiness.warnings.length > 0 && (
        <div
          role="note"
          data-testid="multirotor-nonblocking-warnings"
          style={{
            padding: "6px 8px",
            borderRadius: 6,
            background: "rgba(133, 77, 14, 0.2)",
            border: "1px solid rgba(234, 179, 8, 0.4)",
            fontSize: 11,
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <strong style={{ color: "#fde047", fontSize: 10 }}>
            NON-BLOCKING WARNINGS (You can still complete build &amp; run fault tests)
          </strong>
          {readiness.warnings.slice(0, 4).map((warning) => (
            <span key={warning} style={{ color: "#fef08a", opacity: 0.9 }}>
              • {warning}
            </span>
          ))}
          {readiness.warnings.length > 4 && (
            <span style={{ color: "#fde047", opacity: 0.85, fontSize: 10 }}>
              + {readiness.warnings.length - 4} more in Validation
            </span>
          )}
        </div>
      )}

      {onLaunchSimulation && (
        <button
          type="button"
          className="secondary-button"
          data-testid="launch-multirotor-sim-btn"
          disabled={!readiness.canLaunch}
          onClick={onLaunchSimulation}
        >
          Launch Flight Test Simulation
        </button>
      )}

      <button
        type="button"
        className="primary-button foundation-confirm"
        disabled={!readiness.canLaunch}
        onClick={onFinishBuild}
      >
        Complete Build
      </button>
      <button
        type="button"
        className="stage-back-button"
        onClick={onBackToWheels}
      >
        ← Back to Propellers &amp; Wheels
      </button>
    </div>
  );
}
