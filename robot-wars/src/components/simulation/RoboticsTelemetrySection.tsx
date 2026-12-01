import type {
  DifferentialDriveOdometryState,
  RobotProgramControllerState,
  SensorFusionLocalizationState,
} from "../../features/robotics/roboticsApi";

interface RoboticsTelemetrySectionProps {
  readonly odometry: DifferentialDriveOdometryState;
  readonly controlState: RobotProgramControllerState | null;
  readonly localization?: SensorFusionLocalizationState;
}

/**
 * Pure presentational Simulation HUD section displaying live robotics runtime telemetry
 * strictly from encoder odometry, fused IMU+encoder localization, closed-loop motion,
 * waypoint navigation, and obstacle avoidance without falling back to ground-truth pose.
 */
export default function RoboticsTelemetrySection({
  odometry,
  controlState,
  localization,
}: RoboticsTelemetrySectionProps) {
  const fused = localization ?? controlState?.localization;
  const motion = controlState?.motion;
  const navigation = controlState?.navigation;
  const avoidance = controlState?.avoidance;

  const hasMotionFault =
    motion?.status === "failed" || motion?.status === "timed-out";
  const hasNavFault = navigation?.status === "failed";
  const hasAvoidanceBlock = avoidance?.status === "blocked";
  const anyAlert = hasMotionFault || hasNavFault || hasAvoidanceBlock;

  const obstacleDistText =
    avoidance?.forwardObstacleDistanceMeters !== null &&
    avoidance?.forwardObstacleDistanceMeters !== undefined
      ? `${avoidance.forwardObstacleDistanceMeters.toFixed(2)} m`
      : avoidance?.nearestObstacleDistanceMeters !== null &&
          avoidance?.nearestObstacleDistanceMeters !== undefined
        ? `${avoidance.nearestObstacleDistanceMeters.toFixed(2)} m (side)`
        : "Clear";

  return (
    <>
      <div className="section-label">ODOMETRY ESTIMATE (ENCODERS)</div>
      <div
        className={`motor-spec-card ${!odometry.isValid ? "sim-card-alert" : ""}`}
      >
        <div className="property-row">
          <span>Odometry Status</span>
          <span className={odometry.isValid ? "sim-badge-ok" : "sim-badge-warn"}>
            {odometry.status.toUpperCase()}
          </span>
        </div>
        <div className="property-row">
          <span>Est. Pose (X, Z)</span>
          <span className="sim-mono-val">
            {odometry.isValid
              ? `${odometry.pose.xMeters.toFixed(3)}, ${odometry.pose.zMeters.toFixed(3)} m`
              : "Unavailable"}
          </span>
        </div>
        <div className="property-row">
          <span>Est. Heading θ</span>
          <span className="sim-mono-val">
            {odometry.isValid
              ? `${odometry.pose.headingDegrees.toFixed(1)}° (${odometry.pose.headingRadians.toFixed(2)} rad)`
              : "Unavailable"}
          </span>
        </div>
        <div className="property-row">
          <span>Est. Lin / Ang Vel</span>
          <span className="sim-mono-val">
            {odometry.isValid
              ? `${odometry.velocity.linearVelocityMps.toFixed(2)} m/s · ${odometry.velocity.angularVelocityRadPerSec.toFixed(2)} rad/s`
              : "—"}
          </span>
        </div>
      </div>

      {fused && (
        <>
          <div className="section-label">LOCALIZATION ESTIMATE (IMU + ENCODER)</div>
          <div
            className={`motor-spec-card ${!fused.isValid ? "sim-card-alert" : ""}`}
          >
            <div className="property-row">
              <span>Localization Status</span>
              <span
                className={
                  !fused.isValid
                    ? "sim-badge-warn"
                    : fused.status === "fused"
                      ? "sim-badge-ok"
                      : "sim-mono-val"
                }
              >
                {fused.status.toUpperCase()}
              </span>
            </div>
            <div className="property-row">
              <span>Fused Pose (X, Z)</span>
              <span className="sim-mono-val">
                {fused.isValid
                  ? `${fused.pose.xMeters.toFixed(3)}, ${fused.pose.zMeters.toFixed(3)} m`
                  : "Unavailable"}
              </span>
            </div>
            <div className="property-row">
              <span>Fused Heading θ</span>
              <span className="sim-mono-val">
                {fused.isValid
                  ? `${fused.pose.headingDegrees.toFixed(1)}° (${fused.pose.headingRadians.toFixed(2)} rad)`
                  : "Unavailable"}
              </span>
            </div>
            <div className="property-row">
              <span>IMU / Heading Δ</span>
              <span className="sim-mono-val">
                {fused.imuStatus.toUpperCase()} ·{" "}
                {((fused.diagnostics.headingCorrectionRadians * 180) / Math.PI).toFixed(1)}°
              </span>
            </div>
          </div>
        </>
      )}

      <div className="section-label">AUTONOMOUS MOTION &amp; NAVIGATION</div>
      <div className={`motor-spec-card ${anyAlert ? "sim-card-alert" : ""}`}>
        <div className="property-row">
          <span>Motion Primitive</span>
          <span className="sim-mono-val">
            {motion?.kind ? `${motion.kind} (${motion.status})` : motion?.status ?? "idle"}
          </span>
        </div>
        {motion && motion.kind && (
          <div className="property-row">
            <span>Motion Target</span>
            <span className="sim-mono-val">
              {motion.kind === "drive-distance"
                ? `rem ${motion.progress.remainingDistanceMeters.toFixed(2)} m`
                : motion.kind === "turn-to-heading" || motion.kind === "relative-turn"
                  ? `err ${((motion.progress.headingErrorRadians * 180) / Math.PI).toFixed(1)}°`
                  : `v=${motion.targetLinearVelocityMps.toFixed(2)}, ω=${motion.targetAngularVelocityRadPerSec.toFixed(2)}`}
            </span>
          </div>
        )}
        <div className="property-row">
          <span>Navigation State</span>
          <span
            className={
              hasNavFault
                ? "sim-badge-warn"
                : navigation?.status === "completed"
                  ? "sim-badge-ok"
                  : "sim-mono-val"
            }
          >
            {(navigation?.status ?? "idle").toUpperCase()}
          </span>
        </div>
        {navigation && navigation.totalWaypoints > 0 && (
          <>
            <div className="property-row">
              <span>Waypoint Progress</span>
              <span className="sim-mono-val">
                {navigation.completedWaypoints}/{navigation.totalWaypoints} (idx{" "}
                {Math.max(0, navigation.currentWaypointIndex) + 1})
              </span>
            </div>
            {navigation.currentTarget && (
              <div className="property-row">
                <span>Active Waypoint</span>
                <span className="sim-mono-val">
                  ({navigation.currentTarget.xMeters.toFixed(2)},{" "}
                  {navigation.currentTarget.zMeters.toFixed(2)}) · d=
                  {navigation.estimatedDistanceMeters.toFixed(2)} m
                </span>
              </div>
            )}
            <div className="property-row">
              <span>Nav Heading Error</span>
              <span className="sim-mono-val">
                {((navigation.headingErrorRadians * 180) / Math.PI).toFixed(1)}°
              </span>
            </div>
          </>
        )}
        <div className="property-row">
          <span>Obstacle Avoidance</span>
          <span className={hasAvoidanceBlock ? "sim-badge-warn" : "sim-mono-val"}>
            {avoidance?.enabled
              ? `${avoidance.status.toUpperCase()}${
                  avoidance.maneuverPhase !== "none"
                    ? ` (${avoidance.maneuverPhase})`
                    : ""
                }`
              : "DISABLED"}
          </span>
        </div>
        {avoidance?.enabled && (
          <>
            <div className="property-row">
              <span>Obstacle / Dir</span>
              <span className="sim-mono-val">
                {obstacleDistText} · {avoidance.chosenDirection ?? "—"}
              </span>
            </div>
            <div className="property-row">
              <span>Avoidance Sensor</span>
              <span
                className={
                  avoidance.sensorStatus === "ready"
                    ? "sim-badge-ok"
                    : "sim-badge-warn"
                }
              >
                {avoidance.sensorStatus.toUpperCase()}
              </span>
            </div>
          </>
        )}
        {(motion?.failureReason ||
          navigation?.failureReason ||
          avoidance?.failureReason ||
          motion?.status === "timed-out") && (
          <small
            className="builder-intro"
            role="status"
            style={{ display: "block", marginTop: 6, color: "#fca5a5" }}
          >
            {navigation?.failureReason ??
              avoidance?.failureReason ??
              motion?.failureReason ??
              "Motion timed out safely."}
          </small>
        )}
      </div>
    </>
  );
}
