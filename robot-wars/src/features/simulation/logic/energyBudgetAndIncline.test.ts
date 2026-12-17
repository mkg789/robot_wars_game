import { beforeEach, describe, expect, it } from "vitest";
import { useRobotStore } from "../../../store/robotStore";
import { analyzePowerDistribution, estimateRuntimeMinutes } from "../../electrical/logic/powerDistributionAnalysis";
import { STANDARD_ROBOT_WARS_ARENA } from "./arenaModel";
import {
  advanceRollingCurrentWindow,
  integrateBatteryCoulombCount,
  resolveUsableBatteryCapacityMah,
} from "./batteryDynamics";
import {
  createInitialSimulationState,
  STANDARD_GRAVITY_MPS2,
  stepDrivetrainDynamics,
} from "./drivetrainDynamics";
import { compileSimulationConfig } from "./simulationConfigCompiler";
import { advanceSimulation, createInitialRunnerState } from "./simulationRunner";
import { buildCompiledCatalogueRobot } from "./simulationScenarioTestHelpers";
import { SimulationWorld } from "./simulationWorld";

describe("Battery Energy Budget, Sizing Chain, Incline Gravity & ESC Thermal Derating", () => {
  it("tracks Coulomb counting (Σ I·Δt), 80% DoD usable capacity, and 30s sliding-window runtime countdown", () => {
    const cap = resolveUsableBatteryCapacityMah({
      batteryId: "b1",
      name: "3S 2200mAh LiPo",
      nominalVoltageV: 11.1,
      capacityMah: 2200,
      provenance: { source: "test", verified: true },
    });
    expect(cap.nominalCapacityMah).toBe(2200);
    expect(cap.usableCapacityMah).toBeCloseTo(1760, 6);
    expect(cap.usableDoDFactor).toBe(0.8);

    // 1.76A steady draw on 1760mAh usable = exactly 60.0 minutes
    expect(estimateRuntimeMinutes({ capacityMah: 2200 }, 1.76, 0.8)).toBeCloseTo(
      60.0,
      5
    );
    expect(estimateRuntimeMinutes({ capacityMah: 2200 }, 0)).toBeNull();

    // 10A for 36s -> 10 * 36 / 3.6 = 100 mAh consumed -> 1660 mAh left
    const integrated = integrateBatteryCoulombCount({
      currentDrawA: 10,
      dtSeconds: 36,
      prevMahConsumed: 0,
      usableCapacityMah: cap.usableCapacityMah,
    });
    expect(integrated.nextMahConsumed).toBeCloseTo(100, 6);
    expect(integrated.remainingUsableMah).toBeCloseTo(1660, 6);
    expect(integrated.isDepleted).toBe(false);

    // Sliding 30s window forgets early spike once >30s pass
    let windowState = advanceRollingCurrentWindow([], 0.5, 0.5, 20);
    expect(windowState.rollingAverageCurrentA).toBeCloseTo(20, 4);
    for (let t = 1; t <= 35; t++) {
      windowState = advanceRollingCurrentWindow(windowState.samples, t, 1.0, 2.0);
    }
    expect(windowState.rollingAverageCurrentA).toBeCloseTo(2.0, 2);

    // World exposes Coulomb & rolling runtime countdown fields on SimulationFrameSnapshot
    const world = new SimulationWorld({
      robotConfig: buildCompiledCatalogueRobot(),
      arena: STANDARD_ROBOT_WARS_ARENA,
    });
    world.start();
    world.setDriveControls({ forward: true });
    for (let i = 0; i < 30; i++) {
      world.stepFrame(0.1);
    }
    const snap = world.getLatestFrameSnapshot();
    expect(snap.mAhConsumed).toBeGreaterThan(0);
    expect(snap.rollingAverageCurrentA).toBeGreaterThan(0);
    if (snap.usableCapacityMah !== null) {
      expect(snap.remainingUsableMah).toBeCloseTo(
        snap.usableCapacityMah - snap.mAhConsumed,
        4
      );
      expect(snap.estimatedMinutesRemaining).toBeGreaterThan(0);
    }
  });

  it("triggers cutoff when cumulative Coulomb consumption exhausts 80% usable DoD capacity", () => {
    const base = buildCompiledCatalogueRobot();
    const tinyBatteryConfig = {
      ...base,
      battery: {
        ...base.battery!,
        capacityMah: 1.5, // 1.2 mAh usable DoD
      },
    };
    let runner = createInitialRunnerState(tinyBatteryConfig);
    for (let i = 0; i < 40; i++) {
      runner = advanceSimulation(
        tinyBatteryConfig,
        runner,
        { leftThrottle: 1, rightThrottle: 1 },
        0.5,
        { slopeRadians: 0.55 }
      ).runnerState;
      if (runner.isCutoff) break;
    }
    expect(runner.isCutoff).toBe(true);
    expect(runner.simulationState.mAhConsumed).toBeGreaterThanOrEqual(1.2 - 1e-4);
  });

  it("applies longitudinal grade force (m·g·sin θ) and cosine normal load scaling on ramp slopes", () => {
    const config = buildCompiledCatalogueRobot();
    const initial = createInitialSimulationState();

    const flatRes = stepDrivetrainDynamics(
      config,
      initial,
      { leftThrottle: 1, rightThrottle: 1 },
      0.05,
      11.1,
      5,
      undefined,
      undefined,
      undefined,
      0
    );
    const uphillRes = stepDrivetrainDynamics(
      config,
      initial,
      { leftThrottle: 1, rightThrottle: 1 },
      0.05,
      11.1,
      5,
      undefined,
      undefined,
      undefined,
      0.25
    );
    const downhillRes = stepDrivetrainDynamics(
      config,
      initial,
      { leftThrottle: 1, rightThrottle: 1 },
      0.05,
      11.1,
      5,
      undefined,
      undefined,
      undefined,
      -0.25
    );

    const expectedUphillGrade =
      -config.totalMassKg * STANDARD_GRAVITY_MPS2 * Math.sin(0.25);
    expect(flatRes.diagnostics.gradeForceN).toBe(0);
    expect(uphillRes.diagnostics.gradeForceN).toBeCloseTo(expectedUphillGrade, 5);
    expect(uphillRes.state.longitudinalAccelerationMps2).toBeLessThan(
      flatRes.state.longitudinalAccelerationMps2
    );
    expect(downhillRes.state.longitudinalAccelerationMps2).toBeGreaterThan(
      flatRes.state.longitudinalAccelerationMps2
    );
  });

  describe("Electrical Sizing Chain & I²R ESC Thermal Derating", () => {
    beforeEach(() => {
      useRobotStore.getState().startNewBuild();
      useRobotStore.getState().confirmFoundation();
    });

    it("detects undersized battery and undersized ESC ratings along Battery > ESC > Motor chain", () => {
      const store = useRobotStore.getState();
      const batId = store.installElectricalCatalogueItem("elec-lipo-3s")!;
      const escId = store.installElectricalCatalogueItem("elec-tb6612-dual-dc")!; // 1.2A cont / 3.2A peak
      const motorId = store.installElectricalCatalogueItem("elec-dc-motor-actuator")!;

      // Make battery safe discharge below ESC & motor stall demand (2.5A max vs 5.5A motor stall)
      store.updatePartElectricalProperties(batId, {
        batterySpec: {
          nominalVoltageV: 11.1,
          maxVoltageV: 12.6,
          minOperatingVoltageV: 9.0,
          capacityMah: 1000,
          maxContinuousDischargeA: 2.5,
        },
      });
      store.updatePartElectricalProperties(motorId, {
        motorSpec: {
          nominalVoltageV: 12,
          minVoltageV: 6,
          maxVoltageV: 14,
          ratedCurrentA: 2.0,
          stallCurrentA: 5.5,
          reversiblePolarity: true,
        },
      });

      const addConn = useRobotStore.getState().addElectricalConnection;
      addConn({
        sourcePartId: batId,
        sourceInterfaceId: "bat-power-out",
        targetPartId: escId,
        targetInterfaceId: "tb6612-vm-in",
        connectionType: "power",
        provenance: { method: "user-supplied" },
      });
      addConn({
        sourcePartId: escId,
        sourceInterfaceId: "tb6612-motor-out",
        targetPartId: motorId,
        targetInterfaceId: "motor-drive-input",
        connectionType: "power",
        provenance: { method: "user-supplied" },
      });

      const st = useRobotStore.getState();
      const result = analyzePowerDistribution({
        parts: st.parts,
        electricalConnections: st.electricalConnections,
      });

      // ESC undersized for 5.5A stall current + Battery undersized for chain demand
      expect(
        result.diagnostics.some(
          (d) => d.id.startsWith("pwr-chain-esc-stall-") && d.severity === "warning"
        )
      ).toBe(true);
      expect(
        result.diagnostics.some(
          (d) => d.id.startsWith("pwr-chain-batt-sizing-") && d.severity === "warning"
        )
      ).toBe(true);
    });

    it("accumulates I²R ESC thermal load and triggers warning + derating under sustained overcurrent", () => {
      const store = useRobotStore.getState();
      store.installBattery("standard-lipo");
      store.installController("arduino-uno");
      store.updatePartMass("foundation-top-plate", 15.0);
      store.selectMotorCatalogueItem("standard-dc");
      store.selectMountZone("front-left");
      store.placeMotor();
      store.selectMountZone("front-right");
      store.placeMotor();

      const afterMotors = useRobotStore.getState();
      const batId = afterMotors.parts.find((p) => p.type === "Battery")!.id;
      const leftId = afterMotors.parts.find(
        (p) => p.type === "Motor" && p.mountingZoneId === "front-left"
      )!.id;
      const rightId = afterMotors.parts.find(
        (p) => p.type === "Motor" && p.mountingZoneId === "front-right"
      )!.id;
      afterMotors.selectWheelCatalogueItem("standard-rubber");
      afterMotors.assignWheel(leftId);
      useRobotStore.getState().assignWheel(rightId);
      useRobotStore.getState().applySuggestedDrivetrainMapping(true);

      const tb6612Id = useRobotStore
        .getState()
        .installElectricalCatalogueItem("elec-tb6612-dual-dc")!; // 1.2A cont

      // Motors demand 4.5A stall >> TB6612 1.2A continuous
      for (const mId of [leftId, rightId]) {
        useRobotStore.getState().updatePartElectricalProperties(mId, {
          motorSpec: {
            nominalVoltageV: 12,
            minVoltageV: 6,
            maxVoltageV: 14,
            ratedCurrentA: 2.0,
            stallCurrentA: 4.5,
            reversiblePolarity: true,
          },
        });
      }

      const addConn = useRobotStore.getState().addElectricalConnection;
      addConn({
        sourcePartId: batId,
        sourceInterfaceId: "bat-power-out",
        targetPartId: tb6612Id,
        targetInterfaceId: "tb6612-vm-in",
        connectionType: "power",
        provenance: { method: "user-supplied" },
      });
      addConn({
        sourcePartId: tb6612Id,
        sourceInterfaceId: "tb6612-motor-out",
        targetPartId: leftId,
        targetInterfaceId: "motor-drive-input",
        connectionType: "power",
        provenance: { method: "user-supplied" },
      });
      addConn({
        sourcePartId: tb6612Id,
        sourceInterfaceId: "tb6612-motor-out",
        targetPartId: rightId,
        targetInterfaceId: "motor-drive-input",
        connectionType: "power",
        provenance: { method: "user-supplied" },
      });
      addConn({
        sourcePartId: batId,
        sourceInterfaceId: "bat-gnd",
        targetPartId: tb6612Id,
        targetInterfaceId: "tb6612-gnd",
        connectionType: "ground",
        provenance: { method: "user-supplied" },
      });

      const st = useRobotStore.getState();
      const compiled = compileSimulationConfig({
        parts: st.parts,
        connections: st.connections,
        drivetrain: st.drivetrain,
        foundation: st.foundation,
        electricalConnections: st.electricalConnections,
      });
      expect(compiled.success).toBe(true);

      let runner = createInitialRunnerState(compiled.config!);
      let sawWarning = false;
      let sawDerated = false;
      // Hold sustained uphill heavy stall load so motor current stays well above TB6612 1.2A continuous limit
      for (let i = 0; i < 120; i++) {
        const res = advanceSimulation(
          compiled.config!,
          runner,
          { leftThrottle: 1, rightThrottle: 1 },
          0.1,
          { slopeRadians: 0.85 }
        );
        runner = res.runnerState;
        const therm = runner.electricalState?.driverThermalStates?.find(
          (t) => t.driverPartId === tb6612Id
        );
        if (therm?.status === "warning") sawWarning = true;
        if (therm?.status === "derated" && therm.derateScaleFactor < 1) {
          sawDerated = true;
          break;
        }
      }
      expect(sawWarning || sawDerated).toBe(true);
      expect(sawDerated).toBe(true);
    });
  });
});
