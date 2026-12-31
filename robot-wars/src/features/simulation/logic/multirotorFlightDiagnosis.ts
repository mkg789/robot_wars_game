/**
 * Headless 6-DoF multirotor hover test runner & flight failure diagnosis engine.
 *
 * Strictly decoupled from the 2D rover simulationWorld.ts. Runs deterministic
 * fixed-timestep flight tests directly against the real robot assembly
 * (via `evaluateMultirotorPhysics` + `compileRobotInertiaProfile`), producing
 * compact time-series telemetry, outcome classification, and root-cause failure codes.
 */

import type { ElectricalConnection } from "../../electrical/types/electrical.types";
import type {
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../../robot-builder/types/robot.types";
import type {
  MultirotorFaultInjectionConfig,
  MultirotorFaultPresetId,
  MultirotorFlightFailure,
  MultirotorFlightFailureCode,
  MultirotorFlightOutcome,
  MultirotorHoverTestSummary,
  MultirotorManeuverId,
  MultirotorPidConfig,
  MultirotorPidPresetId,
  MultirotorTelemetrySample,
} from "../types/simulationMultirotor.types";
import {
  buildMultirotorPlantConfig,
  createInitialMultirotorState,
  createMultirotorControllerState,
  DEFAULT_MULTIROTOR_DT_S,
  evaluateManeuverSetpoints,
  MULTIROTOR_PID_PRESETS,
  stepMultirotorSimulation,
} from "./multirotorSim";

const RAD_TO_DEG = 180 / Math.PI;
const SAMPLE_INTERVAL_S = 0.05; // 20 Hz telemetry sampling (compact UI sparkline & logs)

export const MULTIROTOR_FAULT_PRESETS: Readonly<
  Record<
    MultirotorFaultPresetId,
    {
      readonly label: string;
      readonly description: string;
      readonly config: MultirotorFaultInjectionConfig;
    }
  >
> = {
  none: {
    label: "None (As Built)",
    description: "Simulate the current Workshop build with no injected faults.",
    config: {},
  },
  "swap-m1-prop-cw": {
    label: "Swap M1 Prop CW",
    description:
      "Mounts a CW propeller on M1 (Rear-Right, expects CCW), producing reversed lift/torque on takeoff.",
    config: {
      overridePropSpins: { m1: "cw" },
      motorThrustScale: { m1: -0.25 },
    },
  },
  "fc-yaw-90": {
    label: "Offset FC 90 deg",
    description:
      "Rotates the flight controller board 90° around +Y so pitch/roll feedback cross-couples.",
    config: {
      fcYawOffsetDeg: 90,
    },
  },
  "heavy-sag": {
    label: "Heavy Sag",
    description:
      "Degraded high-resistance pack (0.18 Ω) with extra load current simulating severe voltage sag.",
    config: {
      batteryInternalResistanceOhmOverride: 0.18,
      extraLoadCurrentA: 8,
    },
  },
};

export interface RunMultirotorHoverTestInput {
  readonly foundation: FoundationConfig | null | undefined;
  readonly parts: readonly RobotPart[];
  readonly connections?: readonly RobotConnection[];
  readonly electricalConnections?: readonly ElectricalConnection[];
  readonly targetAltitudeM?: number;
  readonly durationS?: number;
  readonly dtS?: number;
  readonly pidPreset?: MultirotorPidPresetId;
  readonly pidConfig?: MultirotorPidConfig;
  readonly faultPreset?: MultirotorFaultPresetId;
  readonly faults?: MultirotorFaultInjectionConfig;
  readonly maneuver?: MultirotorManeuverId;
  readonly windVectorMps?: readonly [number, number];
  readonly gustStrengthMps?: number;
  readonly initialSocPct?: number;
  readonly seed?: number;
}

function mergeFaultConfigs(
  base: MultirotorFaultInjectionConfig,
  override?: MultirotorFaultInjectionConfig
): MultirotorFaultInjectionConfig {
  if (!override) return base;
  return {
    ...base,
    ...override,
    overridePropSpins:
      base.overridePropSpins || override.overridePropSpins
        ? { ...base.overridePropSpins, ...override.overridePropSpins }
        : undefined,
    motorThrustScale:
      base.motorThrustScale || override.motorThrustScale
        ? { ...base.motorThrustScale, ...override.motorThrustScale }
        : undefined,
  };
}

function countSignReversals(values: readonly number[], deadbandDeg: number): number {
  let reversals = 0;
  let lastSign = 0;
  for (const v of values) {
    if (Math.abs(v) < deadbandDeg) continue;
    const s = v > 0 ? 1 : -1;
    if (lastSign !== 0 && s !== lastSign) {
      reversals += 1;
    }
    lastSign = s;
  }
  return reversals;
}

/**
 * Runs a deterministic headless 6-DoF hover test and diagnoses flight failure modes.
 * Returns `null` if the provided foundation is not a multirotor.
 */
export function runMultirotorHoverTest(
  input: RunMultirotorHoverTestInput,
  durationOverrideS?: number
): MultirotorHoverTestSummary | null {
  const durationS = Math.max(0.5, Math.min(20, durationOverrideS ?? input.durationS ?? 4));
  const targetAltitudeM = Math.max(0.2, Math.min(10, input.targetAltitudeM ?? 1.5));
  const dtS = Math.max(0.004, Math.min(0.01, input.dtS ?? DEFAULT_MULTIROTOR_DT_S));
  const pidPreset: MultirotorPidPresetId = input.pidPreset ?? "default";
  const faultPreset: MultirotorFaultPresetId = input.faultPreset ?? "none";
  const pidConfig = input.pidConfig ?? MULTIROTOR_PID_PRESETS[pidPreset];
  const faults = mergeFaultConfigs(
    MULTIROTOR_FAULT_PRESETS[faultPreset].config,
    input.faults
  );

  const maneuver: MultirotorManeuverId = input.maneuver ?? "hover";
  const plant = buildMultirotorPlantConfig({
    foundation: input.foundation,
    parts: input.parts,
    connections: input.connections,
    electricalConnections: input.electricalConnections,
    faults,
    windVectorMps: input.windVectorMps,
    gustStrengthMps: input.gustStrengthMps,
    initialSocPct: input.initialSocPct,
    seed: input.seed,
  });
  if (!plant) return null;

  const state = createInitialMultirotorState(plant);
  const ctrlState = createMultirotorControllerState();

  // Seed a tiny realistic takeoff disturbance so unstable attitude loops (e.g. FC yaw 90 deg)
  // diverge naturally without breaking symmetric stable hover tests.
  state.rollRad = 0.012; // ~0.7 deg
  state.pitchRad = -0.01; // ~-0.6 deg
  const halfR = state.rollRad * 0.5;
  const halfP = state.pitchRad * 0.5;
  state.quaternionWxyz = [
    Math.cos(halfP) * Math.cos(halfR),
    Math.cos(halfP) * Math.sin(halfR),
    -Math.sin(halfP) * Math.sin(halfR),
    Math.sin(halfP) * Math.cos(halfR),
  ];

  const totalSteps = Math.round(durationS / dtS);
  const sampleEvery = Math.max(1, Math.round(SAMPLE_INTERVAL_S / dtS));
  const samples: MultirotorTelemetrySample[] = [];

  let maxAltitudeM = 0;
  let peakRollDeg = 0;
  let peakPitchDeg = 0;
  let peakTiltDeg = 0;
  let peakYawDeg = 0;
  let peakYawRateDegS = 0;
  let minPackVoltageV = state.packVoltageV;
  let maxMotorThrottlePct = 0;
  const maxMotorThrottlePerSlotPct: [number, number, number, number] = [0, 0, 0, 0];
  let saturationEvents = 0;
  let prevSaturated = false;
  let airborneTimeS = 0;
  let crashedAtS: number | null = null;
  let firstFlipTimeS: number | null = null;
  let firstBrownoutTimeS: number | null = null;
  let highYawRateSamples = 0;
  let firstYawSpinTimeS: number | null = null;
  let meanRollSum = 0;
  let meanPitchSum = 0;
  let trimSampleCount = 0;
  const rollHistoryAfterTakeoff: number[] = [];
  const pitchHistoryAfterTakeoff: number[] = [];
  const rollRateHistoryAfterTakeoff: number[] = [];
  const pitchRateHistoryAfterTakeoff: number[] = [];
  const brownoutPackThresholdV =
    plant.battery.brownoutCellVoltageV * plant.battery.cellCountS;

  for (let step = 0; step <= totalSteps; step += 1) {
    if (step > 0) {
      const sp = evaluateManeuverSetpoints(maneuver, state.timeS);
      const res = stepMultirotorSimulation({
        plant,
        state,
        ctrlState,
        pidConfig,
        targetAltitudeM,
        targetRollRad: sp.targetRollRad,
        targetPitchRad: sp.targetPitchRad,
        targetYawRad: sp.targetYawRad,
        dtS,
      });

      if (!state.grounded) {
        airborneTimeS += dtS;
      }

      if (res.anyMotorSaturated && !prevSaturated && !state.grounded) {
        saturationEvents += 1;
      }
      prevSaturated = res.anyMotorSaturated;

      // Track peak metrics across every physics step
      const rollDeg = state.rollRad * RAD_TO_DEG;
      const pitchDeg = state.pitchRad * RAD_TO_DEG;
      const yawDeg = state.yawRad * RAD_TO_DEG;
      const tiltDeg = Math.hypot(rollDeg, pitchDeg);
      const yawRateDegS = Math.abs(state.angularVelocityRadS[1] * RAD_TO_DEG);
      const rollRateDegS = state.angularVelocityRadS[0] * RAD_TO_DEG;
      const pitchRateDegS = state.angularVelocityRadS[2] * RAD_TO_DEG;

      maxAltitudeM = Math.max(maxAltitudeM, state.positionM[1]);
      peakRollDeg = Math.max(peakRollDeg, Math.abs(rollDeg));
      peakPitchDeg = Math.max(peakPitchDeg, Math.abs(pitchDeg));
      peakTiltDeg = Math.max(peakTiltDeg, tiltDeg);
      peakYawDeg = Math.max(peakYawDeg, Math.abs(yawDeg));
      peakYawRateDegS = Math.max(peakYawRateDegS, yawRateDegS);
      minPackVoltageV = Math.min(minPackVoltageV, state.packVoltageV);

      for (let i = 0; i < 4; i += 1) {
        const pct = res.motorCommands[i] * 100;
        maxMotorThrottlePct = Math.max(maxMotorThrottlePct, pct);
        maxMotorThrottlePerSlotPct[i] = Math.max(maxMotorThrottlePerSlotPct[i], pct);
      }

      if (firstFlipTimeS === null && tiltDeg > 55 && state.timeS <= 1.6) {
        firstFlipTimeS = state.timeS;
      }

      if (
        firstBrownoutTimeS === null &&
        state.packVoltageV < brownoutPackThresholdV &&
        state.timeS >= 0.05
      ) {
        firstBrownoutTimeS = state.timeS;
      }

      if (yawRateDegS > 45 && state.timeS >= 0.25) {
        highYawRateSamples += 1;
        if (firstYawSpinTimeS === null) firstYawSpinTimeS = state.timeS;
      }

      if (state.timeS >= 0.6 && step % sampleEvery === 0) {
        meanRollSum += rollDeg;
        meanPitchSum += pitchDeg;
        trimSampleCount += 1;
        rollHistoryAfterTakeoff.push(rollDeg);
        pitchHistoryAfterTakeoff.push(pitchDeg);
        rollRateHistoryAfterTakeoff.push(rollRateDegS);
        pitchRateHistoryAfterTakeoff.push(pitchRateDegS);
      }

      // Detect ground crash or unrecoverable inverted flip
      if (crashedAtS === null) {
        if (tiltDeg > 75 || (maxAltitudeM > 0.25 && state.positionM[1] <= 0.01 && state.timeS > 0.8)) {
          crashedAtS = state.timeS;
        }
      }
    }

    if (step % sampleEvery === 0 || step === totalSteps) {
      samples.push({
        tS: Number(state.timeS.toFixed(3)),
        xM: Number(state.positionM[0].toFixed(3)),
        yM: Number(state.positionM[1].toFixed(3)),
        zM: Number(state.positionM[2].toFixed(3)),
        vyMps: Number(state.velocityMps[1].toFixed(3)),
        rollDeg: Number((state.rollRad * RAD_TO_DEG).toFixed(2)),
        pitchDeg: Number((state.pitchRad * RAD_TO_DEG).toFixed(2)),
        yawDeg: Number((state.yawRad * RAD_TO_DEG).toFixed(2)),
        rollRateDegS: Number((state.angularVelocityRadS[0] * RAD_TO_DEG).toFixed(2)),
        pitchRateDegS: Number((state.angularVelocityRadS[2] * RAD_TO_DEG).toFixed(2)),
        yawRateDegS: Number((state.angularVelocityRadS[1] * RAD_TO_DEG).toFixed(2)),
        motorThrottlePct: [
          Number((state.motorCommands[0] * 100).toFixed(1)),
          Number((state.motorCommands[1] * 100).toFixed(1)),
          Number((state.motorCommands[2] * 100).toFixed(1)),
          Number((state.motorCommands[3] * 100).toFixed(1)),
        ],
        packVoltageV: Number(state.packVoltageV.toFixed(2)),
        totalCurrentA: Number(state.totalCurrentA.toFixed(2)),
        saturated: prevSaturated,
        grounded: state.grounded,
      });
    }

    // Stop physics early after an inverted flip so telemetry stays crisp
    if (crashedAtS !== null && state.timeS - crashedAtS > 0.25) {
      break;
    }
  }

  const finalAltitudeM = state.positionM[1];
  const altitudeErrorM = finalAltitudeM - targetAltitudeM;
  const saturationPct =
    state.totalMotorCommandSamples > 0
      ? (state.saturatedCount / state.totalMotorCommandSamples) * 100
      : 0;
  const minCellVoltageV = minPackVoltageV / plant.battery.cellCountS;
  const rollSignReversals = Math.max(
    countSignReversals(rollHistoryAfterTakeoff, 2.0),
    countSignReversals(rollRateHistoryAfterTakeoff, 18.0)
  );
  const pitchSignReversals = Math.max(
    countSignReversals(pitchHistoryAfterTakeoff, 2.0),
    countSignReversals(pitchRateHistoryAfterTakeoff, 18.0)
  );
  const meanRollDeg = trimSampleCount > 0 ? meanRollSum / trimSampleCount : 0;
  const meanPitchDeg = trimSampleCount > 0 ? meanPitchSum / trimSampleCount : 0;

  // Check motor throttle asymmetry (front vs rear, left vs right)
  const rearMax = Math.max(maxMotorThrottlePerSlotPct[0], maxMotorThrottlePerSlotPct[2]);
  const frontMax = Math.max(maxMotorThrottlePerSlotPct[1], maxMotorThrottlePerSlotPct[3]);
  const rightMax = Math.max(maxMotorThrottlePerSlotPct[0], maxMotorThrottlePerSlotPct[1]);
  const leftMax = Math.max(maxMotorThrottlePerSlotPct[2], maxMotorThrottlePerSlotPct[3]);
  const motorMaxSpreadPct = Math.max(
    Math.abs(rearMax - frontMax),
    Math.abs(rightMax - leftMax)
  );

  // Diagnose structured flight failure codes
  const failures: MultirotorFlightFailure[] = [];

  if (plant.hasFlightController === false) {
    failures.push({
      code: "flight-no-fc",
      severity: "error",
      title: "Cannot arm: no flight controller installed",
      message: "No flight controller was detected on the Quad-X assembly; motors remain disarmed.",
      rootCauseHint: "Install a flight controller (e.g., fc-f405-stack or esp32-devkit) and wire ESC signal leads.",
      triggerTimeS: 0,
    });
  }

  if (plant.hasBatteryPower === false) {
    failures.push({
      code: "flight-no-power",
      severity: "error",
      title: "No battery / XT60 power feed",
      message: "Pack power is unavailable because no battery is installed or its XT60 feed is disconnected.",
      rootCauseHint: "Install a LiPo pack and plug the XT60 lead into your PDB, 4-in-1 ESC, or arm ESCs.",
      triggerTimeS: 0,
    });
  }

  const unwiredIds = plant.unwiredMotorIds ?? [];
  if (unwiredIds.length > 0) {
    failures.push({
      code: "flight-motor-unwired",
      severity: "error",
      title: "Unwired motor(s) produce zero thrust",
      message: `Motors without ESC phase wiring (${unwiredIds.map((id) => id.toUpperCase()).join(", ")}) cannot spin and produce 0 N thrust.`,
      rootCauseHint: "Use Auto-Wire & Solder All (Quad-X) or solder/plug 3-phase U/V/W leads in the Drone Wiring Bench.",
      triggerTimeS: 0,
      metricValue: unwiredIds.length,
    });
  }

  if (firstFlipTimeS !== null) {
    failures.push({
      code: "flight-flip-on-takeoff",
      severity: "error",
      title: "Flip on takeoff detected",
      message: `Roll/pitch exceeded 55° at t=${firstFlipTimeS.toFixed(2)} s (peak roll ${peakRollDeg.toFixed(1)}°, pitch ${peakPitchDeg.toFixed(1)}°).`,
      rootCauseHint:
        "Check M1–M4 propeller CW/CCW spin parity, motor output ordering, and flight controller +X forward yaw arrow.",
      triggerTimeS: Number(firstFlipTimeS.toFixed(3)),
      metricValue: Number(peakTiltDeg.toFixed(1)),
    });
  }

  const cwCount = plant.motors.filter((m) => m.mountedSpin === "cw").length;
  const ccwCount = plant.motors.length - cwCount;
  const yawSpinTriggered =
    (highYawRateSamples * dtS >= 0.35 && peakYawRateDegS > 45) ||
    (peakYawDeg > 35 && peakYawRateDegS > 60) ||
    (cwCount !== ccwCount && peakYawRateDegS > 25);

  if (yawSpinTriggered) {
    failures.push({
      code: "flight-yaw-spin",
      severity: "error",
      title: "Uncontrolled yaw spin detected",
      message: `Peak yaw rate reached ${peakYawRateDegS.toFixed(1)}°/s (heading drift ${peakYawDeg.toFixed(1)}°, mounted spin parity ${cwCount} CW / ${ccwCount} CCW).`,
      rootCauseHint:
        "Verify diagonal CW/CCW prop parity (2 CW + 2 CCW) and equal motor/ESC thrust calibration.",
      triggerTimeS: firstYawSpinTimeS !== null ? Number(firstYawSpinTimeS.toFixed(3)) : null,
      metricValue: Number(peakYawRateDegS.toFixed(1)),
    });
  }

  if (
    firstFlipTimeS === null &&
    crashedAtS === null &&
    (maxAltitudeM < 0.08 || (plant.twr < 1.15 && maxAltitudeM < targetAltitudeM * 0.25))
  ) {
    failures.push({
      code: "flight-insufficient-thrust",
      severity: "error",
      title: "Insufficient thrust for liftoff",
      message: `Drone never cleared ground plane (max altitude ${maxAltitudeM.toFixed(2)} m, TWR ${plant.twr.toFixed(2)}:1).`,
      rootCauseHint:
        "Reduce AUW payload mass, install 4 matched motors and propellers, or step up battery/prop thrust headroom (target >= 1.8:1 TWR).",
      triggerTimeS: null,
      metricValue: Number(plant.twr.toFixed(2)),
    });
  }

  if (
    plant.hasBatteryPower !== false &&
    plant.hasFlightController !== false &&
    (firstBrownoutTimeS !== null ||
      minCellVoltageV < plant.battery.brownoutCellVoltageV)
  ) {
    failures.push({
      code: "flight-voltage-sag-brownout",
      severity: "error",
      title: "Battery voltage sag / brownout detected",
      message: `Pack voltage dropped to ${minPackVoltageV.toFixed(2)} V (${minCellVoltageV.toFixed(2)} V/cell, threshold ${plant.battery.brownoutCellVoltageV.toFixed(2)} V/cell).`,
      rootCauseHint:
        "Use a higher C-rating / lower internal-resistance LiPo pack, shorter thick XT60 leads, or reduce peak motor current draw.",
      triggerTimeS:
        firstBrownoutTimeS !== null ? Number(firstBrownoutTimeS.toFixed(3)) : null,
      metricValue: Number(minCellVoltageV.toFixed(2)),
    });
  }

  const comDriftDetected =
    maxAltitudeM >= 0.08 &&
    firstFlipTimeS === null &&
    (Math.abs(meanRollDeg) > 4.0 ||
      Math.abs(meanPitchDeg) > 4.0 ||
      plant.comCotOffsetPct > 8.0 ||
      (saturationPct > 5 && motorMaxSpreadPct > 15) ||
      motorMaxSpreadPct > 28);

  if (comDriftDetected) {
    failures.push({
      code: "flight-com-drift-tilt",
      severity: saturationPct > 5 || plant.comCotOffsetPct > 12 ? "error" : "warning",
      title: "Center-of-Mass drift & trim saturation",
      message: `CoM–CoT offset ${plant.comCotOffsetPct.toFixed(1)}% of wheelbase; mean tilt roll ${meanRollDeg.toFixed(1)}° / pitch ${meanPitchDeg.toFixed(1)}°, motor max spread ${motorMaxSpreadPct.toFixed(1)}% (saturation ${saturationPct.toFixed(1)}%).`,
      rootCauseHint:
        "Shift the battery pack and heavy payloads closer to the Quad-X stack center to equalize M1–M4 hover throttle.",
      triggerTimeS: null,
      metricValue: Number(motorMaxSpreadPct.toFixed(1)),
    });
  }

  const maxReversals = Math.max(rollSignReversals, pitchSignReversals);
  const oscDetected =
    maxAltitudeM >= 0.08 &&
    firstFlipTimeS === null &&
    (maxReversals >= 6 || (!plant.fcSoftMounted && maxReversals >= 4));

  if (oscDetected) {
    failures.push({
      code: "flight-pid-oscillation",
      severity: maxReversals >= 10 || !plant.fcSoftMounted ? "error" : "warning",
      title: "High-frequency PID attitude oscillation",
      message: `Detected ${rollSignReversals} roll / ${pitchSignReversals} pitch sign reversals after takeoff (FC soft-mount: ${plant.fcSoftMounted ? "yes" : "no"}).`,
      rootCauseHint:
        "Lower roll/pitch P/D gains (switch to Default or Calm preset) and soft-mount the flight controller on silicone grommets.",
      triggerTimeS: null,
      metricValue: maxReversals,
    });
  }

  // Classify final flight outcome
  let outcome: MultirotorFlightOutcome;
  if (crashedAtS !== null || firstFlipTimeS !== null) {
    outcome = "crashed";
  } else if (
    plant.hasBatteryPower === false ||
    plant.hasFlightController === false ||
    failures.some((f) => f.code === "flight-insufficient-thrust")
  ) {
    outcome = "no-liftoff";
  } else if (
    failures.length > 0 ||
    Math.abs(altitudeErrorM) > 0.35 ||
    peakTiltDeg > 18 ||
    saturationPct > 15
  ) {
    outcome = "degraded-hover";
  } else {
    outcome = "stable-hover";
  }

  const failureCodes: MultirotorFlightFailureCode[] = failures.map((f) => f.code);

  const sensorNotes: string[] = [];
  if (plant.sensors?.hasDownwardUltrasonic) {
    sensorNotes.push("Ultrasonic rangefinder active below 2 m for crisp low-altitude hold.");
  } else if (plant.sensors?.hasBarometer) {
    sensorNotes.push("BMP280 barometer active (lag + mild noise in outer altitude loop).");
  }
  if (plant.sensors?.hasExternalMpu6050) {
    sensorNotes.push("External MPU-6050 gyro bias/drift modeled.");
  }
  const hasActiveWind = Boolean(
    plant.windVectorMps &&
      (Math.abs(plant.windVectorMps[0]) > 0.2 ||
        Math.abs(plant.windVectorMps[1]) > 0.2)
  );
  if (hasActiveWind && !plant.sensors?.hasGpsMast) {
    sensorNotes.push(
      "No GPS mast installed: drone is vulnerable to horizontal position drift under crosswind."
    );
  }

  return {
    outcome,
    targetAltitudeM,
    durationS,
    dtS,
    pidPreset,
    faultPreset,
    twr: Number(plant.twr.toFixed(2)),
    massKg: Number(plant.massKg.toFixed(3)),
    maxAltitudeM: Number(maxAltitudeM.toFixed(3)),
    finalAltitudeM: Number(finalAltitudeM.toFixed(3)),
    altitudeErrorM: Number(altitudeErrorM.toFixed(3)),
    peakRollDeg: Number(peakRollDeg.toFixed(1)),
    peakPitchDeg: Number(peakPitchDeg.toFixed(1)),
    peakTiltDeg: Number(peakTiltDeg.toFixed(1)),
    peakYawDeg: Number(peakYawDeg.toFixed(1)),
    peakYawRateDegS: Number(peakYawRateDegS.toFixed(1)),
    minPackVoltageV: Number(minPackVoltageV.toFixed(2)),
    minCellVoltageV: Number(minCellVoltageV.toFixed(2)),
    nominalPackVoltageV: Number(plant.battery.nominalVoltageV.toFixed(2)),
    maxMotorThrottlePct: Number(maxMotorThrottlePct.toFixed(1)),
    maxMotorThrottlePerSlotPct: [
      Number(maxMotorThrottlePerSlotPct[0].toFixed(1)),
      Number(maxMotorThrottlePerSlotPct[1].toFixed(1)),
      Number(maxMotorThrottlePerSlotPct[2].toFixed(1)),
      Number(maxMotorThrottlePerSlotPct[3].toFixed(1)),
    ],
    saturationPct: Number(saturationPct.toFixed(1)),
    saturationEvents,
    rollSignReversals,
    pitchSignReversals,
    crashedAtS: crashedAtS !== null ? Number(crashedAtS.toFixed(3)) : null,
    airborneTimeS: Number(airborneTimeS.toFixed(3)),
    failures,
    failureCodes,
    samples,
    becContentionDetected: plant.becContentionDetected,
    unwiredMotorIds: plant.unwiredMotorIds,
    reversedPhaseMotorIds: plant.reversedPhaseMotorIds,
    ...(maneuver !== "hover" ? { maneuver } : {}),
    ...(plant.windVectorMps ? { windVectorMps: plant.windVectorMps } : {}),
    ...(plant.gustStrengthMps ? { gustStrengthMps: plant.gustStrengthMps } : {}),
    ...(plant.initialSocPct !== undefined ? { initialSocPct: plant.initialSocPct } : {}),
    ...(sensorNotes.length > 0 ? { sensorNotes } : {}),
  };
}
