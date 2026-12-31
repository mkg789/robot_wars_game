import {
  SIMULATION_ARENA_PRESETS,
  type MultirotorHoverTestSummary,
  type SimulationConfigCompilationResult,
} from "../../simulation/simulationApi";
import type {
  EngineeringFinding,
  SimulationRuntimeObservation,
} from "../types/engineeringGuide.types";

export const SIMULATION_ADVISOR_THRESHOLDS = {
  repeatedCollisionTransitionCount: 3,
  severePenetrationM: 0.02,
  highNormalImpulseNs: 25,
  excessiveSlipRatio: 0.35,
  highSlipMinSamples: 3,
  severeSlipRatio: 0.55,
  excessiveLateralSpeedMps: 0.45,
  voltageSagDropFraction: 0.2,
  narrowTrackSensitivityM: 0.08,
} as const;

export function evaluateSimulationConfigurationAdvice(params: {
  readonly result: SimulationConfigCompilationResult;
  readonly selectedArenaId?: string;
}): readonly EngineeringFinding[] {
  const { result, selectedArenaId } = params;
  const findings: EngineeringFinding[] = [];

  for (let i = 0; i < result.errors.length; i += 1) {
    findings.push({
      id: `sim:compile-error:${i}`,
      code: "simulation-compile-error",
      domain: "simulation",
      kind: "error",
      verificationStatus: "verified",
      origin: "configuration",
      category: "Simulation Configuration",
      title: "Simulation configuration blocked",
      explanation: result.errors[i],
      consequence:
        "Deterministic physics world cannot be compiled or initialized until this blocking configuration error is fixed.",
      correctiveAction:
        "Resolve the reported assembly, drivetrain, or power issue before running simulation.",
    });
  }

  for (let i = 0; i < result.warnings.length; i += 1) {
    findings.push({
      id: `sim:compile-warning:${i}`,
      code: "simulation-compile-warning",
      domain: "simulation",
      kind: "warning",
      verificationStatus: "verified",
      origin: "configuration",
      category: "Simulation Configuration",
      title: "Simulation configuration warning",
      explanation: result.warnings[i],
      consequence:
        "Simulation dynamics may use fallback tolerances or exhibit degraded physical accuracy.",
    });
  }

  if (
    selectedArenaId &&
    !SIMULATION_ARENA_PRESETS.some((preset) => preset.id === selectedArenaId)
  ) {
    findings.push({
      id: `sim:arena-missing:${selectedArenaId}`,
      code: "simulation-arena-unavailable",
      domain: "simulation",
      kind: "warning",
      verificationStatus: "verified",
      origin: "configuration",
      category: "Simulation Configuration",
      title: `Selected arena preset "${selectedArenaId}" was not found`,
      explanation: `Arena "${selectedArenaId}" does not match any registered preset; SimulationWorld will fall back to the default arena.`,
      consequence:
        "Obstacle boundaries and floor friction zones may differ from the intended test environment.",
      correctiveAction:
        "Select a valid arena preset in Simulation Drive & Arena controls.",
    });
  }

  const unverifiedAssumptions = result.assumptions.filter(
    (assumption) => assumption.source !== "user-specified"
  );
  if (unverifiedAssumptions.length > 0) {
    const sampleDescriptions = unverifiedAssumptions
      .slice(0, 2)
      .map((a) => `${a.parameter}: ${a.description}`)
      .join(" ");
    findings.push({
      id: "sim:assumptions-unverified",
      code: "simulation-unverified-assumptions",
      domain: "simulation",
      kind: "info",
      verificationStatus: "unverified",
      origin: "configuration",
      category: "Simulation Configuration",
      title: `Simulation relies on ${unverifiedAssumptions.length} fallback or heuristic assumption(s)`,
      explanation:
        sampleDescriptions ||
        "Simulation compilation uses default or heuristic engineering parameters where explicit datasheet values are absent.",
      consequence:
        "Simulated acceleration, battery sag, and traction limits reflect fallback assumptions rather than verified component datasheets.",
      metrics: {
        assumptionCount: unverifiedAssumptions.length,
      },
    });
  }

  if (result.success && result.config) {
    const cfg = result.config;

    if (cfg.validity === "invalid" && result.errors.length === 0) {
      findings.push({
        id: "sim:config-invalid",
        code: "simulation-config-invalid",
        domain: "simulation",
        kind: "error",
        verificationStatus: "verified",
        origin: "configuration",
        category: "Simulation Configuration",
        title: "Compiled simulation configuration is invalid",
        explanation:
          cfg.warnings[0] ??
          "Compiled physics parameters failed simulation validity checks.",
        consequence:
          "Simulation results are unreliable or unusable until invalid physical parameters are corrected.",
      });
    } else if (cfg.validity === "valid" && result.errors.length === 0) {
      findings.push({
        id: "sim:config-compiled",
        code: "simulation-config-compiled",
        domain: "simulation",
        kind: "passed",
        verificationStatus: "verified",
        origin: "configuration",
        category: "Simulation Configuration",
        title: "Simulation configuration compiled",
        explanation: `Compiled ${cfg.motors.length} motor(s) and ${cfg.wheels.length} wheel(s) (mass ${cfg.totalMassKg.toFixed(2)} kg, track ${cfg.trackWidthM.toFixed(3)} m).`,
        metrics: {
          motorCount: cfg.motors.length,
          wheelCount: cfg.wheels.length,
          totalMassKg: Number(cfg.totalMassKg.toFixed(3)),
        },
      });
    } else if (cfg.validity === "marginal") {
      findings.push({
        id: "sim:config-marginal",
        code: "simulation-config-marginal",
        domain: "simulation",
        kind: "warning",
        verificationStatus: "verified",
        origin: "configuration",
        category: "Simulation Configuration",
        title: "Simulation configuration compiled with marginal validity",
        explanation:
          cfg.warnings[0] ??
          "Compiled simulation config is usable but exhibits marginal stability or fallback limits.",
        consequence:
          "Dynamic behavior may deviate from stable physical expectations due to marginal stability or approximated geometry.",
      });
    }

    if (!cfg.battery) {
      findings.push({
        id: "sim:no-battery-fallback",
        code: "simulation-no-battery-fallback",
        domain: "simulation",
        kind: "warning",
        verificationStatus: "unverified",
        origin: "configuration",
        category: "Simulation Configuration",
        title: "Simulation lacks battery pack specification",
        explanation:
          "No battery spec compiled into SimulationRobotConfig; voltage sag and low-voltage cutoff protection cannot be modeled dynamically.",
        consequence:
          "Motors receive idealized constant bus voltage rather than load-dependent battery depletion and sag.",
        correctiveAction:
          "Install a battery component in the Workshop Battery step.",
      });
    }

    if (!cfg.electrical || cfg.electrical.mode === "mechanical-only") {
      findings.push({
        id: "sim:mechanical-only-mode",
        code: "simulation-electrical-unmodeled",
        domain: "simulation",
        kind: "info",
        verificationStatus: "unverified",
        origin: "configuration",
        category: "Simulation Configuration",
        title: "Simulation runs in mechanical-only electrical mode",
        explanation:
          "No electrical wiring topology was compiled; fuses, switches, regulator voltage rails, and motor-driver current clamping are bypassed.",
        consequence:
          "Simulated drivetrain runs without electrical protection trips or per-driver current limiting.",
        correctiveAction:
          "Wire battery, switches/fuses, drivers, and motors in the Electrical workspace for coupled electro-mechanical simulation.",
      });
    }

    if (
      cfg.trackWidthM > 0 &&
      cfg.trackWidthM < SIMULATION_ADVISOR_THRESHOLDS.narrowTrackSensitivityM
    ) {
      findings.push({
        id: "sim:narrow-track-sensitivity",
        code: "simulation-narrow-track-sensitivity",
        domain: "simulation",
        kind: "suggestion",
        verificationStatus: "verified",
        origin: "configuration",
        category: "Simulation Configuration",
        title: "Very narrow simulated wheel track width",
        explanation: `Compiled track width is ${(cfg.trackWidthM * 100).toFixed(1)} cm (< 8 cm).`,
        consequence:
          "Narrow differential wheel separation magnifies angular velocity sensitivity to minor left/right force imbalances.",
        correctiveAction:
          "Widen left/right wheel spacing in the Workshop if straight-line tracking or yaw rate feels twitchy.",
        metrics: {
          trackWidthM: Number(cfg.trackWidthM.toFixed(3)),
        },
      });
    }
  }

  return findings;
}

export function evaluateSimulationRuntimeAdvice(
  runtime: SimulationRuntimeObservation | null | undefined
): readonly EngineeringFinding[] {
  if (!runtime) {
    return [];
  }

  const findings: EngineeringFinding[] = [];
  const { telemetry } = runtime;

  // 1. Lifecycle error state
  if (runtime.lifecycleStatus === "error" || runtime.lastError) {
    findings.push({
      id: `sim:runtime:error:${runtime.sessionId}`,
      code: "simulation-runtime-error",
      domain: "simulation",
      kind: "error",
      verificationStatus: "verified",
      origin: "runtime",
      category: "Runtime Fault",
      title: "Simulation session encountered a runtime error",
      explanation:
        runtime.lastError ??
        "SimulationWorld transitioned into an error lifecycle state.",
      consequence:
        "Physics stepping and autonomous control halted until the simulation is reset or configuration errors are resolved.",
      correctiveAction:
        "Reset the simulation session or fix the underlying assembly/program fault.",
    });
  }

  // 2. Idle session with 0 steps executed -> preserve unverified pending state
  if (runtime.stepCount === 0 && runtime.lifecycleStatus !== "error") {
    findings.push({
      id: `sim:runtime:pending:${runtime.sessionId}`,
      code: "simulation-runtime-pending",
      domain: "simulation",
      kind: "info",
      verificationStatus: "unverified",
      origin: "runtime",
      category: "Runtime Telemetry",
      title: "No simulation physics steps recorded yet",
      explanation:
        "Simulation session is initialized at t = 0.00s; runtime collision, slip, battery cutoff, and navigation faults have not been observed yet.",
      consequence:
        "Absence of runtime faults before stepping does not certify runtime behavior.",
    });
    return findings;
  }

  // 3. Collision & repeated collision events
  const transitions = runtime.collisionTransitionCount ?? (telemetry.collision.hasCollision ? 1 : 0);
  const maxPenetration = Math.max(
    runtime.maxObservedPenetrationM ?? 0,
    telemetry.collision.maxPenetrationDepthM
  );
  const maxImpulse = Math.max(
    runtime.maxObservedImpulseNs ?? 0,
    telemetry.collision.totalNormalImpulseNs
  );
  const barrierIds =
    runtime.lastCollidedBarrierIds && runtime.lastCollidedBarrierIds.length > 0
      ? runtime.lastCollidedBarrierIds
      : telemetry.collision.collidedBarrierIds;
  const barrierSuffix =
    barrierIds.length > 0 ? ` Barriers: ${barrierIds.join(", ")}.` : "";

  if (
    transitions >=
    SIMULATION_ADVISOR_THRESHOLDS.repeatedCollisionTransitionCount
  ) {
    findings.push({
      id: `sim:runtime:repeated-collisions:${runtime.sessionId}`,
      code: "runtime-repeated-collisions",
      domain: "simulation",
      kind: "warning",
      verificationStatus: "verified",
      origin: "runtime",
      category: "Collision & Mobility",
      title: `Repeated collisions observed (${transitions} events)`,
      explanation: `Robot registered ${transitions} distinct obstacle/wall contact events (peak impulse ${maxImpulse.toFixed(1)} N·s, max penetration ${(maxPenetration * 1000).toFixed(1)} mm).${barrierSuffix}`,
      consequence:
        "Repeated impacts arrest forward progress, trigger high motor stall currents, and degrade wheel odometry accuracy.",
      correctiveAction:
        "Enable or tune ultrasonic obstacle avoidance, widen waypoint clearance, or reduce drive speed near arena barriers.",
      metrics: {
        collisionTransitions: transitions,
        maxImpulseNs: Number(maxImpulse.toFixed(2)),
        maxPenetrationMm: Number((maxPenetration * 1000).toFixed(2)),
      },
    });
  } else if (
    maxPenetration > SIMULATION_ADVISOR_THRESHOLDS.severePenetrationM ||
    maxImpulse > SIMULATION_ADVISOR_THRESHOLDS.highNormalImpulseNs
  ) {
    findings.push({
      id: `sim:runtime:severe-collision:${runtime.sessionId}`,
      code: "runtime-severe-collision",
      domain: "simulation",
      kind: "warning",
      verificationStatus: "verified",
      origin: "runtime",
      category: "Collision & Mobility",
      title: "High-impulse collision impact observed",
      explanation: `Collision impact reached ${maxImpulse.toFixed(1)} N·s with ${(maxPenetration * 1000).toFixed(1)} mm penetration.${barrierSuffix}`,
      consequence:
        "High-energy impacts risk chassis rebound, heading disturbance, and momentary traction loss.",
      correctiveAction:
        "Reduce approach velocity or adjust obstacle-avoidance safety distance.",
      metrics: {
        maxImpulseNs: Number(maxImpulse.toFixed(2)),
        maxPenetrationMm: Number((maxPenetration * 1000).toFixed(2)),
      },
    });
  } else if (telemetry.collision.hasCollision) {
    findings.push({
      id: `sim:runtime:collision-contact:${runtime.sessionId}`,
      code: "runtime-collision-contact",
      domain: "simulation",
      kind: "info",
      verificationStatus: "verified",
      origin: "runtime",
      category: "Collision & Mobility",
      title: "Active barrier contact detected",
      explanation: `Robot is currently in contact (${telemetry.collision.contactCount} contact point(s)).${barrierSuffix}`,
      consequence:
        "Sustained contact restricts translational speed along the barrier normal.",
    });
  }

  // 4. Wheel slip & lateral skidding telemetry
  const currentMaxSlip = Math.max(
    Math.abs(runtime.leftSlipRatio ?? 0),
    Math.abs(runtime.rightSlipRatio ?? 0)
  );
  const maxSlip = Math.max(runtime.maxObservedSlipRatio ?? 0, currentMaxSlip);
  const slipSamples = runtime.highSlipSampleCount ?? 0;

  if (
    slipSamples >= SIMULATION_ADVISOR_THRESHOLDS.highSlipMinSamples ||
    maxSlip > SIMULATION_ADVISOR_THRESHOLDS.severeSlipRatio
  ) {
    findings.push({
      id: `sim:runtime:wheel-slip:${runtime.sessionId}`,
      code: "runtime-excessive-wheel-slip",
      domain: "simulation",
      kind: "warning",
      verificationStatus: "verified",
      origin: "runtime",
      category: "Collision & Mobility",
      title: "Significant wheel slip and traction loss observed",
      explanation: `Observed peak wheel slip ratio of ${(maxSlip * 100).toFixed(0)}%${slipSamples > 0 ? ` across ${slipSamples} sampled window(s)` : ""}.`,
      consequence:
        "Tires exceeded static traction limits, losing tractive push force and introducing encoder odometry drift.",
      correctiveAction:
        "Ramp motor throttle smoothly, select higher-friction tread, or shift weight onto driven wheels.",
      metrics: {
        maxObservedSlipRatio: Number(maxSlip.toFixed(3)),
        highSlipSamples: slipSamples,
      },
    });
  }

  const maxLatSpeed = Math.max(
    runtime.maxObservedLateralSpeedMps ?? 0,
    Math.abs(telemetry.lateralVelocityMps)
  );
  if (maxLatSpeed > SIMULATION_ADVISOR_THRESHOLDS.excessiveLateralSpeedMps) {
    findings.push({
      id: `sim:runtime:lateral-skid:${runtime.sessionId}`,
      code: "runtime-lateral-skid",
      domain: "simulation",
      kind: "warning",
      verificationStatus: "verified",
      origin: "runtime",
      category: "Collision & Mobility",
      title: "High lateral skidding velocity observed",
      explanation: `Robot experienced ${maxLatSpeed.toFixed(2)} m/s lateral velocity during motion or turning.`,
      consequence:
        "Lateral skidding indicates low-grip floor zones, cornering scrub, or collision glancing, destabilizing closed-loop heading tracking.",
      correctiveAction:
        "Lower cornering speed limits or avoid sharp full-power turns on low-friction zones.",
      metrics: {
        maxLateralSpeedMps: Number(maxLatSpeed.toFixed(3)),
      },
    });
  }

  // 5. Battery cutoff, voltage sag & electrical protection telemetry
  const cutoffObserved =
    Boolean(runtime.batteryCutoffObserved) || telemetry.isBatteryCutoff;
  if (cutoffObserved) {
    findings.push({
      id: `sim:runtime:battery-cutoff:${runtime.sessionId}`,
      code: "runtime-battery-cutoff",
      domain: "simulation",
      kind: "error",
      verificationStatus: "verified",
      origin: "runtime",
      category: "Power & Battery",
      title: "Battery low-voltage cutoff triggered",
      explanation: `Terminal voltage fell to ${telemetry.batteryTerminalVoltageV.toFixed(2)} V, activating battery cutoff protection.`,
      consequence:
        "Motor drive output is cut to zero to protect cells, halting locomotion.",
      correctiveAction:
        "Reset simulation, reduce peak motor current demand, or install a higher-capacity / lower-resistance battery.",
      metrics: {
        terminalVoltageV: Number(telemetry.batteryTerminalVoltageV.toFixed(2)),
      },
    });
  } else if (
    runtime.batteryNominalVoltageV !== undefined &&
    runtime.batteryNominalVoltageV > 0
  ) {
    const minObservedV = Math.min(
      runtime.minObservedVoltageV ?? telemetry.batteryTerminalVoltageV,
      telemetry.batteryTerminalVoltageV
    );
    const dropFraction =
      (runtime.batteryNominalVoltageV - minObservedV) /
      runtime.batteryNominalVoltageV;
    if (
      dropFraction >= SIMULATION_ADVISOR_THRESHOLDS.voltageSagDropFraction
    ) {
      findings.push({
        id: `sim:runtime:voltage-sag:${runtime.sessionId}`,
        code: "runtime-voltage-sag",
        domain: "simulation",
        kind: "warning",
        verificationStatus: "verified",
        origin: "runtime",
        category: "Power & Battery",
        title: "Severe battery voltage sag observed under load",
        explanation: `Terminal voltage sagged to ${minObservedV.toFixed(2)} V (${(dropFraction * 100).toFixed(0)}% below ${runtime.batteryNominalVoltageV.toFixed(1)} V nominal).`,
        consequence:
          "Deep voltage sag slows top motor speed and risks crossing the low-voltage cutoff threshold under stall.",
        correctiveAction:
          "Lower simultaneous actuator current draw or increase battery capacity/C-rating.",
        metrics: {
          minObservedVoltageV: Number(minObservedV.toFixed(2)),
          nominalVoltageV: runtime.batteryNominalVoltageV,
        },
      });
    }
  }

  const dischargeLimitedCount = runtime.dischargeLimitedSampleCount ?? 0;
  if (
    telemetry.electricalState?.isBatteryDischargeLimited ||
    dischargeLimitedCount > 0
  ) {
    findings.push({
      id: `sim:runtime:discharge-limit:${runtime.sessionId}`,
      code: "runtime-battery-discharge-limited",
      domain: "simulation",
      kind: "warning",
      verificationStatus: "verified",
      origin: "runtime",
      category: "Power & Battery",
      title: "Battery discharge current limit active",
      explanation:
        "Combined motor and auxiliary demand hit the battery pack continuous/peak discharge cap, scaling back available motor torque.",
      consequence:
        "Drive acceleration and pushing torque are dynamically throttled by battery supply limits.",
      correctiveAction:
        "Upgrade battery discharge capacity or reduce simultaneous motor power targets.",
    });
  }

  const trippedFuses = Array.from(
    new Set([
      ...(runtime.trippedFuseIds ?? []),
      ...(telemetry.electricalState?.trippedFuseIds ?? []),
    ])
  );
  if (trippedFuses.length > 0) {
    findings.push({
      id: `sim:runtime:fuse-tripped:${runtime.sessionId}`,
      code: "runtime-fuse-tripped",
      domain: "simulation",
      kind: "error",
      verificationStatus: "verified",
      origin: "runtime",
      category: "Power & Battery",
      title: `Overcurrent fuse tripped during simulation (${trippedFuses.length})`,
      explanation: `Inline protection tripped on fuse(s): ${trippedFuses.join(", ")}.`,
      consequence:
        "Downstream motors/controllers on the fused branch lost electrical power immediately.",
      correctiveAction:
        "Reset the tripped fuse after inspecting load current, or install a higher-rated branch fuse/ESC.",
      target: {
        partId: trippedFuses[0],
        affectedPartIds: trippedFuses,
      },
    });
  }

  const activeElecFaults = Array.from(
    new Set([
      ...(runtime.activeElectricalFaults ?? []),
      ...(telemetry.electricalState?.activeFaults ?? []),
    ])
  );
  if (activeElecFaults.length > 0 && trippedFuses.length === 0) {
    findings.push({
      id: `sim:runtime:elec-fault:${runtime.sessionId}`,
      code: "runtime-electrical-fault",
      domain: "simulation",
      kind: "error",
      verificationStatus: "verified",
      origin: "runtime",
      category: "Power & Battery",
      title: "Runtime electrical fault interrupted branch power",
      explanation: activeElecFaults[0],
      consequence:
        "Affected motor or auxiliary branches cannot deliver nominal power while the fault persists.",
      correctiveAction:
        "Check switches, fuses, and Electrical wiring topology before resuming.",
    });
  }

  const motorFaults = runtime.motorProtectionFaults ?? [];
  for (const mf of motorFaults) {
    findings.push({
      id: `sim:runtime:motor-protection:${runtime.sessionId}:${mf.motorId}`,
      code: "runtime-motor-protection-event",
      domain: "simulation",
      kind: "warning",
      verificationStatus: "verified",
      origin: "runtime",
      category: "Power & Battery",
      title: mf.isCurrentLimited
        ? `Motor ${mf.motorId} current-limited by driver`
        : `Motor ${mf.motorId} lost electrical power`,
      explanation:
        mf.faultReason ??
        (mf.isCurrentLimited
          ? "Motor torque was scaled down by upstream driver continuous/peak current limiting."
          : "Motor received zero operating voltage during runtime."),
      consequence:
        "Reduced or lost torque on one motor degrades straight-line tracking and pushing force.",
      correctiveAction:
        "Inspect motor driver current ratings, branch switches, and battery wiring in Electrical workspace.",
      target: {
        partId: mf.motorId,
      },
    });
  }

  if (!telemetry.electricalState) {
    findings.push({
      id: `sim:runtime:elec-telemetry-missing:${runtime.sessionId}`,
      code: "runtime-electrical-telemetry-unavailable",
      domain: "simulation",
      kind: "info",
      verificationStatus: "unverified",
      origin: "runtime",
      category: "Runtime Telemetry",
      title: "Per-branch electrical protection telemetry unavailable",
      explanation:
        "Runtime snapshot does not include coupled ElectricalState (mechanical-only mode); fuse trips and driver current limits cannot be verified from telemetry.",
      consequence:
        "Electrical protection events are unverified during this run.",
    });
  }

  // 6. Control, navigation, avoidance & localization runtime failures
  const ctrl = runtime.controlState;
  if (ctrl) {
    if (ctrl.programStatus === "fault" || ctrl.lastError) {
      const failedInstrId = ctrl.executionTrace?.failedInstructionId ?? undefined;
      findings.push({
        id: `sim:runtime:program-fault:${runtime.sessionId}`,
        code: "runtime-program-fault",
        domain: "simulation",
        kind: "error",
        verificationStatus: "verified",
        origin: "runtime",
        category: "Autonomy & Control",
        title: "Autonomous routine faulted during simulation",
        explanation:
          ctrl.lastError ??
          "Running control program threw a runtime execution error.",
        consequence:
          "Autonomous execution aborted and stopped robot motion.",
        correctiveAction: failedInstrId
          ? `Inspect failed instruction "${failedInstrId}" in Simulation → Program Builder.`
          : "Inspect control routine diagnostics in Simulation → Program Builder.",
        target: failedInstrId ? { instructionId: failedInstrId } : undefined,
      });
    }

    if (ctrl.navigation?.status === "failed") {
      findings.push({
        id: `sim:runtime:nav-failed:${runtime.sessionId}`,
        code: "runtime-navigation-failed",
        domain: "simulation",
        kind: "warning",
        verificationStatus: "verified",
        origin: "runtime",
        category: "Autonomy & Control",
        title: "Waypoint navigation failed during run",
        explanation:
          ctrl.navigation.failureReason ??
          ctrl.navigation.warnings?.[0] ??
          "Autonomous waypoint navigation failed before reaching target.",
        consequence:
          "Target waypoints were abandoned or timed out without completing the route.",
        correctiveAction:
          "Verify wheel encoders, increase timeout/acceptance radius, or adjust obstacle clearance.",
      });
    }

    if (
      ctrl.avoidance?.status === "blocked" ||
      ctrl.avoidance?.failureReason
    ) {
      findings.push({
        id: `sim:runtime:avoidance-blocked:${runtime.sessionId}`,
        code: "runtime-avoidance-blocked",
        domain: "simulation",
        kind: "warning",
        verificationStatus: "verified",
        origin: "runtime",
        category: "Autonomy & Control",
        title: "Obstacle avoidance blocked or faulted",
        explanation:
          ctrl.avoidance.failureReason ??
          ctrl.avoidance.warnings?.[0] ??
          "Reactive obstacle avoidance could not find a clear path or lost distance sensor feedback.",
        consequence:
          "Robot stopped forward progression to avoid colliding with a detected barrier.",
        correctiveAction:
          "Check ultrasonic sensor placement/power or widen clearance around arena obstacles.",
      });
    }

    if (
      ctrl.motion?.status === "failed" ||
      ctrl.motion?.status === "timed-out"
    ) {
      findings.push({
        id: `sim:runtime:motion-failed:${runtime.sessionId}`,
        code: "runtime-motion-failed",
        domain: "simulation",
        kind: "warning",
        verificationStatus: "verified",
        origin: "runtime",
        category: "Autonomy & Control",
        title: `Closed-loop motion ${ctrl.motion.status}`,
        explanation:
          ctrl.motion.failureReason ??
          ctrl.motion.warnings?.[0] ??
          `Closed-loop distance or turn primitive ended with status "${ctrl.motion.status}".`,
        consequence:
          "Robot did not reach the requested displacement or heading within limits.",
        correctiveAction:
          "Verify wheel encoder feedback, increase motion timeout, or remove mechanical obstruction.",
      });
    }

    if (ctrl.localization && !ctrl.localization.isValid) {
      findings.push({
        id: `sim:runtime:localization-degraded:${runtime.sessionId}`,
        code: "runtime-localization-degraded",
        domain: "simulation",
        kind: "warning",
        verificationStatus: "verified",
        origin: "runtime",
        category: "Autonomy & Control",
        title: `Localization invalid (${ctrl.localization.status})`,
        explanation:
          ctrl.localization.error ??
          ctrl.localization.warnings?.[0] ??
          `Sensor-fusion localization entered "${ctrl.localization.status}" state.`,
        consequence:
          "Pose and heading estimates are unreliable for closed-loop navigation.",
        correctiveAction:
          "Verify wheel encoders and IMU power/wiring in Workshop and Electrical workspaces.",
      });
    }
  }

  return findings;
}

const FLIGHT_FAILURE_CONSEQUENCES: Readonly<Record<string, string>> = {
  "flight-flip-on-takeoff":
    "Immediate roll/pitch divergence flips the quadcopter on takeoff, risking broken propellers, damaged arms, or injury.",
  "flight-yaw-spin":
    "Persistent unbalanced reaction torque causes continuous heading rotation and loss of pilot orientation.",
  "flight-com-drift-tilt":
    "Asymmetric hover throttle heats one pair of motors/ESCs, wastes battery, and reduces gust/maneuver authority.",
  "flight-pid-oscillation":
    "High-frequency roll/pitch overshoot overheats motors, introduces propwash wobble, and can trigger runaway oscillation.",
  "flight-voltage-sag-brownout":
    "Pack voltage collapsing below ~3.3 V/cell reduces thrust sharply and risks mid-air FC/ESC brownout reboot.",
  "flight-insufficient-thrust":
    "Quadcopter cannot clear the ground plane safely or recover from vertical descent.",
};

/**
 * Maps a headless 6-DoF multirotor hover test summary into structured Engineering Guide findings.
 * Strictly gated to multirotor builds (`isMultirotor === true`) so rover diagnostics remain unchanged.
 */
export function evaluateMultirotorFlightAdvice(params: {
  readonly isMultirotor: boolean;
  readonly flightTest: MultirotorHoverTestSummary | null | undefined;
}): readonly EngineeringFinding[] {
  const { isMultirotor, flightTest } = params;
  if (!isMultirotor || !flightTest) {
    return [];
  }

  const findings: EngineeringFinding[] = [];

  if (flightTest.failures.length === 0 && flightTest.outcome === "stable-hover") {
    findings.push({
      id: "sim:flight:stable-hover",
      code: "flight-stable-hover",
      domain: "simulation",
      kind: "passed",
      verificationStatus: "verified",
      origin: "runtime",
      category: "6-DoF Flight Test",
      title: `Stable hover achieved near ${flightTest.targetAltitudeM.toFixed(1)} m`,
      explanation: `Quad-X held ${flightTest.finalAltitudeM.toFixed(2)} m (error ${flightTest.altitudeErrorM >= 0 ? "+" : ""}${flightTest.altitudeErrorM.toFixed(2)} m) with peak tilt ${flightTest.peakTiltDeg.toFixed(1)}°, min pack voltage ${flightTest.minPackVoltageV.toFixed(2)} V, and max motor throttle ${flightTest.maxMotorThrottlePct.toFixed(0)}%.`,
      metrics: {
        outcome: flightTest.outcome,
        finalAltitudeM: flightTest.finalAltitudeM,
        peakTiltDeg: flightTest.peakTiltDeg,
        minPackVoltageV: flightTest.minPackVoltageV,
        maxMotorThrottlePct: flightTest.maxMotorThrottlePct,
      },
    });
    return findings;
  }

  for (const failure of flightTest.failures) {
    findings.push({
      id: `sim:flight:${failure.code}`,
      code: failure.code,
      domain: "simulation",
      kind: failure.severity === "error" ? "error" : "warning",
      verificationStatus: "verified",
      origin: "runtime",
      category: "6-DoF Flight Test",
      title: failure.title,
      explanation: failure.message,
      consequence:
        FLIGHT_FAILURE_CONSEQUENCES[failure.code] ??
        "Flight stability and hover safety are degraded during 6-DoF simulation.",
      correctiveAction: failure.rootCauseHint,
      conditionEvaluated: `6-DoF hover test (${flightTest.durationS.toFixed(1)} s, target ${flightTest.targetAltitudeM.toFixed(1)} m, PID: ${flightTest.pidPreset}, fault: ${flightTest.faultPreset}).`,
      target: {
        partId: "foundation-chassis",
      },
      metrics: {
        outcome: flightTest.outcome,
        peakRollDeg: flightTest.peakRollDeg,
        peakPitchDeg: flightTest.peakPitchDeg,
        peakYawRateDegS: flightTest.peakYawRateDegS,
        minPackVoltageV: flightTest.minPackVoltageV,
        maxMotorThrottlePct: flightTest.maxMotorThrottlePct,
        ...(failure.metricValue !== undefined ? { triggerMetric: failure.metricValue } : {}),
      },
    });
  }

  if (flightTest.failures.length === 0 && flightTest.outcome === "degraded-hover") {
    findings.push({
      id: "sim:flight:degraded-hover",
      code: "flight-degraded-hover",
      domain: "simulation",
      kind: "warning",
      verificationStatus: "verified",
      origin: "runtime",
      category: "6-DoF Flight Test",
      title: "Degraded hover performance observed",
      explanation: `Hover test finished at ${flightTest.finalAltitudeM.toFixed(2)} m (target ${flightTest.targetAltitudeM.toFixed(1)} m), peak tilt ${flightTest.peakTiltDeg.toFixed(1)}°, motor saturation ${flightTest.saturationPct.toFixed(1)}%.`,
      consequence:
        "Reduced control headroom makes the drone harder to recover in wind or rapid maneuvers.",
      correctiveAction: "Review TWR, CoM balance, PID gains, and battery sag headroom.",
      metrics: {
        outcome: flightTest.outcome,
        finalAltitudeM: flightTest.finalAltitudeM,
        peakTiltDeg: flightTest.peakTiltDeg,
        saturationPct: flightTest.saturationPct,
      },
    });
  }

  return findings;
}
