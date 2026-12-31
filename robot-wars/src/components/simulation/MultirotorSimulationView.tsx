import { useMemo, useState } from "react";
import { MultirotorFlightTestPanel } from "../workshop/MultirotorFlightTestPanel";
import {
  MultirotorReplayViewport,
  type ReplaySpeed,
} from "./MultirotorReplayViewport";
import {
  buildAutoWireQuadXPlan,
  evaluateDroneWiringSummary,
} from "../../features/electrical/logic/droneWiringBench";
import { computeAssemblyActionFingerprint } from "../../features/engineering-actions/domain/stateFingerprint";
import {
  evaluateMultirotorLaunchReadiness,
  type MultirotorSlotStatus,
} from "../../features/robot-builder/logic/multirotorReadiness";
import { runMultirotorHoverTest, type MultirotorHoverTestSummary } from "../../features/simulation/simulationApi";
import { useRobotStore } from "../../store/robotStore";

export interface MultirotorSimulationViewProps {
  readonly onExitSimulation: () => void;
  readonly latestFlightTest?: MultirotorHoverTestSummary | null;
  readonly onFlightTestComplete?: (result: MultirotorHoverTestSummary) => void;
}

const SLOT_COLORS: Readonly<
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

export function MultirotorSimulationView({
  onExitSimulation,
  latestFlightTest: externalFlightTest,
  onFlightTestComplete: externalOnFlightTestComplete,
}: MultirotorSimulationViewProps) {
  const parts = useRobotStore((state) => state.parts);
  const connections = useRobotStore((state) => state.connections);
  const foundation = useRobotStore((state) => state.foundation);
  const electricalConnections = useRobotStore(
    (state) => state.electricalConnections
  );
  const addElectricalConnection = useRobotStore(
    (state) => state.addElectricalConnection
  );
  const [internalFlightTest, setInternalFlightTest] =
    useState<MultirotorHoverTestSummary | null>(null);
  const [playbackTimeS, setPlaybackTimeS] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<ReplaySpeed>(1);

  const currentBuildFingerprint = useMemo(
    () =>
      computeAssemblyActionFingerprint({
        parts,
        connections,
        electricalConnections,
        foundation,
        drivetrain: null,
        visualProgram: null,
      }),
    [parts, connections, electricalConnections, foundation]
  );

  const activeFlightTest =
    externalFlightTest !== undefined ? externalFlightTest : internalFlightTest;
  const handleFlightTestComplete = (result: MultirotorHoverTestSummary) => {
    const stamped: MultirotorHoverTestSummary = {
      ...result,
      buildFingerprint: result.buildFingerprint ?? currentBuildFingerprint,
    };
    setInternalFlightTest(stamped);
    setPlaybackTimeS(0);
    setIsPlaying(stamped.samples.length > 1);
    externalOnFlightTestComplete?.(stamped);
  };

  const readiness = useMemo(
    () =>
      evaluateMultirotorLaunchReadiness({
        foundation,
        parts,
        connections,
        electricalConnections,
      }),
    [foundation, parts, connections, electricalConnections]
  );

  const wiringSummary = useMemo(
    () =>
      evaluateDroneWiringSummary({
        foundation,
        parts,
        electricalConnections,
      }),
    [foundation, parts, electricalConnections]
  );

  const unwiredCornerLabels =
    wiringSummary?.corners
      .filter((c) => c.motorPart && c.phaseStatus === "unwired")
      .map((c) => c.slotId.toUpperCase()) ?? [];
  const missingBatteryFeed = Boolean(
    wiringSummary?.batteryPart && !wiringSummary.batteryConnection
  );
  const hasWiringAlert = unwiredCornerLabels.length > 0 || missingBatteryFeed;

  const handleAutoWireFromSim = () => {
    const plan = buildAutoWireQuadXPlan({
      foundation,
      parts,
      existingConnections: electricalConnections,
      phaseTermination: "solder",
    });
    for (const conn of plan) {
      addElectricalConnection(conn);
    }
  };

  // Hard blocker only for truly empty/unbuildable frames (0 motors or no foundation).
  if (!readiness.canLaunch) {
    return (
      <div
        className="workshop simulation-shell"
        data-testid="multirotor-simulation-blocked"
      >
        <header className="topbar">
          <div className="brand">
            <div className="brand-icon">R</div>
            <div>
              <div className="brand-name">ROBOT WARS</div>
              <div className="brand-subtitle">MULTIROTOR FLIGHT SIMULATION</div>
            </div>
          </div>

          <div className="project-name">
            <span className="status-dot status-dot-error" />
            Flight Simulation Initialization Failed
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="primary-button"
              onClick={onExitSimulation}
            >
              Return to Engineering Workshop
            </button>
          </div>
        </header>

        <div className="simulation-error-screen" role="alert">
          <div className="simulation-error-card">
            <div className="section-label">MULTIROTOR LAUNCH READINESS</div>
            <h2>Unable to Initialize Multirotor Simulation</h2>
            <p>
              Mount a Quad-X frame and at least one motor in the Workshop before
              launching the 6-DoF hover and fault test simulation.
            </p>
            <ul className="simulation-error-list">
              {readiness.blockers.map((blocker) => (
                <li key={blocker}>{blocker}</li>
              ))}
            </ul>
            <button
              type="button"
              className="primary-button"
              onClick={onExitSimulation}
            >
              Return to Engineering Workshop
            </button>
          </div>
        </div>
      </div>
    );
  }

  const dp = readiness.droneProfile;
  const flightTimeText = dp?.flightTime
    ? `${dp.flightTime.minMinutes.toFixed(1)}–${dp.flightTime.maxMinutes.toFixed(1)} min`
    : "N/A";

  const handleRunDiagnosticHover = () => {
    const result = runMultirotorHoverTest({
      foundation,
      parts,
      connections,
      electricalConnections,
      targetAltitudeM: 1.5,
      durationS: 4,
      pidPreset: "default",
      faultPreset: "none",
    });
    if (result) {
      handleFlightTestComplete(result);
    }
  };

  return (
    <div
      className="workshop simulation-shell"
      data-testid="multirotor-simulation-view"
    >
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">R</div>
          <div>
            <div className="brand-name">ROBOT WARS</div>
            <div className="brand-subtitle">MULTIROTOR FLIGHT TEST</div>
          </div>
        </div>

        <div className="project-name">
          <span
            className={`status-dot ${
              readiness.status === "ready" ? "" : "status-dot-paused"
            }`}
          />
          {readiness.status === "ready"
            ? "QUAD-X FLIGHT TEST · READY"
            : "QUAD-X FLIGHT TEST · WARNINGS"}
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="primary-button"
            data-testid="multirotor-return-workshop-btn"
            onClick={onExitSimulation}
          >
            ← Return to Engineering Workshop
          </button>
        </div>
      </header>

      <main
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "24px",
          display: "flex",
          justifyContent: "center",
          background:
            "radial-gradient(circle at top, rgba(56, 189, 248, 0.08), transparent 55%), #020617",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 1080,
            display: "grid",
            gridTemplateColumns: "minmax(320px, 1.15fr) minmax(320px, 1fr)",
            gap: 20,
            alignItems: "start",
          }}
        >
          {/* Left column: Readiness, warnings, Quad-X mixer mapping & physics stats */}
          <section
            style={{
              background: "rgba(15, 23, 42, 0.82)",
              border: "1px solid rgba(148, 163, 184, 0.22)",
              borderRadius: 10,
              padding: 18,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <div>
              <div className="section-label">6-DOF QUAD-X FLIGHT SIMULATION</div>
              <h2 style={{ margin: "4px 0 6px", fontSize: 18 }}>
                Multirotor Hover &amp; Fault Test
              </h2>
              <p className="builder-intro" style={{ margin: 0 }}>
                Runs the deterministic 6-DoF rigid-body quadcopter plant with
                pilot-perspective Betaflight Quad-X mixing (+X Forward · +Y Up ·
                +Z Right). Builds with warnings can still launch so you can
                observe crashes and diagnose faults.
              </p>
            </div>

            <div
              className={`drivetrain-status ${
                readiness.status === "ready" ? "valid" : "warning"
              }`}
              role="status"
              data-testid="multirotor-sim-readiness-status"
            >
              {readiness.statusLabel}
            </div>

            {activeFlightTest &&
              foundation &&
              activeFlightTest.samples.length > 0 && (
                <MultirotorReplayViewport
                  foundation={foundation}
                  parts={parts}
                  electricalConnections={electricalConnections}
                  flightTest={activeFlightTest}
                  playbackTimeS={playbackTimeS}
                  isPlaying={isPlaying}
                  playbackSpeed={playbackSpeed}
                  onTimeChange={(t) => {
                    setPlaybackTimeS(t);
                    const lastT =
                      activeFlightTest.samples[activeFlightTest.samples.length - 1].tS;
                    if (t >= lastT) setIsPlaying(false);
                  }}
                  onTogglePlay={() => {
                    const lastT =
                      activeFlightTest.samples[activeFlightTest.samples.length - 1].tS;
                    if (!isPlaying && playbackTimeS >= lastT - 1e-4) {
                      setPlaybackTimeS(0);
                    }
                    setIsPlaying((prev) => !prev);
                  }}
                  onRestart={() => {
                    setPlaybackTimeS(0);
                    setIsPlaying(true);
                  }}
                  onSpeedChange={setPlaybackSpeed}
                />
              )}

            {hasWiringAlert && (
              <div
                role="alert"
                data-testid="multirotor-sim-wiring-alert"
                style={{
                  padding: "10px 12px",
                  borderRadius: 8,
                  background: "rgba(185, 28, 28, 0.2)",
                  border: "1px solid rgba(239, 68, 68, 0.5)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  fontSize: 12,
                }}
              >
                <strong style={{ color: "#fca5a5", fontSize: 11 }}>
                  WIRING INCOMPLETE — AFFECTS FLIGHT TEST
                </strong>
                <span style={{ color: "#fecaca" }}>
                  {missingBatteryFeed
                    ? "Battery XT60 feed is unplugged (drone will have no power). "
                    : ""}
                  {unwiredCornerLabels.length > 0
                    ? `Unwired motors detected (${unwiredCornerLabels.join(", ")} produce 0 thrust). `
                    : ""}
                  You can still run the hover test to watch it fail, or auto-wire cleanly now.
                </span>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="primary-button"
                    data-testid="sim-auto-wire-btn"
                    style={{ fontSize: 11, padding: "4px 10px" }}
                    onClick={handleAutoWireFromSim}
                  >
                    Auto-Wire &amp; Solder All (Quad-X)
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    style={{ fontSize: 11, padding: "4px 10px" }}
                    onClick={onExitSimulation}
                  >
                    Return to Wiring Bench
                  </button>
                </div>
              </div>
            )}

            {readiness.warnings.length > 0 && (
              <div
                role="note"
                data-testid="multirotor-sim-warnings"
                style={{
                  padding: "10px 12px",
                  borderRadius: 8,
                  background: "rgba(133, 77, 14, 0.2)",
                  border: "1px solid rgba(234, 179, 8, 0.45)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  fontSize: 12,
                }}
              >
                <strong style={{ color: "#fde047", fontSize: 11 }}>
                  BUILD WARNINGS — FAULT SIMULATION UNLOCKED
                </strong>
                <ul style={{ margin: 0, paddingLeft: 18, color: "#fef08a" }}>
                  {readiness.warnings.map((w) => (
                    <li key={w} style={{ marginBottom: 3 }}>
                      {w}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="secondary-button"
                  data-testid="run-diagnostic-fault-test-btn"
                  style={{ alignSelf: "flex-start", marginTop: 4 }}
                  onClick={handleRunDiagnosticHover}
                >
                  Run Fault Hover Test Now
                </button>
              </div>
            )}

            <div>
              <div className="section-label">
                BETAFLIGHT QUAD-X MAPPING (M1–M4)
              </div>
              <table
                aria-label="Quad-X motor and propeller readiness mapping"
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 12,
                  background: "rgba(2, 6, 23, 0.55)",
                  border: "1px solid rgba(148, 163, 184, 0.2)",
                  borderRadius: 6,
                  overflow: "hidden",
                }}
              >
                <thead>
                  <tr
                    style={{
                      background: "rgba(30, 41, 59, 0.85)",
                      textAlign: "left",
                      fontSize: 11,
                      color: "#94a3b8",
                    }}
                  >
                    <th style={{ padding: "6px 8px" }}>Slot</th>
                    <th style={{ padding: "6px 8px" }}>Motor</th>
                    <th style={{ padding: "6px 8px" }}>Prop</th>
                    <th style={{ padding: "6px 8px" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {readiness.slots.map((slot) => {
                    const color = SLOT_COLORS[slot.status];
                    return (
                      <tr
                        key={slot.id}
                        style={{
                          borderTop: "1px solid rgba(148, 163, 184, 0.14)",
                        }}
                      >
                        <td style={{ padding: "6px 8px", whiteSpace: "nowrap" }}>
                          <strong>
                            {slot.label} ({slot.cornerCode}{" "}
                            {slot.expectedSpin.toUpperCase()})
                          </strong>
                        </td>
                        <td style={{ padding: "6px 8px" }}>
                          {slot.motorName ?? "Not mounted"}
                        </td>
                        <td style={{ padding: "6px 8px" }}>
                          {slot.propName ?? "None"}
                        </td>
                        <td style={{ padding: "6px 8px", whiteSpace: "nowrap" }}>
                          <span
                            style={{
                              display: "inline-block",
                              fontSize: 10,
                              fontWeight: 600,
                              padding: "1px 6px",
                              borderRadius: 4,
                              background: color.bg,
                              color: color.color,
                              border: `1px solid ${color.border}`,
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
            </div>

            {dp && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 8,
                  background: "rgba(2, 6, 23, 0.55)",
                  border: "1px solid rgba(56, 189, 248, 0.25)",
                  fontSize: 12,
                }}
              >
                <div className="section-label">ASSEMBLY FLIGHT METRICS</div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "6px 14px",
                  }}
                >
                  <span>
                    AUW: <strong>{(dp.mass.totalAuwKg * 1000).toFixed(0)} g</strong>
                  </span>
                  <span>
                    TWR:{" "}
                    <strong>
                      {dp.propulsion.thrustToWeightRatio.toFixed(2)}:1
                    </strong>
                  </span>
                  <span>
                    Hover Thr:{" "}
                    <strong>
                      {dp.propulsion.estimatedHoverThrottlePct.toFixed(0)}%
                    </strong>
                  </span>
                  <span>
                    Est. Hover: <strong>{flightTimeText}</strong>
                  </span>
                  <span>
                    CoM–CoT:{" "}
                    <strong>
                      {(dp.comCotOffset.horizontalM * 1000).toFixed(1)} mm
                    </strong>{" "}
                    ({dp.comCotOffset.pctOfWheelbase.toFixed(1)}%)
                  </span>
                  <span>
                    Flight Class:{" "}
                    <strong style={{ textTransform: "uppercase" }}>
                      {dp.propulsion.flightClass}
                    </strong>
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              className="stage-back-button"
              onClick={onExitSimulation}
            >
              ← Return to Engineering Workshop
            </button>
          </section>

          {/* Right column: Reusable MultirotorFlightTestPanel */}
          <section
            style={{
              background: "rgba(15, 23, 42, 0.82)",
              border: "1px solid rgba(56, 189, 248, 0.3)",
              borderRadius: 10,
              padding: 18,
            }}
          >
            <div className="section-label">INTERACTIVE HOVER &amp; FAULT BENCH</div>
            <p className="builder-intro" style={{ marginBottom: 4 }}>
              Adjust target altitude, duration, PID preset, or inject faults
              (e.g. Swap M1 Prop CW, Offset FC 90°, Heavy Sag) and inspect the
              resulting telemetry and failure codes.
            </p>
            <MultirotorFlightTestPanel
              foundation={foundation}
              parts={parts}
              connections={connections}
              electricalConnections={electricalConnections}
              latestFlightTest={activeFlightTest}
              playbackTimeS={playbackTimeS}
              onFlightTestComplete={handleFlightTestComplete}
            />
          </section>
        </div>
      </main>
    </div>
  );
}
