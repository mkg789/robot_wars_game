/**
 * Pure 6-DoF quadcopter physics plant & cascaded PID attitude/altitude controller.
 *
 * Strictly decoupled from the 2D rover `simulationWorld.ts`, React, Three.js, and Zustand.
 * Uses deterministic fixed-timestep stepping (no Math.random()) and right-handed Y-up
 * pilot-perspective coordinates matching `multirotorFrame.ts`:
 *   +X = Forward (nose), +Y = Up (thrust), +Z = Right, -Z = Left
 */

import { resolvePartElectricalSpec } from "../../electrical/logic/electricalComponentAdapters";
import { evaluateMultirotorPhysics } from "../../robot-builder/logic/dronePhysics";
import {
  computeQuadXMotorLayout,
  isMultirotorFoundation,
  resolveMultirotorFrameConfig,
} from "../../robot-builder/logic/multirotorFrame";
import { compileRobotInertiaProfile } from "../../robot-builder/logic/robotInertia";
import type {
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../../robot-builder/types/robot.types";
import type { ElectricalConnection } from "../../electrical/types/electrical.types";
import { hardwareRegistry } from "../../../hardware/registry/hardwareRegistry";
import type {
  MultirotorBatteryPlantSpec,
  MultirotorFaultInjectionConfig,
  MultirotorManeuverId,
  MultirotorMotorPlantSpec,
  MultirotorPidConfig,
  MultirotorPidPresetId,
  MultirotorPlantConfig,
  MultirotorSensorSuiteFlags,
  MultirotorSimState,
  MultirotorSpinDirection,
  MultirotorStepResult,
  QuatWxyz,
  Vec3,
} from "../types/simulationMultirotor.types";

export const DEFAULT_MULTIROTOR_DT_S = 0.005; // 200 Hz fixed physics step
export const MULTIROTOR_GRAVITY_MPS2 = 9.81;
const MIN_INERTIA_KGM2 = 0.0015;
const DEFAULT_MOTOR_TAU_S = 0.032;
const DEFAULT_KQ_OVER_KT_M = 0.0125;
const DEFAULT_BROWNOUT_CELL_V = 3.3;

export const MULTIROTOR_PID_PRESETS: Readonly<
  Record<MultirotorPidPresetId, MultirotorPidConfig>
> = {
  calm: {
    altitude: { kp: 0.42, ki: 0.14, kd: 0.34, integralLimit: 0.45, outputLimit: 0.5 },
    roll: { kp: 0.42, ki: 0.05, kd: 0.22, integralLimit: 0.2, outputLimit: 0.35 },
    pitch: { kp: 0.42, ki: 0.05, kd: 0.22, integralLimit: 0.2, outputLimit: 0.35 },
    yaw: { kp: 0.32, ki: 0.06, kd: 0.08, integralLimit: 0.2, outputLimit: 0.25 },
    maxTiltSetpointRad: 0.35,
    maxYawRateRadS: 2.0,
  },
  default: {
    altitude: { kp: 0.62, ki: 0.22, kd: 0.46, integralLimit: 0.5, outputLimit: 0.55 },
    roll: { kp: 0.72, ki: 0.09, kd: 0.28, integralLimit: 0.25, outputLimit: 0.42 },
    pitch: { kp: 0.72, ki: 0.09, kd: 0.28, integralLimit: 0.25, outputLimit: 0.42 },
    yaw: { kp: 0.48, ki: 0.1, kd: 0.1, integralLimit: 0.2, outputLimit: 0.3 },
    maxTiltSetpointRad: 0.45,
    maxYawRateRadS: 2.5,
  },
  aggressive: {
    altitude: { kp: 0.95, ki: 0.3, kd: 0.52, integralLimit: 0.55, outputLimit: 0.65 },
    roll: { kp: 4.8, ki: 0.45, kd: 0.14, integralLimit: 0.35, outputLimit: 0.55 },
    pitch: { kp: 4.8, ki: 0.45, kd: 0.14, integralLimit: 0.35, outputLimit: 0.55 },
    yaw: { kp: 1.1, ki: 0.18, kd: 0.12, integralLimit: 0.25, outputLimit: 0.4 },
    maxTiltSetpointRad: 0.55,
    maxYawRateRadS: 3.5,
  },
};

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Deterministic LCG PRNG returning [0, 1). Never calls Math.random(). */
function nextSeededUniform(state: MultirotorSimState): number {
  state.rngState = (Math.imul(state.rngState, 1664525) + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

/** Zero-mean approximately Gaussian noise via sum of 3 centered uniforms (std ~= 1). */
function nextSeededUnitNoise(state: MultirotorSimState): number {
  const s =
    nextSeededUniform(state) +
    nextSeededUniform(state) +
    nextSeededUniform(state) -
    1.5;
  return s * 2; // variance = 3*(1/12)*4 = 1.0
}

export function normalizeQuaternion(q: QuatWxyz): [number, number, number, number] {
  const n = Math.hypot(q[0], q[1], q[2], q[3]);
  if (n < 1e-12 || !Number.isFinite(n)) return [1, 0, 0, 0];
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

/** Rotates body-frame vector v_b into world frame using quaternion q = (w, x, y, z). */
export function rotateBodyToWorld(q: QuatWxyz, v: Vec3): [number, number, number] {
  const [w, x, y, z] = q;
  const vx = v[0], vy = v[1], vz = v[2];
  // t = 2 * cross(q_xyz, v)
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx),
  ];
}

/**
 * Extracts right-handed pilot-perspective Euler angles (intrinsic Y-Z-X: yaw -> pitch -> roll)
 * from quaternion q = (w, x, y, z):
 *   +roll  = around +X (right wing down)
 *   +pitch = around +Z (nose up)
 *   +yaw   = around +Y (CCW from above / nose turns left)
 */
export function quaternionToPilotEulerRad(q: QuatWxyz): {
  rollRad: number;
  pitchRad: number;
  yawRad: number;
} {
  const [w, x, y, z] = q;
  // Rotation matrix entries needed for R = R_y(yaw) * R_z(pitch) * R_x(roll)
  const r00 = 1 - 2 * (y * y + z * z);
  const r10 = 2 * (x * y + w * z);
  const r20 = 2 * (x * z - w * y);
  const r11 = 1 - 2 * (x * x + z * z);
  const r12 = 2 * (y * z - w * x);

  const sinPitch = clamp(r10, -1, 1);
  const pitchRad = Math.asin(sinPitch);

  if (Math.abs(sinPitch) > 0.9995) {
    // Gimbal lock fallback
    const r02 = 2 * (x * z + w * y);
    const r22 = 1 - 2 * (x * x + y * y);
    return {
      rollRad: 0,
      pitchRad,
      yawRad: Math.atan2(r02, r22),
    };
  }

  return {
    rollRad: Math.atan2(-r12, r11),
    pitchRad,
    yawRad: Math.atan2(-r20, r00),
  };
}

/**
 * Pure right-hand-rule rotor force & torque calculation for one rotor.
 *   r x F = (x, 0, z) x (0, F, 0) = (-z*F, 0, x*F)
 *   Reaction yaw torque on body:
 *     CCW rotor -> -Y (CW from above)
 *     CW  rotor -> +Y (CCW from above)
 */
export function computeSingleRotorBodyWrench(params: {
  readonly positionFromComM: Vec3;
  readonly thrustN: number;
  readonly dragTorqueNm: number;
  readonly mountedSpin: MultirotorSpinDirection;
}): {
  readonly forceBodyN: Vec3;
  readonly thrustTorqueBodyNm: Vec3;
  readonly yawTorqueBodyNm: number;
  readonly totalTorqueBodyNm: Vec3;
} {
  const [rx, , rz] = params.positionFromComM;
  const fY = params.thrustN;
  const tx = -rz * fY;
  const tz = rx * fY;
  // Reaction torque opposes rotor spin around +Y: CW (-Y spin) -> +Y body torque; CCW (+Y spin) -> -Y body torque.
  const ty = params.mountedSpin === "cw" ? params.dragTorqueNm : -params.dragTorqueNm;
  return {
    forceBodyN: [0, fY, 0],
    thrustTorqueBodyNm: [tx, 0, tz],
    yawTorqueBodyNm: ty,
    totalTorqueBodyNm: [tx, ty, tz],
  };
}

/**
 * Betaflight Quad-X (Props-In) mixer mapping normalized [throttle, roll, pitch, yaw]
 * into M1..M4 commands [0..1] matching the exact pilot-perspective sign table:
 *   M1 Rear-Right  (-X, +Z, CCW): thr - roll - pitch - yaw
 *   M2 Front-Right (+X, +Z, CW ): thr - roll + pitch + yaw
 *   M3 Rear-Left   (-X, -Z, CW ): thr + roll - pitch + yaw
 *   M4 Front-Left  (+X, -Z, CCW): thr + roll + pitch - yaw
 */
export function mixQuadXCommands(
  throttle: number,
  rollCmd: number,
  pitchCmd: number,
  yawCmd: number
): {
  readonly commands: [number, number, number, number];
  readonly anySaturated: boolean;
} {
  const raw: [number, number, number, number] = [
    throttle - rollCmd - pitchCmd - yawCmd,
    throttle - rollCmd + pitchCmd + yawCmd,
    throttle + rollCmd - pitchCmd + yawCmd,
    throttle + rollCmd + pitchCmd - yawCmd,
  ];
  let anySaturated = false;
  const commands: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < 4; i += 1) {
    if (raw[i] < 0 || raw[i] > 1) anySaturated = true;
    commands[i] = clamp(raw[i], 0, 1);
  }
  return { commands, anySaturated };
}

function resolvePropKqOverKt(propPart: RobotPart | undefined): number {
  if (!propPart) return DEFAULT_KQ_OVER_KT_M;
  const mod = hardwareRegistry.resolveForPart(propPart);
  const curve = mod?.specs.propellerProfile?.propSpec.thrustCurve;
  if (!curve || curve.length === 0) return DEFAULT_KQ_OVER_KT_M;
  const last = curve[curve.length - 1];
  if (last.thrustN > 0.1 && last.torqueNm !== undefined && last.torqueNm > 0) {
    return clamp(last.torqueNm / last.thrustN, 0.005, 0.04);
  }
  return DEFAULT_KQ_OVER_KT_M;
}

export function buildMultirotorPlantConfig(params: {
  readonly foundation: FoundationConfig | null | undefined;
  readonly parts: readonly RobotPart[];
  readonly connections?: readonly RobotConnection[];
  readonly electricalConnections?: readonly ElectricalConnection[];
  readonly faults?: MultirotorFaultInjectionConfig;
  readonly windVectorMps?: readonly [number, number];
  readonly gustStrengthMps?: number;
  readonly initialSocPct?: number;
  readonly seed?: number;
}): MultirotorPlantConfig | null {
  const {
    foundation,
    parts,
    connections = [],
    electricalConnections,
    faults = {},
    windVectorMps,
    gustStrengthMps,
    initialSocPct,
    seed = 20260501,
  } = params;
  // Explicit contract: when electricalConnections is provided (even []), enforce strict
  // real-world wiring checks. When omitted (undefined), retain ideal defaults for low-level tests.
  const enforceWiring = electricalConnections !== undefined;
  const elecConns = electricalConnections ?? [];

  if (!foundation || !isMultirotorFoundation(foundation)) {
    return null;
  }

  const profile = evaluateMultirotorPhysics({
    foundation,
    parts,
    connections,
    electricalConnections: elecConns,
  });
  if (!profile) return null;

  const inertiaProfile = compileRobotInertiaProfile([...parts]);
  const cfg = resolveMultirotorFrameConfig(foundation);
  const quadSlots = computeQuadXMotorLayout(cfg);
  const partMap = new Map(parts.map((p) => [p.id, p]));

  const massKg = Math.max(0.1, profile.mass.totalAuwKg);
  const rawIxx = inertiaProfile.bodyMomentsOfInertia.ixx;
  const rawIyy = inertiaProfile.bodyMomentsOfInertia.iyy;
  const rawIzz = inertiaProfile.bodyMomentsOfInertia.izz;
  // Reasonable diagonal inertia clamps scaled to frame size when parts lack full geometry
  const fallbackTransverse = Math.max(MIN_INERTIA_KGM2, massKg * cfg.wheelbaseM * cfg.wheelbaseM * 0.08);
  const inertiaKgM2: Vec3 = [
    Math.max(MIN_INERTIA_KGM2, Number.isFinite(rawIxx) && rawIxx > 0 ? rawIxx : fallbackTransverse),
    Math.max(MIN_INERTIA_KGM2, Number.isFinite(rawIyy) && rawIyy > 0 ? rawIyy : fallbackTransverse * 1.65),
    Math.max(MIN_INERTIA_KGM2, Number.isFinite(rawIzz) && rawIzz > 0 ? rawIzz : fallbackTransverse),
  ];

  // Shift CoM if fault injects an explicit mass shift
  const comShift = faults.comOffsetShiftM ?? [0, 0, 0];
  const comX = profile.centerOfMassM[0] + comShift[0];
  const comY = profile.centerOfMassM[1] + comShift[1];
  const comZ = profile.centerOfMassM[2] + comShift[2];

  const unwiredMotorIds: Array<"m1" | "m2" | "m3" | "m4"> = [];
  const reversedPhaseMotorIds: Array<"m1" | "m2" | "m3" | "m4"> = [];

  const motorSpecs: MultirotorMotorPlantSpec[] = quadSlots.map((slot, idx) => {
    const slotReport = profile.parity.slots[idx];
    const motorPart = slotReport?.motorPartId ? partMap.get(slotReport.motorPartId) : undefined;
    const propPart = slotReport?.propPartId ? partMap.get(slotReport.propPartId) : undefined;
    const posX = motorPart ? motorPart.position[0] : slot.tipX;
    const posY = motorPart ? motorPart.position[1] : profile.centerOfThrustM[1];
    const posZ = motorPart ? motorPart.position[2] : slot.tipZ;

    // Inspect electrical wiring for this motor when strict wiring coupling is enabled
    const motorConns = motorPart
      ? elecConns.filter(
          (c) => c.sourcePartId === motorPart.id || c.targetPartId === motorPart.id
        )
      : [];
    const wired = enforceWiring ? Boolean(motorPart && motorConns.length > 0) : true;
    const phaseReversed = enforceWiring
      ? motorConns.some((c) => c.motorPhaseOrder === "acb")
      : false;
    if (enforceWiring && !wired) unwiredMotorIds.push(slot.id);
    if (phaseReversed) reversedPhaseMotorIds.push(slot.id);

    const kT = Math.max(0, slotReport?.maxThrustN ?? 0);
    const kQRatio = resolvePropKqOverKt(propPart);
    const kQ = kT * kQRatio;
    const physicalSpin: MultirotorSpinDirection =
      faults.overridePropSpins?.[slot.id] ??
      slotReport?.propSpin ??
      slot.spinDirection;
    const mountedSpin: MultirotorSpinDirection = phaseReversed
      ? physicalSpin === "cw"
        ? "ccw"
        : "cw"
      : physicalSpin;
    const faultThrustScale = clamp(faults.motorThrustScale?.[slot.id] ?? 1, -0.5, 1.5);
    const effectiveThrustScale = !wired
      ? 0
      : phaseReversed
        ? faultThrustScale * -0.25
        : faultThrustScale;

    return {
      id: slot.id,
      index: slot.index,
      positionFromComM: [posX - comX, posY - comY, posZ - comZ],
      expectedSpin: slot.spinDirection,
      mountedSpin,
      kT,
      kQ,
      maxCurrentA: Math.max(1, slotReport?.maxCurrentA ?? 12),
      tauS: DEFAULT_MOTOR_TAU_S,
      thrustScale: effectiveThrustScale,
      wired,
      phaseReversed,
    };
  });

  // Real-world battery & flight-controller presence checks when electricalConnections is provided
  const batteryPart = profile.electrical.batteryPartId
    ? partMap.get(profile.electrical.batteryPartId)
    : undefined;
  const hasBatteryConnection = Boolean(
    batteryPart &&
      elecConns.some(
        (c) =>
          c.connectionType !== "ground" &&
          (c.sourcePartId === batteryPart.id || c.targetPartId === batteryPart.id)
      )
  );
  const hasBatteryPower = enforceWiring ? Boolean(batteryPart && hasBatteryConnection) : true;
  const hasFlightController = enforceWiring
    ? parts.some((p) => p.type === "Controller")
    : true;
  const batteryMod = batteryPart ? hardwareRegistry.resolveForPart(batteryPart) : undefined;
  const batteryEng =
    batteryMod?.specs.engineeringSpec?.category === "battery"
      ? batteryMod.specs.engineeringSpec
      : undefined;
  const batteryElecSpec = batteryPart
    ? resolvePartElectricalSpec(batteryPart)?.batterySpec
    : undefined;

  const nominalVoltageV = hasBatteryPower
    ? Math.max(3.7, profile.electrical.batteryVoltageV)
    : 0;
  const cellCountS = Math.max(
    1,
    profile.electrical.batteryCellsS ?? Math.round((nominalVoltageV || 11.1) / 3.7)
  );
  const openCircuitVoltageV = hasBatteryPower
    ? batteryEng?.electrical?.fullyChargedVoltageV ??
      batteryElecSpec?.maxVoltageV ??
      cellCountS * 4.05
    : 0;
  // Use slightly settled resting voltage (92% between nominal and full -> realistic bench hover LiPo)
  const startOcvV = hasBatteryPower
    ? nominalVoltageV + (openCircuitVoltageV - nominalVoltageV) * 0.45
    : 0;
  const cutoffVoltageV = hasBatteryPower
    ? batteryEng?.electrical?.cutoffVoltageV ??
      batteryElecSpec?.minOperatingVoltageV ??
      cellCountS * 3.0
    : 0;
  const capacityMah = hasBatteryPower
    ? batteryEng?.electrical?.capacityMah ??
      batteryMod?.specs.batteryProfile?.capacityMah ??
      batteryElecSpec?.capacityMah ??
      2200
    : 0;
  const internalResistanceOhm = hasBatteryPower
    ? Math.max(
        0.002,
        faults.batteryInternalResistanceOhmOverride ??
          batteryEng?.electrical?.internalResistanceOhm ??
          batteryElecSpec?.internalResistanceOhm ??
          0.025
      )
    : 0;
  const continuousDischargeA =
    profile.electrical.batteryContDischargeA ?? Math.max(20, (capacityMah / 1000) * 25);
  const peakDischargeA =
    profile.electrical.batteryPeakDischargeA ?? continuousDischargeA * 1.8;

  const battery: MultirotorBatteryPlantSpec = {
    nominalVoltageV,
    openCircuitVoltageV: startOcvV,
    cutoffVoltageV,
    brownoutCellVoltageV: DEFAULT_BROWNOUT_CELL_V,
    cellCountS,
    capacityAh: Math.max(0.1, capacityMah / 1000),
    internalResistanceOhm,
    continuousDischargeA,
    peakDischargeA,
    extraLoadCurrentA: Math.max(0, faults.extraLoadCurrentA ?? 0),
    sagLimitV: faults.batterySagLimitV ?? null,
  };

  const fcSoftMounted =
    faults.fcSoftMountedOverride ?? profile.vibrationEmi.fcSoftMounted ?? true;
  // Rigidly mounted FC picks up substantially higher gyro vibration noise
  const baseGyroNoise = fcSoftMounted ? 0.004 : 0.28;
  const gyroNoiseStdRadS = Math.max(0, baseGyroNoise + (faults.extraGyroNoiseRadS ?? 0));

  const hasFcF405 = parts.some((p) => hardwareRegistry.resolveForPart(p)?.id === "fc-f405-stack");
  const sensors: MultirotorSensorSuiteFlags = {
    hasBarometer: parts.some((p) => {
      const m = hardwareRegistry.resolveForPart(p);
      return m?.id === "baro-bmp280" || m?.logic.sensorBehavior?.sensorKind === "barometer";
    }),
    hasDownwardUltrasonic: parts.some((p) => {
      const m = hardwareRegistry.resolveForPart(p);
      return m?.id === "ultrasonic-hc-sr04" || m?.logic.sensorBehavior?.sensorKind === "ultrasonic";
    }),
    hasExternalMpu6050:
      !hasFcF405 &&
      parts.some((p) => {
        const m = hardwareRegistry.resolveForPart(p);
        return m?.id === "imu-mpu6050";
      }),
    hasGpsMast: parts.some((p) => {
      const m = hardwareRegistry.resolveForPart(p);
      return m?.id === "gps-m8n-mast" || m?.logic.sensorBehavior?.sensorKind === "gps";
    }),
  };

  const hasWind =
    windVectorMps !== undefined &&
    (Math.abs(windVectorMps[0]) > 1e-6 || Math.abs(windVectorMps[1]) > 1e-6);
  const cleanGust =
    gustStrengthMps !== undefined && Number.isFinite(gustStrengthMps) && gustStrengthMps > 0
      ? gustStrengthMps
      : 0;
  const cleanInitialSocPct =
    initialSocPct !== undefined && Number.isFinite(initialSocPct)
      ? clamp(initialSocPct, 5, 100)
      : undefined;

  return {
    massKg,
    inertiaKgM2,
    motors: [motorSpecs[0], motorSpecs[1], motorSpecs[2], motorSpecs[3]],
    battery,
    linearDragCoeff: 0.28,
    angularDragCoeff: 0.018,
    gravityMps2: MULTIROTOR_GRAVITY_MPS2,
    fcSoftMounted,
    gyroNoiseStdRadS,
    fcYawOffsetRad: ((faults.fcYawOffsetDeg ?? 0) * Math.PI) / 180,
    motorOutputOrder: faults.swappedMotorOrder ?? [0, 1, 2, 3],
    idleCurrentA: Math.max(0.1, profile.propulsion.electronicsIdleCurrentA),
    seed: seed >>> 0,
    comCotOffsetPct: profile.comCotOffset.pctOfWheelbase,
    twr: hasBatteryPower && hasFlightController ? profile.propulsion.thrustToWeightRatio : 0,
    totalMaxThrustN: hasBatteryPower && hasFlightController ? profile.propulsion.totalMaxThrustN : 0,
    hasBatteryPower,
    hasFlightController,
    becContentionDetected: profile.electrical.becContentionDetected,
    unwiredMotorIds,
    reversedPhaseMotorIds,
    ...(hasWind ? { windVectorMps: [windVectorMps![0], windVectorMps![1]] as const } : {}),
    ...(cleanGust > 0 ? { gustStrengthMps: cleanGust } : {}),
    ...(cleanInitialSocPct !== undefined && cleanInitialSocPct < 100
      ? { initialSocPct: cleanInitialSocPct }
      : {}),
    sensors,
  };
}

export function evaluateManeuverSetpoints(
  maneuver: MultirotorManeuverId | undefined,
  timeS: number
): {
  readonly targetRollRad: number;
  readonly targetPitchRad: number;
  readonly targetYawRad: number;
} {
  if (!maneuver || maneuver === "hover") {
    return { targetRollRad: 0, targetPitchRad: 0, targetYawRad: 0 };
  }
  if (maneuver === "step-pitch-fwd") {
    // Negative pitch around +Z tilts thrust vector forward toward +X.
    const active = timeS >= 0.8 && timeS <= 2.2;
    return { targetRollRad: 0, targetPitchRad: active ? -0.18 : 0, targetYawRad: 0 };
  }
  if (maneuver === "step-roll-right") {
    // Positive roll around +X tilts thrust vector right toward +Z.
    const active = timeS >= 0.8 && timeS <= 2.2;
    return { targetRollRad: active ? 0.18 : 0, targetPitchRad: 0, targetYawRad: 0 };
  }
  // yaw-90: positive yaw around +Y (CCW from above) starting at t = 0.8 s.
  return {
    targetRollRad: 0,
    targetPitchRad: 0,
    targetYawRad: timeS >= 0.8 ? Math.PI / 2 : 0,
  };
}

export function createInitialMultirotorState(
  plant: MultirotorPlantConfig
): MultirotorSimState {
  const usesCustomSoc =
    plant.initialSocPct !== undefined && plant.initialSocPct < 100;
  const batterySoc = usesCustomSoc
    ? clamp(plant.initialSocPct! / 100, 0.05, 1)
    : 0.92;
  const startVoltageV =
    usesCustomSoc && plant.hasBatteryPower !== false
      ? plant.battery.cutoffVoltageV +
        (plant.battery.openCircuitVoltageV - plant.battery.cutoffVoltageV) *
          (0.3 + 0.7 * batterySoc)
      : plant.battery.openCircuitVoltageV;

  return {
    timeS: 0,
    positionM: [0, 0, 0],
    velocityMps: [0, 0, 0],
    quaternionWxyz: [1, 0, 0, 0],
    angularVelocityRadS: [0, 0, 0],
    motorSpeeds: [0, 0, 0, 0],
    motorCommands: [0, 0, 0, 0],
    batterySoc,
    packVoltageV: startVoltageV,
    totalCurrentA: plant.idleCurrentA,
    grounded: true,
    saturatedCount: 0,
    totalMotorCommandSamples: 0,
    rollRad: 0,
    pitchRad: 0,
    yawRad: 0,
    rngState: plant.seed === 0 ? 1 : plant.seed >>> 0,
    gustVelMps: [0, 0],
    baroAltM: 0,
  };
}

export interface PidLoopState {
  integral: number;
  prevError: number;
  hasPrev: boolean;
  filteredDeriv: number;
}

export function createPidLoopState(): PidLoopState {
  return {
    integral: 0,
    prevError: 0,
    hasPrev: false,
    filteredDeriv: 0,
  };
}

function stepPid(
  loop: PidLoopState,
  error: number,
  gains: MultirotorPidConfig["roll"],
  dtS: number,
  derivativeOverride?: number
): number {
  const safeDt = Math.max(1e-5, dtS);
  const iLimit = gains.integralLimit ?? 0.5;
  loop.integral = clamp(loop.integral + error * safeDt, -iLimit, iLimit);

  const rawDeriv =
    derivativeOverride !== undefined
      ? derivativeOverride
      : loop.hasPrev
        ? (error - loop.prevError) / safeDt
        : 0;
  // Light first-order low-pass filter on derivative term
  loop.filteredDeriv = loop.filteredDeriv * 0.65 + rawDeriv * 0.35;
  loop.prevError = error;
  loop.hasPrev = true;

  const out = gains.kp * error + gains.ki * loop.integral + gains.kd * loop.filteredDeriv;
  const oLimit = gains.outputLimit ?? 1;
  return clamp(out, -oLimit, oLimit);
}

export interface MultirotorControllerState {
  readonly altitude: PidLoopState;
  readonly roll: PidLoopState;
  readonly pitch: PidLoopState;
  readonly yaw: PidLoopState;
}

export function createMultirotorControllerState(): MultirotorControllerState {
  return {
    altitude: createPidLoopState(),
    roll: createPidLoopState(),
    pitch: createPidLoopState(),
    yaw: createPidLoopState(),
  };
}

export function estimateHoverThrottleCommand(plant: MultirotorPlantConfig): number {
  if (plant.totalMaxThrustN <= 1e-4) return 0.9;
  const weightN = plant.massKg * plant.gravityMps2;
  return clamp(Math.sqrt(weightN / plant.totalMaxThrustN), 0.15, 0.92);
}

/**
 * Advances the 6-DoF quadcopter simulation + cascaded PID controller by one fixed step `dtS`.
 * Mutates `state` and `ctrlState` in place for allocation-free stepping.
 */
export function stepMultirotorSimulation(params: {
  readonly plant: MultirotorPlantConfig;
  readonly state: MultirotorSimState;
  readonly ctrlState: MultirotorControllerState;
  readonly pidConfig: MultirotorPidConfig;
  readonly targetAltitudeM: number;
  readonly targetRollRad?: number;
  readonly targetPitchRad?: number;
  readonly targetYawRad?: number;
  readonly dtS: number;
}): MultirotorStepResult {
  const {
    plant,
    state,
    ctrlState,
    pidConfig,
    targetAltitudeM,
    targetRollRad = 0,
    targetPitchRad = 0,
    targetYawRad = 0,
    dtS,
  } = params;

  // 1. Sample gyro with deterministic vibration noise scaled by FC soft-mounting
  const nX = nextSeededUnitNoise(state) * plant.gyroNoiseStdRadS;
  const nY = nextSeededUnitNoise(state) * plant.gyroNoiseStdRadS;
  const nZ = nextSeededUnitNoise(state) * plant.gyroNoiseStdRadS;
  // Optional mild deterministic drift/bias when external MPU-6050 is used without fc-f405-stack
  const mpuBiasX = plant.sensors?.hasExternalMpu6050 ? 0.008 : 0;
  const mpuBiasY = plant.sensors?.hasExternalMpu6050 ? 0.005 : 0;
  const mpuBiasZ = plant.sensors?.hasExternalMpu6050 ? -0.006 : 0;
  const wxMeasBody = state.angularVelocityRadS[0] + nX + mpuBiasX;
  const wyMeasBody = state.angularVelocityRadS[1] + nY + mpuBiasY;
  const wzMeasBody = state.angularVelocityRadS[2] + nZ + mpuBiasZ;

  // Rotate measured attitude/rates into the FC mounting frame if FC yaw offset fault is injected
  const cosFc = Math.cos(plant.fcYawOffsetRad);
  const sinFc = Math.sin(plant.fcYawOffsetRad);
  const wxFc = cosFc * wxMeasBody - sinFc * wzMeasBody;
  const wyFc = wyMeasBody;
  const wzFc = sinFc * wxMeasBody + cosFc * wzMeasBody;

  const rollErrBody = targetRollRad - state.rollRad;
  const pitchErrBody = targetPitchRad - state.pitchRad;
  const rollErrFc = cosFc * rollErrBody - sinFc * pitchErrBody;
  const pitchErrFc = sinFc * rollErrBody + cosFc * pitchErrBody;

  // Wrap yaw error to [-pi, pi]
  let yawErr = targetYawRad - state.yawRad;
  while (yawErr > Math.PI) yawErr -= Math.PI * 2;
  while (yawErr < -Math.PI) yawErr += Math.PI * 2;

  // 2. Outer loop: altitude hold PID -> collective throttle command [0..1]
  // Only consume RNG / apply lag when baro-bmp280 or downward ultrasonic sensor is installed,
  // keeping default ideal baselines bit-identical.
  let measuredAltitudeM = state.positionM[1];
  if (plant.sensors?.hasDownwardUltrasonic && state.positionM[1] < 2.0) {
    measuredAltitudeM =
      state.positionM[1] + nextSeededUnitNoise(state) * 0.006;
    state.baroAltM = measuredAltitudeM;
  } else if (plant.sensors?.hasBarometer) {
    const baroLagAlpha = 1 - Math.exp(-dtS / 0.08);
    const prevBaro = state.baroAltM ?? state.positionM[1];
    state.baroAltM =
      prevBaro +
      (state.positionM[1] + nextSeededUnitNoise(state) * 0.02 - prevBaro) *
        baroLagAlpha;
    measuredAltitudeM = state.baroAltM;
  }
  const altError = targetAltitudeM - measuredAltitudeM;
  const baseHover = pidConfig.baseHoverThrottle ?? estimateHoverThrottleCommand(plant);
  // Soft takeoff ramp over first 0.25 s avoids artificial vertical impulse on step 0
  const ramp = clamp(state.timeS / 0.25, 0.25, 1);
  const altAdjust = stepPid(
    ctrlState.altitude,
    altError,
    pidConfig.altitude,
    dtS,
    -state.velocityMps[1]
  );
  // Tilt compensation keeps vertical lift steady during slight lean
  const tiltCos = Math.max(0.5, Math.cos(state.rollRad) * Math.cos(state.pitchRad));
  const collectiveThrottle = clamp(((baseHover + altAdjust) / tiltCos) * ramp, 0, 1);

  // 3. Inner loop: roll/pitch/yaw PID using FC-frame errors & noisy gyro derivative damping.
  // Scale attitude torque outputs by body inertia relative to the 450 mm reference frame
  // so compact lightweight frames (e.g., 250 mm 5-inch quads) remain well-damped instead of
  // over-correcting with 450 mm gains.
  const rollScale = clamp(plant.inertiaKgM2[0] / 0.011, 0.15, 2.0);
  const pitchScale = clamp(plant.inertiaKgM2[2] / 0.011, 0.15, 2.0);
  const yawScale = clamp(plant.inertiaKgM2[1] / 0.021, 0.15, 2.0);
  const uRoll = stepPid(ctrlState.roll, rollErrFc, pidConfig.roll, dtS, -wxFc) * rollScale;
  const uPitch = stepPid(ctrlState.pitch, pitchErrFc, pidConfig.pitch, dtS, -wzFc) * pitchScale;
  const uYaw = stepPid(ctrlState.yaw, yawErr, pidConfig.yaw, dtS, -wyFc) * yawScale;

  // 4. Quad-X Mixer (+ optional swapped motor-order fault)
  const mixed = mixQuadXCommands(collectiveThrottle, uRoll, uPitch, uYaw);
  const mappedCmds: [number, number, number, number] = [
    mixed.commands[plant.motorOutputOrder[0]],
    mixed.commands[plant.motorOutputOrder[1]],
    mixed.commands[plant.motorOutputOrder[2]],
    mixed.commands[plant.motorOutputOrder[3]],
  ];
  state.motorCommands = mappedCmds;
  state.totalMotorCommandSamples += 1;
  if (mixed.anySaturated && !state.grounded) {
    state.saturatedCount += 1;
  }

  // 5. Battery terminal voltage sag & motor electrical current draw
  const powered = plant.hasBatteryPower !== false && plant.hasFlightController !== false;
  const voltRatio =
    powered && plant.battery.nominalVoltageV > 0
      ? clamp(state.packVoltageV / plant.battery.nominalVoltageV, 0.35, 1.35)
      : 0;
  let totalThrustBodyY = 0;
  let totalTorqueX = 0;
  let totalTorqueY = 0;
  let totalTorqueZ = 0;
  let motorCurrentSumA = 0;
  const motorThrustsN: [number, number, number, number] = [0, 0, 0, 0];
  const motorYawTorquesNm: [number, number, number, number] = [0, 0, 0, 0];

  for (let i = 0; i < 4; i += 1) {
    const m = plant.motors[i];
    const targetSpeed = clamp(mappedCmds[i] * voltRatio, 0, 1.25);
    const alpha = 1 - Math.exp(-dtS / Math.max(1e-3, m.tauS));
    state.motorSpeeds[i] += (targetSpeed - state.motorSpeeds[i]) * alpha;

    const omega = state.motorSpeeds[i];
    const omega2 = omega * omega;
    const thrustN = m.kT * omega2 * m.thrustScale;
    const dragNm = m.kQ * omega2;
    const wrench = computeSingleRotorBodyWrench({
      positionFromComM: m.positionFromComM,
      thrustN,
      dragTorqueNm: dragNm,
      mountedSpin: m.mountedSpin,
    });

    motorThrustsN[i] = thrustN;
    motorYawTorquesNm[i] = wrench.yawTorqueBodyNm;
    totalThrustBodyY += wrench.forceBodyN[1];
    totalTorqueX += wrench.totalTorqueBodyNm[0];
    totalTorqueY += wrench.totalTorqueBodyNm[1];
    totalTorqueZ += wrench.totalTorqueBodyNm[2];
    motorCurrentSumA += m.maxCurrentA * Math.pow(Math.max(0, omega), 2.15);
  }

  const totalCurrentA = powered
    ? motorCurrentSumA + plant.idleCurrentA + plant.battery.extraLoadCurrentA
    : 0;
  state.totalCurrentA = totalCurrentA;
  const socDrop =
    powered && plant.battery.capacityAh > 0
      ? (totalCurrentA * dtS) / (plant.battery.capacityAh * 3600)
      : 0;
  state.batterySoc = clamp(state.batterySoc - socDrop, 0, 1);
  // Open-circuit voltage drops gently with SoC; internal resistance causes immediate sag under load
  const ocvNow = powered
    ? plant.battery.cutoffVoltageV +
      (plant.battery.openCircuitVoltageV - plant.battery.cutoffVoltageV) *
        (0.3 + 0.7 * state.batterySoc)
    : 0;
  let terminalV = powered
    ? ocvNow - totalCurrentA * plant.battery.internalResistanceOhm
    : 0;
  // Additional sag penalty if current exceeds battery C-rating continuous limit
  if (powered && totalCurrentA > plant.battery.continuousDischargeA) {
    const excessA = totalCurrentA - plant.battery.continuousDischargeA;
    terminalV -= excessA * plant.battery.internalResistanceOhm * 1.6;
  }
  if (powered && plant.battery.sagLimitV !== null) {
    terminalV = Math.min(terminalV, plant.battery.sagLimitV);
  }
  state.packVoltageV = Math.max(0, terminalV);

  // 6. Rigid-body translational dynamics (world frame)
  // Optional steady crosswind + deterministic seeded gusts (only consumes RNG when gustStrengthMps > 0)
  const windX = plant.windVectorMps?.[0] ?? 0;
  const windZ = plant.windVectorMps?.[1] ?? 0;
  let gustX = 0;
  let gustZ = 0;
  if (plant.gustStrengthMps && plant.gustStrengthMps > 0) {
    const prev = state.gustVelMps ?? [0, 0];
    const gustAlpha = 1 - Math.exp(-dtS / 0.35);
    gustX = prev[0] + (nextSeededUnitNoise(state) * plant.gustStrengthMps - prev[0]) * gustAlpha;
    gustZ = prev[1] + (nextSeededUnitNoise(state) * plant.gustStrengthMps - prev[1]) * gustAlpha;
    state.gustVelMps = [gustX, gustZ];
  }
  const relVx = state.velocityMps[0] - (windX + gustX);
  const relVz = state.velocityMps[2] - (windZ + gustZ);
  const thrustWorld = rotateBodyToWorld(state.quaternionWxyz, [0, totalThrustBodyY, 0]);
  const fxWorld = thrustWorld[0] - plant.linearDragCoeff * relVx;
  const fyWorld =
    thrustWorld[1] - plant.massKg * plant.gravityMps2 - plant.linearDragCoeff * state.velocityMps[1];
  const fzWorld = thrustWorld[2] - plant.linearDragCoeff * relVz;

  state.velocityMps[0] += (fxWorld / plant.massKg) * dtS;
  state.velocityMps[1] += (fyWorld / plant.massKg) * dtS;
  state.velocityMps[2] += (fzWorld / plant.massKg) * dtS;

  state.positionM[0] += state.velocityMps[0] * dtS;
  state.positionM[1] += state.velocityMps[1] * dtS;
  state.positionM[2] += state.velocityMps[2] * dtS;

  // Ground plane clamp at y >= 0
  if (state.positionM[1] <= 0) {
    state.positionM[1] = 0;
    if (state.velocityMps[1] < 0) {
      state.velocityMps[1] = 0;
    }
    state.grounded = true;
    // Ground friction damps horizontal slide when sitting on skids
    state.velocityMps[0] *= Math.exp(-12 * dtS);
    state.velocityMps[2] *= Math.exp(-12 * dtS);
    // Ground reaction prevents tipping past skid clearance unless thrust exceeds weight significantly
    if (fyWorld <= 0) {
      state.angularVelocityRadS[0] *= Math.exp(-10 * dtS);
      state.angularVelocityRadS[2] *= Math.exp(-10 * dtS);
    }
  } else {
    state.grounded = false;
  }

  // 7. Rigid-body rotational dynamics (Euler equations in body frame with diagonal inertia)
  const [ixx, iyy, izz] = plant.inertiaKgM2;
  const [wx, wy, wz] = state.angularVelocityRadS;
  const damp = plant.angularDragCoeff;
  const tauX = totalTorqueX - damp * wx;
  const tauY = totalTorqueY - damp * wy;
  const tauZ = totalTorqueZ - damp * wz;

  const dwx = (tauX - (izz - iyy) * wy * wz) / ixx;
  const dwy = (tauY - (ixx - izz) * wz * wx) / iyy;
  const dwz = (tauZ - (iyy - ixx) * wx * wy) / izz;

  const nextWx = clamp(wx + dwx * dtS, -25, 25);
  const nextWy = clamp(wy + dwy * dtS, -25, 25);
  const nextWz = clamp(wz + dwz * dtS, -25, 25);
  state.angularVelocityRadS = [nextWx, nextWy, nextWz];

  // Integrate orientation quaternion: dq/dt = 0.5 * q (x) (0, nextWx, nextWy, nextWz)
  const [qw, qx, qy, qz] = state.quaternionWxyz;
  const dqW = 0.5 * (-qx * nextWx - qy * nextWy - qz * nextWz);
  const dqX = 0.5 * (qw * nextWx + qy * nextWz - qz * nextWy);
  const dqY = 0.5 * (qw * nextWy - qx * nextWz + qz * nextWx);
  const dqZ = 0.5 * (qw * nextWz + qx * nextWy - qy * nextWx);
  state.quaternionWxyz = normalizeQuaternion([
    qw + dqW * dtS,
    qx + dqX * dtS,
    qy + dqY * dtS,
    qz + dqZ * dtS,
  ]);

  const euler = quaternionToPilotEulerRad(state.quaternionWxyz);
  state.rollRad = euler.rollRad;
  state.pitchRad = euler.pitchRad;
  state.yawRad = euler.yawRad;
  state.timeS += dtS;

  return {
    forcesWorldN: [fxWorld, fyWorld, fzWorld],
    torquesBodyNm: [tauX, tauY, tauZ],
    motorThrustsN,
    motorYawTorquesNm,
    motorCommands: mappedCmds,
    collectiveThrottle,
    anyMotorSaturated: mixed.anySaturated,
    gyroSampleRadS: [wxFc, wyFc, wzFc],
  };
}
