import { beforeEach, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { assembleConfiguredRobotFixture } from "../../../../tests/fixtures/robotFixtures";
import { useRobotStore } from "../../../store/robotStore";
import RoboticsTelemetrySection from "../../../components/simulation/RoboticsTelemetrySection";
import {
  createRectangularArena,
  createRectangularSurfaceZone,
} from "../../simulation/logic/arenaModel";
import { SimulationWorld } from "../../simulation/logic/simulationWorld";
import type {
  DifferentialDriveOdometryState,
  RobotProgramStepContext,
} from "../types/control.types";
import type { ImuData, SensorReadResult } from "../types/sensor.types";
import { createDifferentialDriveModel } from "./differentialDriveControl";
import { DifferentialDriveOdometryTracker } from "./differentialDriveOdometry";
import {
  createInitialLocalizationSession,
  normalizeLocalizationHeading,
  SensorFusionLocalizationTracker,
  stepSensorFusionLocalization,
} from "./sensorFusionLocalization";

function installEncoders() {
  const store = useRobotStore.getState();
  const leftId = store.installElectricalCatalogueItem("elec-quadrature-encoder", {
    position: [0, 0.1, 0.25],
  })!;
  const rightId = useRobotStore
    .getState()
    .installElectricalCatalogueItem("elec-quadrature-encoder", {
      position: [0, 0.1, -0.25],
    })!;
  return { leftId, rightId };
}

function buildLocalizationWorld(options?: {
  readonly withEncoders?: boolean;
  readonly withImu?: boolean;
  readonly withAccelOnly?: boolean;
  readonly withUltrasonic?: boolean;
  readonly imuRotationY?: number;
  readonly initialPose?: { readonly x?: number; readonly z?: number; readonly heading?: number };
  readonly arena?: ReturnType<typeof createRectangularArena>;
}) {
  const ids = assembleConfiguredRobotFixture({ drivetrainType: "differential-2" });
  const encIds = options?.withEncoders !== false ? installEncoders() : null;

  let imuId: string | null = null;
  if (options?.withImu) {
    imuId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-mpu6050-imu", {
        position: [0, 0.12, 0],
      })!;
    if (options.imuRotationY !== undefined) {
      useRobotStore
        .getState()
        .updatePartTransform(imuId, [0, 0.12, 0], [0, options.imuRotationY, 0]);
    }
  } else if (options?.withAccelOnly) {
    imuId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-adxl345-accel", {
        position: [0, 0.12, 0],
      })!;
  }

  let ultrasonicId: string | null = null;
  if (options?.withUltrasonic) {
    ultrasonicId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-hcsr04-ultrasonic", {
        position: [0.35, 0.15, 0],
      })!;
  }

  const st = useRobotStore.getState();
  const world = SimulationWorld.fromAssembly({
    parts: st.parts,
    connections: st.connections,
    drivetrain: st.drivetrain,
    foundation: st.foundation,
    electricalConnections: st.electricalConnections,
    arena: options?.arena,
    initialPose: options?.initialPose,
  }).world!;

  return { world, ids, encIds, imuId, ultrasonicId };
}

function makeReadyImuReading(params: {
  readonly headingRadians: number;
  readonly yawRateRadPerSec: number;
  readonly timestampSeconds: number;
  readonly sensorId?: string;
}): SensorReadResult<ImuData> {
  return {
    ok: true,
    status: "ready",
    sensorId: params.sensorId ?? "imu-1",
    sensorName: "MPU-6050",
    sensorKind: "imu",
    timestampSeconds: params.timestampSeconds,
    assumptions: [],
    data: {
      headingRadians: params.headingRadians,
      headingDegrees: (params.headingRadians * 180) / Math.PI,
      yawRateRadPerSec: params.yawRateRadPerSec,
      yawRateDegPerSec: (params.yawRateRadPerSec * 180) / Math.PI,
      longitudinalAccelerationMps2: 0,
      lateralAccelerationMps2: 0,
      angularAccelerationRadPerSec2: 0,
    },
  };
}

function makeManualOdoState(params: {
  readonly xMeters?: number;
  readonly zMeters?: number;
  readonly headingRadians?: number;
  readonly linearMeters?: number;
  readonly angularRadians?: number;
  readonly linearVelocityMps?: number;
  readonly angularVelocityRadPerSec?: number;
  readonly dtSeconds?: number;
  readonly updateCount: number;
  readonly timestampSeconds: number;
}): DifferentialDriveOdometryState {
  const heading = normalizeLocalizationHeading(params.headingRadians ?? 0);
  return {
    isValid: true,
    status: "ready",
    pose: {
      xMeters: params.xMeters ?? 0,
      zMeters: params.zMeters ?? 0,
      headingRadians: heading,
      headingDegrees: (heading * 180) / Math.PI,
    },
    velocity: {
      linearVelocityMps: params.linearVelocityMps ?? 0,
      angularVelocityRadPerSec: params.angularVelocityRadPerSec ?? 0,
    },
    leftDistanceMeters: 0,
    rightDistanceMeters: 0,
    traveledDistanceMeters: Math.abs(params.linearMeters ?? 0),
    leftChannel: { encoderCount: 1, readyCount: 1, cumulativeRadians: 0 },
    rightChannel: { encoderCount: 1, readyCount: 1, cumulativeRadians: 0 },
    lastStep: {
      leftRadians: 0,
      rightRadians: 0,
      leftMeters: params.linearMeters ?? 0,
      rightMeters: params.linearMeters ?? 0,
      linearMeters: params.linearMeters ?? 0,
      angularRadians: params.angularRadians ?? 0,
      dtSeconds: params.dtSeconds ?? 0.05,
    },
    updateCount: params.updateCount,
    timestampSeconds: params.timestampSeconds,
    warnings: [],
  };
}

describe("Phase 9.8: Sensor-Aided Localization (IMU + Encoder Fusion)", () => {
  beforeEach(() => {
    useRobotStore.getState().startNewBuild();
  });

  it("supports encoder-only baseline fallback without inventing IMU data and rejects missing required IMU when configured", () => {
    const { world } = buildLocalizationWorld({ withImu: false });
    const initialLoc = world.getLocalizationState();
    expect(initialLoc.isValid).toBe(true);
    expect(initialLoc.status).toBe("encoder-only");
    expect(initialLoc.imuStatus).toBe("not-installed");
    expect(initialLoc.imuUsed).toBe(false);
    expect(initialLoc.diagnostics.rawImuHeadingRadians).toBeNull();

    world.start();
    world.getControlApi().setDifferentialPower(0.7, 0.25);
    for (let i = 0; i < 45; i++) {
      world.stepFrame(1 / 60);
    }

    const odo = world.getOdometryState();
    const loc = world.getLocalizationState();
    expect(loc.status).toBe("encoder-only");
    expect(loc.imuUsed).toBe(false);
    expect(loc.pose.xMeters).toBeCloseTo(odo.pose.xMeters, 6);
    expect(loc.pose.zMeters).toBeCloseTo(odo.pose.zMeters, 6);
    expect(loc.pose.headingRadians).toBeCloseTo(odo.pose.headingRadians, 6);

    // Accelerometer-only sensor must NOT be treated as a yaw IMU heading source
    useRobotStore.getState().startNewBuild();
    const { world: accelWorld } = buildLocalizationWorld({ withAccelOnly: true });
    expect(accelWorld.getLocalizationState().status).toBe("encoder-only");
    expect(accelWorld.getLocalizationState().imuStatus).toBe("unavailable-unsupported");
    expect(accelWorld.getLocalizationState().imuUsed).toBe(false);

    // Enabling requireImu invalidates localization cleanly when IMU is missing
    const strictState = accelWorld.configureLocalization({ requireImu: true });
    expect(strictState.isValid).toBe(false);
    expect(strictState.status).toBe("unavailable-imu");
    expect(strictState.imuUsed).toBe(false);
  });

  it("improves heading and trajectory estimation using IMU complementary fusion under encoder rotational slip while preserving raw odometry", () => {
    // 1. Pure complementary fusion unit test with simulated rotational slip (encoders report 40% of actual turn rate)
    const dt = 0.05;
    const trueAngularVel = 1.0; // 1 rad/s CCW -> turns +1.0 rad over 1s
    const encoderReportedScale = 0.4; // wheels slip -> encoder thinks it turned 0.4 rad
    const speedMps = 0.8;

    const tracker = new SensorFusionLocalizationTracker({
      initialPose: { xMeters: 0, zMeters: 0, headingRadians: 0 },
      odometry: makeManualOdoState({ updateCount: 0, timestampSeconds: 0 }),
      imu: makeReadyImuReading({
        headingRadians: 0,
        yawRateRadPerSec: 0,
        timestampSeconds: 0,
      }),
      fusionOptions: {
        complementaryTimeConstantSeconds: 0.06,
        imuYawRateWeight: 0.75,
      },
      timestampSeconds: 0,
    });

    let trueHeading = 0;
    let trueX = 0;
    let trueZ = 0;
    let encHeading = 0;
    for (let k = 1; k <= 20; k++) {
      const t = k * dt;
      const dThetaTrue = trueAngularVel * dt;
      const midTrue = trueHeading + dThetaTrue * 0.5;
      trueX += speedMps * dt * Math.cos(midTrue);
      trueZ += speedMps * dt * Math.sin(midTrue);
      trueHeading += dThetaTrue;

      const dThetaEnc = dThetaTrue * encoderReportedScale;
      encHeading += dThetaEnc;

      tracker.update({
        odometry: makeManualOdoState({
          headingRadians: encHeading,
          linearMeters: speedMps * dt,
          angularRadians: dThetaEnc,
          linearVelocityMps: speedMps,
          angularVelocityRadPerSec: trueAngularVel * encoderReportedScale,
          dtSeconds: dt,
          updateCount: k,
          timestampSeconds: t,
        }),
        imu: makeReadyImuReading({
          headingRadians: normalizeLocalizationHeading(trueHeading),
          yawRateRadPerSec: trueAngularVel,
          timestampSeconds: t,
        }),
        timestampSeconds: t,
      });
    }

    const fused = tracker.getState();
    expect(fused.isValid).toBe(true);
    expect(fused.status).toBe("fused");
    expect(fused.imuUsed).toBe(true);
    // Raw encoder heading drifted to ~0.4 rad vs 1.0 rad truth; fused tracks ~1.0 rad accurately!
    expect(Math.abs(encHeading - trueHeading)).toBeGreaterThan(0.5);
    expect(Math.abs(fused.pose.headingRadians - trueHeading)).toBeLessThan(0.02);
    expect(Math.hypot(fused.pose.xMeters - trueX, fused.pose.zMeters - trueZ)).toBeLessThan(0.03);

    // 2. Full SimulationWorld low-grip zone turn where real drivetrain physics exhibits wheel slip!
    const lowGripArena = createRectangularArena({
      id: "low-grip-imu-arena",
      name: "Low Grip Turn Arena",
      lengthM: 12,
      widthM: 12,
      surfaceZones: [
        createRectangularSurfaceZone({
          id: "entire-low-grip",
          name: "Ice Zone",
          center: { x: 0, z: 0 },
          sizeX: 10,
          sizeZ: 10,
          surface: "low-grip",
          priority: 2,
        }),
      ],
    });
    const { world } = buildLocalizationWorld({
      withImu: true,
      arena: lowGripArena,
    });
    world.start();
    // High asymmetric differential command causes real traction-limited wheel slip in drivetrainDynamics
    world.getControlApi().setDifferentialPower(1.0, -1.0);
    for (let i = 0; i < 60; i++) {
      world.stepFrame(1 / 60);
    }

    const truth = world.getRenderPose();
    const rawOdo = world.getOdometryState();
    const fusedWorld = world.getLocalizationState();

    // Verify wheel slip actually made raw encoder odometry heading diverge from ground truth
    const rawHeadingErr = Math.abs(
      normalizeLocalizationHeading(rawOdo.pose.headingRadians - truth.headingRadians)
    );
    const fusedHeadingErr = Math.abs(
      normalizeLocalizationHeading(fusedWorld.pose.headingRadians - truth.headingRadians)
    );
    expect(rawHeadingErr).toBeGreaterThan(0.05);
    expect(fusedWorld.status).toBe("fused");
    expect(fusedHeadingErr).toBeLessThan(0.01);
    // Raw odometry remains preserved independently for diagnostics
    expect(fusedWorld.diagnostics.encoderHeadingRadians).toBeCloseTo(
      rawOdo.pose.headingRadians,
      6
    );
  });

  it("handles ±π heading wraparound smoothly in both directions without discontinuities", () => {
    const dt = 0.05;
    // Crossing +pi -> -pi (CCW from 2.95 rad)
    const tracker = new SensorFusionLocalizationTracker({
      initialPose: { xMeters: 0, zMeters: 0, headingRadians: 2.95 },
      odometry: makeManualOdoState({ headingRadians: 2.95, updateCount: 0, timestampSeconds: 0 }),
      imu: makeReadyImuReading({
        headingRadians: 2.95,
        yawRateRadPerSec: 1.0,
        timestampSeconds: 0,
      }),
      timestampSeconds: 0,
    });

    let heading = 2.95;
    let prevCont = tracker.getState().continuousHeadingRadians;
    for (let k = 1; k <= 12; k++) {
      const t = k * dt;
      heading += 0.05;
      const wrapped = normalizeLocalizationHeading(heading);
      const next = tracker.update({
        odometry: makeManualOdoState({
          headingRadians: wrapped,
          linearMeters: 0,
          angularRadians: 0.05,
          angularVelocityRadPerSec: 1.0,
          dtSeconds: dt,
          updateCount: k,
          timestampSeconds: t,
        }),
        imu: makeReadyImuReading({
          headingRadians: wrapped,
          yawRateRadPerSec: 1.0,
          timestampSeconds: t,
        }),
        timestampSeconds: t,
      });
      // Continuous heading must advance strictly smoothly ~+0.05 per step across +pi seam
      expect(next.continuousHeadingRadians - prevCont).toBeCloseTo(0.05, 3);
      expect(next.pose.headingRadians).toBeGreaterThan(-Math.PI);
      expect(next.pose.headingRadians).toBeLessThanOrEqual(Math.PI);
      expect(Math.abs(next.velocity.angularVelocityRadPerSec - 1.0)).toBeLessThan(0.05);
      prevCont = next.continuousHeadingRadians;
    }
    expect(tracker.getState().pose.headingRadians).toBeLessThan(-2.5);
    expect(tracker.getState().continuousHeadingRadians).toBeCloseTo(3.55, 2);

    // Spin back CW across -pi -> +pi in SimulationWorld
    const { world } = buildLocalizationWorld({
      withImu: true,
      initialPose: { x: 0, z: 0, heading: -3.0 },
    });
    world.resetLocalization({ xMeters: 0, zMeters: 0, headingRadians: -3.0 });
    world.start();
    world.getControlApi().setDifferentialPower(0.6, -0.6); // CW -> decreases heading past -pi
    for (let i = 0; i < 15; i++) {
      world.stepFrame(1 / 60);
    }
    const afterCw = world.getLocalizationState();
    expect(afterCw.continuousHeadingRadians).toBeLessThan(-Math.PI);
    expect(afterCw.pose.headingRadians).toBeGreaterThan(2.0);
  });

  it("compensates IMU mounting yaw offset accurately from SensorDescriptor metadata", () => {
    // Rotate IMU in Three.js by -PI/2 -> sensor mountYawOffsetRadians = +PI/2 relative to chassis +X
    const { world } = buildLocalizationWorld({
      withImu: true,
      imuRotationY: -Math.PI / 2,
    });

    const imuAtStart = world.getControlApi().readImu();
    expect(imuAtStart.ok).toBe(true);
    // Physical sensor reads +PI/2 when robot body faces 0
    expect(imuAtStart.data!.headingRadians).toBeCloseTo(Math.PI / 2, 5);

    const locAtStart = world.getLocalizationState();
    expect(locAtStart.status).toBe("fused");
    expect(locAtStart.diagnostics.imuMountYawOffsetRadians).toBeCloseTo(Math.PI / 2, 5);
    expect(locAtStart.diagnostics.compensatedImuHeadingRadians).toBeCloseTo(0, 5);
    expect(locAtStart.pose.headingRadians).toBeCloseTo(0, 5);

    // Rotate chassis CCW ~3/4 turn (crossing raw sensor +pi/-pi wrap too)
    world.start();
    world.turnToHeading(Math.PI * 0.75, {
      headingToleranceRadians: 0.04,
      angularVelocityToleranceRadPerSec: 0.12,
      timeoutSeconds: 8,
    });
    for (let i = 0; i < 360; i++) {
      world.stepFrame(1 / 60);
      if (!world.getMotionState().isActive) break;
    }

    const truth = world.getRenderPose();
    const finalLoc = world.getLocalizationState();
    expect(world.getMotionState().status).toBe("completed");
    expect(
      Math.abs(normalizeLocalizationHeading(finalLoc.pose.headingRadians - truth.headingRadians))
    ).toBeLessThan(0.03);
    expect(
      Math.abs(
        normalizeLocalizationHeading(
          finalLoc.diagnostics.compensatedImuHeadingRadians! - truth.headingRadians
        )
      )
    ).toBeLessThan(0.02);
  });

  it("handles unpowered, faulted, and invalid IMU/encoder readings safely without NaN propagation", () => {
    // 1. Unpowered IMU in partially wired assembly
    const ids = assembleConfiguredRobotFixture({ drivetrainType: "differential-2" });
    installEncoders();
    useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-mpu6050-imu", {
        position: [0, 0.12, 0],
      });
    // Wire Controller only -> electrical connections exist so IMU is unpowered!
    useRobotStore.getState().addElectricalConnection({
      sourcePartId: ids.batteryId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: ids.controllerId,
      targetInterfaceId: "ctrl-power-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    const stUnpowered = useRobotStore.getState();
    const unpoweredWorld = SimulationWorld.fromAssembly({
      parts: stUnpowered.parts,
      connections: stUnpowered.connections,
      drivetrain: stUnpowered.drivetrain,
      foundation: stUnpowered.foundation,
      electricalConnections: stUnpowered.electricalConnections,
    }).world!;

    expect(unpoweredWorld.getLocalizationState().imuStatus).toBe("unavailable-unpowered");
    expect(unpoweredWorld.getLocalizationState().imuUsed).toBe(false);
    // Because both encoders and IMU lack power when only controller is wired, localization is invalid
    expect(unpoweredWorld.getLocalizationState().isValid).toBe(false);
    expect(unpoweredWorld.getLocalizationState().status).toBe("unavailable-unpowered");

    // 2. Electrical switch toggling IMU power OFF and back ON mid-run
    useRobotStore.getState().startNewBuild();
    const idsSw = assembleConfiguredRobotFixture({ drivetrainType: "differential-2" });
    const encSw = installEncoders();
    const imuSwId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-mpu6050-imu", { position: [0, 0.12, 0] })!;
    const buckId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-buck-5v")!;
    const reg33Id = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-buck-5v", {
        name: "3.3V Step-Down Regulator",
      })!;
    useRobotStore.getState().updatePartElectricalProperties(reg33Id, {
      driverOrRegulatorSpec: {
        powerRole: "buck",
        inputVoltageRangeV: { minV: 7, maxV: 35 },
        outputVoltageRangeV: { minV: 3.2, maxV: 3.4 },
        continuousCurrentPerChannelA: 3.0,
        efficiency: 0.85,
        dropoutVoltageV: 2.0,
        quiescentCurrentA: 0.005,
      },
      interfaces: useRobotStore
        .getState()
        .parts.find((p) => p.id === reg33Id)!
        .electricalSpec!.interfaces.map((iface) =>
          iface.interfaceId === "elec-buck-5v-pwr-out"
            ? {
                ...iface,
                name: "Regulated 3.3V Output",
                voltageSpec: { minV: 3.2, nominalV: 3.3, maxV: 3.4 },
              }
            : iface
        ),
      pins: useRobotStore
        .getState()
        .parts.find((p) => p.id === reg33Id)!
        .electricalSpec!.pins.map((pin) =>
          pin.pinId === "elec-buck-5v-vout-pin"
            ? {
                ...pin,
                pinName: "VOUT (3.3V)",
                supportedVoltage: { minV: 3.2, nominalV: 3.3, maxV: 3.4 },
              }
            : pin
        ),
    });
    const switchId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-power-switch")!;
    const addConn = useRobotStore.getState().addElectricalConnection;
    // Power path: Battery -> Controller, Switch -> 5V Buck (Encoders) & 3.3V Reg -> IMU
    addConn({
      sourcePartId: idsSw.batteryId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: idsSw.controllerId,
      targetInterfaceId: "ctrl-power-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: idsSw.batteryId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: buckId,
      targetInterfaceId: "elec-buck-5v-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: buckId,
      sourceInterfaceId: "elec-buck-5v-pwr-out",
      targetPartId: encSw.leftId,
      targetInterfaceId: "elec-quadrature-encoder-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: buckId,
      sourceInterfaceId: "elec-buck-5v-pwr-out",
      targetPartId: encSw.rightId,
      targetInterfaceId: "elec-quadrature-encoder-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: idsSw.batteryId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: switchId,
      targetInterfaceId: "sw-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: switchId,
      sourceInterfaceId: "sw-out",
      targetPartId: reg33Id,
      targetInterfaceId: "elec-buck-5v-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: reg33Id,
      sourceInterfaceId: "elec-buck-5v-pwr-out",
      targetPartId: imuSwId,
      targetInterfaceId: "elec-mpu6050-imu-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    const swState = useRobotStore.getState();
    const swWorld = SimulationWorld.fromAssembly({
      parts: swState.parts,
      connections: swState.connections,
      drivetrain: swState.drivetrain,
      foundation: swState.foundation,
      electricalConnections: swState.electricalConnections,
    }).world!;

    expect(swWorld.getLocalizationState().imuStatus).toBe("ready");
    expect(swWorld.getLocalizationState().status).toBe("fused");

    // Open switch -> IMU becomes unpowered immediately, localization degrades safely
    swWorld.setSwitchState(switchId, false);
    expect(swWorld.getLocalizationState().imuStatus).toBe("unavailable-unpowered");
    expect(swWorld.getLocalizationState().imuUsed).toBe(false);
    expect(swWorld.getLocalizationState().status).toBe("encoder-only");

    // With requireImu enabled, closed-loop motion stops/fails cleanly when IMU loses power!
    swWorld.start();
    swWorld.configureLocalization({ requireImu: true });
    expect(swWorld.getLocalizationState().isValid).toBe(false);
    expect(swWorld.getLocalizationState().status).toBe("unavailable-unpowered");
    const blockedMotion = swWorld.driveDistance(1.0);
    expect(blockedMotion.status).toBe("failed");

    // Re-close switch -> IMU returns ready and fused localization becomes valid again
    swWorld.setSwitchState(switchId, true);
    expect(swWorld.getLocalizationState().isValid).toBe(true);
    expect(swWorld.getLocalizationState().status).toBe("fused");

    // 3. Invalid NaN sensor readings in pure fusion step
    const session = createInitialLocalizationSession({
      odometry: makeManualOdoState({ updateCount: 0, timestampSeconds: 0 }),
      imu: makeReadyImuReading({ headingRadians: 0, yawRateRadPerSec: 0, timestampSeconds: 0 }),
    });
    const badImuStep = stepSensorFusionLocalization({
      state: session.state,
      baseline: session.baseline,
      input: {
        odometry: makeManualOdoState({
          headingRadians: 0.1,
          linearMeters: 0.2,
          angularRadians: 0.1,
          linearVelocityMps: 0.4,
          angularVelocityRadPerSec: 0.2,
          updateCount: 1,
          timestampSeconds: 0.5,
        }),
        imu: makeReadyImuReading({
          headingRadians: Number.NaN,
          yawRateRadPerSec: Number.POSITIVE_INFINITY,
          timestampSeconds: 0.5,
        }),
      },
    });
    expect(badImuStep.state.isValid).toBe(true);
    expect(badImuStep.state.imuStatus).toBe("invalid-readings");
    expect(badImuStep.state.imuUsed).toBe(false);
    expect(Number.isFinite(badImuStep.state.pose.xMeters)).toBe(true);
    expect(Number.isFinite(badImuStep.state.pose.headingRadians)).toBe(true);

    // Non-finite encoder odometry invalidates localization immediately
    const badOdoStep = stepSensorFusionLocalization({
      state: badImuStep.state,
      baseline: badImuStep.baseline,
      input: {
        odometry: {
          ...makeManualOdoState({ updateCount: 2, timestampSeconds: 1.0 }),
          pose: {
            xMeters: Number.NaN,
            zMeters: 0,
            headingRadians: 0,
            headingDegrees: 0,
          },
        },
        imu: makeReadyImuReading({ headingRadians: 0.2, yawRateRadPerSec: 0, timestampSeconds: 1.0 }),
      },
    });
    expect(badOdoStep.state.isValid).toBe(false);
    expect(badOdoStep.state.status).toBe("invalid-readings");
    expect(badOdoStep.state.velocity).toEqual({
      linearVelocityMps: 0,
      angularVelocityRadPerSec: 0,
    });

    // Missing encoders entirely reports unavailable-encoders cleanly
    useRobotStore.getState().startNewBuild();
    const { world: noEnc } = buildLocalizationWorld({
      withEncoders: false,
      withImu: true,
    });
    expect(noEnc.getLocalizationState().isValid).toBe(false);
    expect(noEnc.getLocalizationState().status).toBe("unavailable-encoders");
  });

  it("resets fused localization and IMU baselines safely without altering ground truth or raw odometry", () => {
    // Non-zero world spawn heading initializes local IMU baseline at 0 without phantom jump
    const { world } = buildLocalizationWorld({
      withImu: true,
      initialPose: { x: 1.5, z: -0.5, heading: 1.2 },
    });
    expect(world.getLocalizationState().pose.headingRadians).toBeCloseTo(0, 6);

    world.start();
    world.setTwistVelocity(0.6, 0.3);
    for (let i = 0; i < 40; i++) {
      world.stepFrame(1 / 60);
    }

    const truthBefore = world.getRenderPose();
    const rawOdoBefore = world.getOdometryState();
    const fusedBefore = world.getLocalizationState();
    expect(fusedBefore.traveledDistanceMeters).toBeGreaterThan(0.1);

    // Reset only fused localization to an arbitrary pose/frame
    const anchored = world.resetLocalization({
      xMeters: 4.0,
      zMeters: -2.0,
      headingRadians: 0.5,
    });
    expect(anchored.pose.xMeters).toBeCloseTo(4.0, 6);
    expect(anchored.pose.zMeters).toBeCloseTo(-2.0, 6);
    expect(anchored.pose.headingRadians).toBeCloseTo(0.5, 6);
    expect(anchored.traveledDistanceMeters).toBe(0);
    // Raw odometry & ground-truth remain untouched!
    expect(world.getOdometryState()).toEqual(rawOdoBefore);
    expect(world.getRenderPose()).toEqual(truthBefore);

    for (let i = 0; i < 30; i++) {
      world.stepFrame(1 / 60);
    }
    const fusedAfter = world.getLocalizationState();
    expect(fusedAfter.pose.xMeters).toBeGreaterThan(4.05);
    expect(fusedAfter.status).toBe("fused");

    // Full world.reset() restores clean origin & zeroed counters
    world.reset();
    const afterFullReset = world.getLocalizationState();
    expect(afterFullReset.pose.xMeters).toBe(0);
    expect(afterFullReset.pose.zMeters).toBe(0);
    expect(afterFullReset.pose.headingRadians).toBe(0);
    expect(afterFullReset.traveledDistanceMeters).toBe(0);
    expect(afterFullReset.updateCount).toBe(0);
  });

  it("integrates fused localization across closed-loop motion, waypoint navigation, obstacle avoidance, lifecycle, and telemetry HUD cleanly", () => {
    const obstacleArena = createRectangularArena({
      id: "loc-nav-arena",
      name: "Localization Nav Arena",
      lengthM: 16,
      widthM: 16,
      barriers: [
        {
          id: "loc-box",
          name: "Obstacle Box",
          geometryType: "rectangle",
          position: { x: 2.2, z: 0 },
          sizeX: 0.4,
          sizeZ: 0.4,
          heightM: 0.7,
        },
      ],
    });
    const { world } = buildLocalizationWorld({
      withImu: true,
      withUltrasonic: true,
      arena: obstacleArena,
    });

    // Program inspecting RobotProgramStepContext.localization cleanly
    const seenContexts: RobotProgramStepContext[] = [];
    world.setProgramRoutine({
      id: "loc-prog",
      name: "Localization Nav Routine",
      description: "Verifies ctx.localization during closed-loop motion & navigation",
      onStart: (api) => {
        api.configureObstacleAvoidance({
          enabled: true,
          detectionDistanceMeters: 1.3,
          slowdownDistanceMeters: 1.0,
          safetyDistanceMeters: 0.5,
        });
        api.navigateWaypoints([
          { xMeters: 1.0, zMeters: 0 },
          { xMeters: 1.0, zMeters: 0.9 },
        ]);
      },
      onTick: (ctx, api) => {
        seenContexts.push(ctx);
        if (ctx.localization && !ctx.navigation?.isActive) {
          api.completeProgram();
        }
      },
    });

    expect(world.startProgram()).toBe(true);
    for (let i = 0; i < 120; i++) {
      world.stepFrame(1 / 60);
    }
    expect(seenContexts.length).toBeGreaterThan(10);
    expect(seenContexts[0]!.localization?.status).toBe("fused");

    // Pause / Resume lifecycle
    expect(world.pauseProgram()).toBe(true);
    const poseAtPause = world.getLocalizationState().pose;
    world.stepFrame(1 / 60);
    expect(world.getLocalizationState().pose).toEqual(poseAtPause);
    expect(world.resumeProgram()).toBe(true);

    for (let i = 0; i < 1200; i++) {
      world.stepFrame(1 / 60);
      if (world.getControlState().programStatus === "completed") break;
    }
    expect(world.getControlState().programStatus).toBe("completed");
    expect(world.getLocalizationState().pose.zMeters).toBeGreaterThan(0.6);

    // Stop & Manual takeover preserve localization tracking while user drives manually
    world.stopProgram();
    world.setManualControlMode();
    const poseBeforeManual = world.getLocalizationState().pose.xMeters;
    world.setDriveControls({ forward: true });
    for (let i = 0; i < 30; i++) {
      world.stepFrame(1 / 60);
    }
    expect(world.getControlState().controlSource).toBe("manual");
    expect(world.getLocalizationState().pose.xMeters).not.toBe(poseBeforeManual);

    // Determinism across frame deltas (1/60 vs 1/30)
    const runDeterministic = (dt: number, frames: number) => {
      useRobotStore.getState().startNewBuild();
      const { world: w } = buildLocalizationWorld({ withImu: true });
      w.start();
      w.turnByAngle(Math.PI / 2, {
        headingToleranceRadians: 0.03,
        timeoutSeconds: 8,
      });
      for (let i = 0; i < frames; i++) {
        w.stepFrame(dt);
      }
      return {
        truth: w.getRenderPose(),
        loc: w.getLocalizationState(),
      };
    };
    const r60 = runDeterministic(1 / 60, 120);
    const r30 = runDeterministic(1 / 30, 60);
    expect(r60.truth).toEqual(r30.truth);
    expect(r60.loc.pose).toEqual(r30.loc.pose);
    expect(r60.loc.continuousHeadingRadians).toBe(r30.loc.continuousHeadingRadians);
    expect(r60.loc.updateCount).toBe(r30.loc.updateCount);

    // Telemetry HUD displays fused pose separately from ground truth
    const hudHtml = renderToStaticMarkup(
      RoboticsTelemetrySection({
        odometry: world.getOdometryState(),
        localization: world.getLocalizationState(),
        controlState: world.getControlState(),
      })
    );
    expect(hudHtml).toContain("LOCALIZATION ESTIMATE (IMU + ENCODER)");
    expect(hudHtml).toContain("FUSED");
    expect(hudHtml).toContain("READY");

    // Verify invalid localization shows Unavailable in telemetry HUD
    const baseModel = createDifferentialDriveModel({
      robotConfig: world.getRobotConfig(),
    });
    const invalidTracker = new DifferentialDriveOdometryTracker({
      model: baseModel,
      initialMeasurement: { descriptors: [] },
    });
    const invalidLoc = createInitialLocalizationSession({
      odometry: invalidTracker.getState(),
      fusionOptions: { requireImu: true },
    });
    const invalidHud = renderToStaticMarkup(
      RoboticsTelemetrySection({
        odometry: invalidTracker.getState(),
        localization: invalidLoc.state,
        controlState: null,
      })
    );
    expect(invalidHud).toContain("UNAVAILABLE");
    expect(invalidHud).toContain("Unavailable");
  });
});
