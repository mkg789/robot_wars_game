import { useMemo, useState } from "react";
import type { ElectricalConnection } from "../../features/electrical/types/electrical.types";
import { computeAssemblyActionFingerprint } from "../../features/engineering-actions/domain/stateFingerprint";
import { isMultirotorFoundation } from "../../features/robot-builder/logic/multirotorFrame";
import type {
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";
import {
  MULTIROTOR_FAULT_PRESETS,
  runMultirotorHoverTest,
  type MultirotorFaultPresetId,
  type MultirotorHoverTestSummary,
  type MultirotorManeuverId,
  type MultirotorPidPresetId,
} from "../../features/simulation/simulationApi";

export interface MultirotorFlightTestPanelProps {
  readonly foundation: FoundationConfig | null;
  readonly parts: readonly RobotPart[];
  readonly connections?: readonly RobotConnection[];
  readonly electricalConnections?: readonly ElectricalConnection[];
  readonly latestFlightTest: MultirotorHoverTestSummary | null;
  readonly playbackTimeS?: number | null;
  readonly onFlightTestComplete: (result: MultirotorHoverTestSummary) => void;
  readonly onExplainCrashAndFix?: (result: MultirotorHoverTestSummary) => void;
}

const OUTCOME_LABELS: Readonly<
  Record<MultirotorHoverTestSummary["outcome"], { label: string; color: string }>
> = {
  "stable-hover": { label: "STABLE HOVER", color: "#22c55e" },
  "degraded-hover": { label: "DEGRADED HOVER", color: "#eab308" },
  crashed: { label: "CRASHED", color: "#ef4444" },
  "no-liftoff": { label: "NO LIFTOFF", color: "#f97316" },
};

function buildSparklinePoints(
  values: readonly number[],
  width: number,
  height: number,
  minVal: number,
  maxVal: number
): string {
  if (values.length === 0) return "";
  const span = Math.max(1e-4, maxVal - minVal);
  const stepX = values.length > 1 ? width / (values.length - 1) : 0;
  return values
    .map((v, i) => {
      const x = i * stepX;
      const y = height - ((v - minVal) / span) * (height - 4) - 2;
      return `${x.toFixed(1)},${Math.max(1, Math.min(height - 1, y)).toFixed(1)}`;
    })
    .join(" ");
}

export function MultirotorFlightTestPanel({
  foundation,
  parts,
  connections = [],
  electricalConnections = [],
  latestFlightTest,
  playbackTimeS = null,
  onFlightTestComplete,
  onExplainCrashAndFix,
}: MultirotorFlightTestPanelProps) {
  const [targetAltitudeM, setTargetAltitudeM] = useState(1.5);
  const [durationS, setDurationS] = useState(4);
  const [pidPreset, setPidPreset] = useState<MultirotorPidPresetId>("default");
  const [faultPreset, setFaultPreset] = useState<MultirotorFaultPresetId>("none");
  const [maneuver, setManeuver] = useState<MultirotorManeuverId>("hover");
  const [windXMps, setWindXMps] = useState(0);
  const [windZMps, setWindZMps] = useState(0);
  const [gustStrengthMps, setGustStrengthMps] = useState(0);
  const [initialSocPct, setInitialSocPct] = useState(100);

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

  if (!isMultirotorFoundation(foundation)) {
    return null;
  }

  const handleRunTest = () => {
    const result = runMultirotorHoverTest({
      foundation,
      parts,
      connections,
      electricalConnections,
      targetAltitudeM,
      durationS,
      pidPreset,
      faultPreset,
      maneuver,
      windVectorMps:
        Math.abs(windXMps) > 1e-6 || Math.abs(windZMps) > 1e-6
          ? [windXMps, windZMps]
          : undefined,
      gustStrengthMps: gustStrengthMps > 0 ? gustStrengthMps : undefined,
      initialSocPct: initialSocPct < 100 ? initialSocPct : undefined,
    });
    if (result) {
      onFlightTestComplete({
        ...result,
        buildFingerprint: currentBuildFingerprint,
      });
    }
  };

  const result = latestFlightTest;
  const isOutdated = Boolean(
    result?.buildFingerprint &&
      result.buildFingerprint !== currentBuildFingerprint
  );
  const maxSampleT =
    result && result.samples.length > 0
      ? result.samples[result.samples.length - 1].tS
      : 1;
  const sparkWidth = 220;
  const sparkHeight = 52;
  const altValues = result ? result.samples.map((s) => s.yM) : [];
  const rollValues = result ? result.samples.map((s) => s.rollDeg) : [];
  const altMax = Math.max(
    result?.targetAltitudeM ?? 1.5,
    ...altValues,
    0.5
  ) * 1.15;
  const rollAbsMax = Math.max(15, ...rollValues.map((v) => Math.abs(v)));
  const targetY =
    result && altMax > 0
      ? sparkHeight - (result.targetAltitudeM / altMax) * (sparkHeight - 4) - 2
      : sparkHeight / 2;

  return (
    <div
      className="workshop-mount-target"
      data-testid="multirotor-flight-test-panel"
      style={{
        marginTop: 10,
        padding: "8px 10px",
        borderRadius: 6,
        background: "rgba(15, 23, 42, 0.58)",
        border: "1px solid rgba(56, 189, 248, 0.35)",
        fontSize: 11,
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      <div className="section-label" style={{ marginBottom: 0 }}>
        6-DoF HOVER FLIGHT TEST
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ opacity: 0.8, fontSize: 10 }}>Target Alt (m)</span>
          <input
            type="number"
            min={0.3}
            max={5}
            step={0.1}
            value={targetAltitudeM}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) setTargetAltitudeM(v);
            }}
            style={{
              background: "rgba(15, 23, 42, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.35)",
              borderRadius: 4,
              padding: "3px 6px",
              fontSize: 11,
            }}
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ opacity: 0.8, fontSize: 10 }}>Duration (s)</span>
          <input
            type="number"
            min={1}
            max={12}
            step={0.5}
            value={durationS}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) setDurationS(v);
            }}
            style={{
              background: "rgba(15, 23, 42, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.35)",
              borderRadius: 4,
              padding: "3px 6px",
              fontSize: 11,
            }}
          />
        </label>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ opacity: 0.8, fontSize: 10 }}>PID Preset</span>
          <select
            aria-label="Flight test PID preset"
            value={pidPreset}
            onChange={(e) => setPidPreset(e.target.value as MultirotorPidPresetId)}
            style={{
              background: "rgba(15, 23, 42, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.35)",
              borderRadius: 4,
              padding: "3px 6px",
              fontSize: 11,
            }}
          >
            <option value="calm">Calm</option>
            <option value="default">Default</option>
            <option value="aggressive">Aggressive</option>
          </select>
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ opacity: 0.8, fontSize: 10 }}>Fault Test</span>
          <select
            aria-label="Flight test fault selector"
            value={faultPreset}
            onChange={(e) => setFaultPreset(e.target.value as MultirotorFaultPresetId)}
            style={{
              background: "rgba(15, 23, 42, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.35)",
              borderRadius: 4,
              padding: "3px 6px",
              fontSize: 11,
            }}
          >
            {(Object.keys(MULTIROTOR_FAULT_PRESETS) as MultirotorFaultPresetId[]).map(
              (key) => (
                <option key={key} value={key}>
                  {MULTIROTOR_FAULT_PRESETS[key].label}
                </option>
              )
            )}
          </select>
        </label>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ opacity: 0.8, fontSize: 10 }}>Maneuver</span>
          <select
            aria-label="Flight test maneuver"
            value={maneuver}
            onChange={(e) => setManeuver(e.target.value as MultirotorManeuverId)}
            style={{
              background: "rgba(15, 23, 42, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.35)",
              borderRadius: 4,
              padding: "3px 6px",
              fontSize: 11,
            }}
          >
            <option value="hover">Hover Hold</option>
            <option value="step-pitch-fwd">Step Pitch Forward</option>
            <option value="step-roll-right">Step Roll Right</option>
            <option value="yaw-90">Yaw +90° Step</option>
          </select>
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ opacity: 0.8, fontSize: 10 }}>Initial SoC (%)</span>
          <input
            type="number"
            aria-label="Initial battery state of charge"
            min={10}
            max={100}
            step={5}
            value={initialSocPct}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) setInitialSocPct(Math.max(10, Math.min(100, v)));
            }}
            style={{
              background: "rgba(15, 23, 42, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.35)",
              borderRadius: 4,
              padding: "3px 6px",
              fontSize: 11,
            }}
          />
        </label>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ opacity: 0.8, fontSize: 10 }}>Wind X (m/s)</span>
          <input
            type="number"
            aria-label="Wind X m/s"
            min={-12}
            max={12}
            step={0.5}
            value={windXMps}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) setWindXMps(v);
            }}
            style={{
              background: "rgba(15, 23, 42, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.35)",
              borderRadius: 4,
              padding: "3px 5px",
              fontSize: 11,
            }}
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ opacity: 0.8, fontSize: 10 }}>Wind Z (m/s)</span>
          <input
            type="number"
            aria-label="Wind Z m/s"
            min={-12}
            max={12}
            step={0.5}
            value={windZMps}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) setWindZMps(v);
            }}
            style={{
              background: "rgba(15, 23, 42, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.35)",
              borderRadius: 4,
              padding: "3px 5px",
              fontSize: 11,
            }}
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ opacity: 0.8, fontSize: 10 }}>Gust (m/s)</span>
          <input
            type="number"
            aria-label="Wind gust strength m/s"
            min={0}
            max={8}
            step={0.5}
            value={gustStrengthMps}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) setGustStrengthMps(Math.max(0, v));
            }}
            style={{
              background: "rgba(15, 23, 42, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.35)",
              borderRadius: 4,
              padding: "3px 5px",
              fontSize: 11,
            }}
          />
        </label>
      </div>

      <button
        type="button"
        className="primary-button"
        data-testid="run-hover-test-btn"
        style={{ width: "100%", padding: "5px 8px", fontSize: 11 }}
        onClick={handleRunTest}
      >
        Run Hover Test
      </button>

      {result && (() => {
        const badge = OUTCOME_LABELS[result.outcome];
        return (
          <div
            data-testid="flight-test-readout"
            data-outcome={result.outcome}
            style={{ display: "flex", flexDirection: "column", gap: 5, marginTop: 2 }}
          >
            {isOutdated && (
              <div
                role="status"
                data-testid="flight-test-stale-badge"
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  padding: "3px 6px",
                  borderRadius: 4,
                  background: "rgba(245, 158, 11, 0.16)",
                  color: "#fcd34d",
                  border: "1px solid rgba(245, 158, 11, 0.45)",
                }}
              >
                Outdated — build changed since this test; re-run hover test
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span
                style={{
                  fontWeight: 700,
                  fontSize: 10,
                  padding: "2px 6px",
                  borderRadius: 4,
                  background: `${badge.color}22`,
                  color: badge.color,
                  border: `1px solid ${badge.color}88`,
                }}
              >
                {badge.label}
              </span>
              <span style={{ opacity: 0.8, fontSize: 10 }}>
                Alt: {result.finalAltitudeM.toFixed(2)} / {result.targetAltitudeM.toFixed(1)} m
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px 8px" }}>
              <span>Peak Tilt: <strong>{result.peakTiltDeg.toFixed(1)}°</strong></span>
              <span>Yaw Rate: <strong>{result.peakYawRateDegS.toFixed(1)}°/s</strong></span>
              <span>Min Pack V: <strong>{result.minPackVoltageV.toFixed(2)} V</strong></span>
              <span>Max Motor: <strong>{result.maxMotorThrottlePct.toFixed(0)}%</strong></span>
            </div>

            <svg
              width="100%"
              height={sparkHeight}
              viewBox={`0 0 ${sparkWidth} ${sparkHeight}`}
              preserveAspectRatio="none"
              role="img"
              aria-label="Altitude and roll telemetry sparkline"
              style={{
                background: "rgba(2, 6, 23, 0.7)",
                borderRadius: 4,
                border: "1px solid rgba(148, 163, 184, 0.2)",
              }}
            >
              <line
                x1={0}
                y1={targetY}
                x2={sparkWidth}
                y2={targetY}
                stroke="rgba(56, 189, 248, 0.35)"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              <polyline
                fill="none"
                stroke="#38bdf8"
                strokeWidth={1.6}
                points={buildSparklinePoints(altValues, sparkWidth, sparkHeight, 0, altMax)}
              />
              <polyline
                fill="none"
                stroke="#f59e0b"
                strokeWidth={1.1}
                points={buildSparklinePoints(
                  rollValues,
                  sparkWidth,
                  sparkHeight,
                  -rollAbsMax,
                  rollAbsMax
                )}
              />
              {playbackTimeS !== null && maxSampleT > 0 && (
                <line
                  x1={Math.max(0, Math.min(sparkWidth, (playbackTimeS / maxSampleT) * sparkWidth))}
                  y1={0}
                  x2={Math.max(0, Math.min(sparkWidth, (playbackTimeS / maxSampleT) * sparkWidth))}
                  y2={sparkHeight}
                  stroke="#e2e8f0"
                  strokeWidth={1.2}
                />
              )}
            </svg>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, opacity: 0.7 }}>
              <span style={{ color: "#38bdf8" }}>— Altitude (m)</span>
              <span style={{ color: "#f59e0b" }}>— Roll (°)</span>
            </div>

            {result.sensorNotes && result.sensorNotes.length > 0 && (
              <div
                style={{
                  fontSize: 10,
                  color: "#cbd5e1",
                  opacity: 0.85,
                  lineHeight: 1.35,
                  padding: "3px 5px",
                  borderRadius: 4,
                  background: "rgba(30, 41, 59, 0.45)",
                }}
              >
                {result.sensorNotes.map((n) => (
                  <div key={n}>• {n}</div>
                ))}
              </div>
            )}

            {result.failures.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                {result.failures.map((f) => (
                  <div
                    key={f.code}
                    className={`workshop-diag-item ${f.severity}`}
                    data-flight-failure-code={f.code}
                    style={{ padding: "4px 6px", fontSize: 10 }}
                  >
                    <strong>{f.title}</strong>
                    <span>{f.message}</span>
                  </div>
                ))}
              </div>
            )}

            {onExplainCrashAndFix && (
              <button
                type="button"
                className="top-button"
                data-testid="explain-crash-fix-btn"
                style={{ width: "100%", fontSize: 11, padding: "4px 8px" }}
                onClick={() => onExplainCrashAndFix(result)}
              >
                Explain crash &amp; fix
              </button>
            )}
          </div>
        );
      })()}
    </div>
  );
}
