import { beforeEach, describe, expect, it } from "vitest";
import { useRobotStore } from "../../../store/robotStore";
import { validateRobotAssembly } from "../../robot-builder/logic/assemblyValidation";
import type { RobotPart } from "../../robot-builder/types/robot.types";
import { resolvePartElectricalSpec } from "./electricalComponentAdapters";
import { evaluateElectricalCompatibility } from "./electricalCompatibility";
import { validateElectricalAssembly } from "./electricalValidation";
import {
  toElectricalProvenance,
  type ElectricalComponentSpec,
  type ElectricalConnectorSpec,
} from "../types/electrical.types";

describe("Phase 5.1: Electrical Architecture & Component Interfaces", () => {
  beforeEach(() => {
    useRobotStore.getState().startNewBuild();
    useRobotStore.getState().confirmFoundation();
  });

  it("adapts Battery, Motor, and multiple Controller architectures cleanly without fabricating unknown ratings", () => {
    const store = useRobotStore.getState();
    store.installBattery("compact-lipo"); // 7.4V 2S (6.0-8.4V)
    store.installController("arduino-uno"); // 5V logic, 7-12V VIN
    store.selectMountZone("front-left");
    store.selectMotorCatalogueItem("standard-dc");
    store.placeMotor();

    const state = useRobotStore.getState();
    const battery = state.parts.find((p) => p.type === "Battery")!;
    const controller = state.parts.find((p) => p.type === "Controller")!;
    const motor = state.parts.find((p) => p.type === "Motor")!;

    const batSpec = resolvePartElectricalSpec(battery)!;
    expect(batSpec.componentType).toBe("battery");
    expect(batSpec.batterySpec?.nominalVoltageV).toBe(7.4);
    expect(batSpec.batterySpec?.maxVoltageV).toBe(8.4);
    expect(batSpec.batterySpec?.maxContinuousDischargeA).toBe(35);
    expect(batSpec.unknownFields).toEqual([]);

    // Unverified generic pack continues reporting unknown fields cleanly
    const aaPackId = store.installElectricalCatalogueItem("elec-battery-pack-aa")!;
    const aaPart = useRobotStore.getState().parts.find((p) => p.id === aaPackId)!;
    const aaSpec = resolvePartElectricalSpec(aaPart)!;
    expect(aaSpec.unknownFields).toContain("internalResistanceOhm");
    expect(aaSpec.unknownFields).toContain("maxContinuousDischargeA");

    const ctrlSpec = resolvePartElectricalSpec(controller)!;
    expect(ctrlSpec.componentType).toBe("controller");
    expect(ctrlSpec.controllerSpec?.logicLevelV).toBe(5);
    expect(ctrlSpec.controllerSpec?.inputVoltageRangeV).toEqual({ minV: 7, maxV: 12 });
    // PWM pin vs ADC pin capabilities remain differentiated rather than interchangeable
    const pwmPin = ctrlSpec.pins.find((p) => p.pwmCapable && !p.analogCapable);
    const adcPin = ctrlSpec.pins.find((p) => p.analogCapable && !p.pwmCapable);
    expect(pwmPin).toBeDefined();
    expect(adcPin).toBeDefined();

    // Also verifies board-agnostic support for ESP32 & STM32
    store.installController("esp32-devkit");
    const espCtrl = useRobotStore.getState().parts.find((p) => p.type === "Controller")!;
    const espSpec = resolvePartElectricalSpec(espCtrl)!;
    expect(espSpec.controllerSpec?.logicLevelV).toBe(3.3);
    expect(espSpec.controllerSpec?.communicationProtocols).toContain("can");

    // Verified catalogue motor exposes explicit datasheet ratings with empty unknownFields
    const motorSpec = resolvePartElectricalSpec(motor)!;
    expect(motorSpec.componentType).toBe("motor");
    expect(motorSpec.motorSpec?.nominalVoltageV).toBe(12.0);
    expect(motorSpec.motorSpec?.ratedCurrentA).toBe(0.35);
    expect(motorSpec.motorSpec?.stallCurrentA).toBe(2.4);
    expect(motorSpec.unknownFields).toEqual([]);

    // Custom unverified motor explicitly records unknown electrical fields
    const customMotorSpec = resolvePartElectricalSpec({
      ...motor,
      motorCatalogueId: undefined,
      engineeringSpec: undefined,
      electricalSpec: undefined,
      electrical: undefined,
    })!;
    expect(customMotorSpec.unknownFields).toContain("nominalVoltageV");
    expect(customMotorSpec.unknownFields).toContain("stallCurrentA");
    expect(
      toElectricalProvenance(undefined).method
    ).toBe("unknown");
  });

  it("adapts builder sensors as electrical loads and checks their supply voltage", () => {
    const store = useRobotStore.getState();
    store.installBattery("standard-lipo");
    store.installSensor("imu-mpu6050");

    const state = useRobotStore.getState();
    const battery = state.parts.find((part) => part.type === "Battery")!;
    const sensor = state.parts.find((part) => part.type === "Sensor")!;
    const sensorSpec = resolvePartElectricalSpec(sensor);

    expect(sensorSpec?.componentType).toBe("sensor");
    expect(
      sensorSpec?.interfaces.find(
        (iface) => iface.interfaceId === "sensor-power-in"
      )?.voltageSpec
    ).toEqual({ nominalV: 3.3, minV: 3.3, maxV: 5 });

    const report = validateElectricalAssembly({
      parts: state.parts,
      electricalConnections: [
        {
          id: "battery-to-sensor",
          sourcePartId: battery.id,
          sourceInterfaceId: "bat-power-out",
          targetPartId: sensor.id,
          targetInterfaceId: "sensor-power-in",
          connectionType: "power",
          provenance: { method: "user-supplied" },
        },
      ],
    });

    expect(
      report.diagnostics.some(
        (diagnostic) =>
          diagnostic.code === "voltage-mismatch" &&
          diagnostic.partId === sensor.id
      )
    ).toBe(true);
    expect(
      report.diagnostics.some(
        (diagnostic) =>
          diagnostic.code === "missing-electrical-spec" &&
          diagnostic.partId === sensor.id
      )
    ).toBe(false);
  });

  it("allows multiple I2C sensors to share a controller bus without pin conflicts", () => {
    const store = useRobotStore.getState();
    store.installController("esp32-devkit");
    store.installSensor("imu-mpu6050");
    store.installSensor("imu-mpu6050");

    const state = useRobotStore.getState();
    const controller = state.parts.find((part) => part.type === "Controller")!;
    const sensors = state.parts.filter((part) => part.type === "Sensor");
    const electricalConnections = sensors.flatMap((sensor, index) =>
      [
        {
          interfaceId: "sensor-i2c-sda",
          pinId: "sensor-sda",
        },
        {
          interfaceId: "sensor-i2c-scl",
          pinId: "sensor-scl",
        },
      ].map((endpoint, portIndex) => ({
        id: `i2c-${index}-${portIndex}`,
        sourcePartId: controller.id,
        sourceInterfaceId: "ctrl-gpio-signals",
        sourcePinId: "pin-comm-bus",
        targetPartId: sensor.id,
        targetInterfaceId: endpoint.interfaceId,
        targetPinId: endpoint.pinId,
        connectionType: "bus" as const,
        signalProtocol: "i2c",
        provenance: { method: "user-supplied" as const },
      }))
    );

    const report = validateElectricalAssembly({
      parts: state.parts,
      electricalConnections,
    });

    expect(Object.values(report.connectionResults)).toHaveLength(4);
    expect(
      Object.values(report.connectionResults).every(
        (result) => result.status === "compatible"
      )
    ).toBe(true);
    expect(
      report.diagnostics.some((diagnostic) => diagnostic.code === "pin-conflict")
    ).toBe(false);
  });

  it("evaluates electrical compatibility across voltage, role, signal direction, pin capabilities, and connectors", () => {
    const prov = { method: "datasheet" as const, verified: true, source: "test:spec" };

    const battery2S: ElectricalComponentSpec = {
      specId: "bat-2s",
      componentType: "battery",
      interfaces: [
        {
          interfaceId: "bat-out",
          name: "2S Out",
          role: "power-output",
          voltageSpec: { nominalV: 7.4, minV: 7.0, maxV: 8.4 },
          currentSpec: { maxContinuousA: 25 },
          pinIds: ["p1"],
          connectorId: "c-xt60",
          provenance: prov,
        },
        {
          interfaceId: "bat-gnd",
          name: "2S GND",
          role: "ground",
          pinIds: ["p2"],
          provenance: prov,
        },
      ],
      pins: [
        {
          pinId: "p1",
          pinName: "BAT+",
          pinType: "power",
          role: "power-output",
          direction: "output",
          supportedVoltage: { nominalV: 7.4, minV: 7.0, maxV: 8.4 },
          currentLimits: { maxContinuousA: 25 },
          signalTypes: [],
          isPower: true,
          provenance: prov,
        },
        {
          pinId: "p2",
          pinName: "BAT-",
          pinType: "ground",
          role: "ground",
          direction: "reference",
          signalTypes: [],
          isGround: true,
          provenance: prov,
        },
      ],
      connectors: [
        {
          connectorId: "c-xt60",
          connectorType: "xt60",
          name: "XT60 Plug",
          pinCount: 2,
          pinDefinitions: [{ pinNumber: 1, pinId: "p1" }],
          provenance: prov,
        },
      ],
      assumptions: [],
      unknownFields: [],
      provenance: prov,
    };

    const controller5V: ElectricalComponentSpec = {
      specId: "ctrl-5v",
      componentType: "controller",
      interfaces: [
        {
          interfaceId: "vin",
          name: "VIN",
          role: "power-input",
          voltageSpec: { nominalV: 7.4, minV: 7.0, maxV: 12.0 },
          currentSpec: { maxContinuousA: 0.5 },
          pinIds: ["c-vin"],
          connectorId: "c-barrel",
          provenance: prov,
        },
        {
          interfaceId: "gpio",
          name: "GPIO Bus",
          role: "signal-bidirectional",
          voltageSpec: { nominalV: 5, minV: 0, maxV: 5 },
          supportedSignals: ["digital", "pwm", "analog"],
          pinIds: ["c-pwm", "c-adc"],
          provenance: prov,
        },
      ],
      pins: [
        {
          pinId: "c-vin",
          pinName: "VIN",
          pinType: "power",
          role: "power-input",
          direction: "input",
          supportedVoltage: { minV: 7.0, maxV: 12.0 },
          signalTypes: [],
          isPower: true,
          provenance: prov,
        },
        {
          pinId: "c-pwm",
          pinName: "D3",
          pinType: "signal",
          role: "signal-output",
          direction: "output",
          signalTypes: ["digital", "pwm"],
          digitalCapable: true,
          pwmCapable: true,
          analogCapable: false,
          provenance: prov,
        },
        {
          pinId: "c-adc",
          pinName: "A0",
          pinType: "signal",
          role: "signal-input",
          direction: "input",
          signalTypes: ["analog", "digital"],
          digitalCapable: true,
          pwmCapable: false,
          analogCapable: true,
          provenance: prov,
        },
      ],
      connectors: [
        {
          connectorId: "c-barrel",
          connectorType: "barrel-jack",
          name: "Barrel Jack",
          pinCount: 2,
          pinDefinitions: [{ pinNumber: 1, pinId: "c-vin" }],
          provenance: prov,
        },
      ],
      assumptions: [],
      unknownFields: [],
      provenance: prov,
    };

    // 1. Compatible voltage yet mismatched physical connector -> compatible-with-warnings
    const mismatchConnEval = evaluateElectricalCompatibility({
      sourceComponent: battery2S,
      sourceInterface: battery2S.interfaces[0],
      sourceConnector: battery2S.connectors[0],
      targetComponent: controller5V,
      targetInterface: controller5V.interfaces[0],
      targetConnector: controller5V.connectors[0],
    });
    expect(mismatchConnEval.status).toBe("compatible-with-warnings");

    // 2. Same interface voltage match with matching connectors -> compatible
    const cleanEval = evaluateElectricalCompatibility({
      sourceComponent: battery2S,
      sourceInterface: battery2S.interfaces[0],
      targetComponent: controller5V,
      targetInterface: controller5V.interfaces[0],
    });
    expect(cleanEval.status).toBe("compatible");

    // 3. Power-output wired directly to Ground -> incompatible error
    const shortEval = evaluateElectricalCompatibility({
      sourceComponent: battery2S,
      sourceInterface: battery2S.interfaces[0],
      targetComponent: battery2S,
      targetInterface: battery2S.interfaces[1],
    });
    expect(shortEval.status).toBe("incompatible");

    // 4. Requesting PWM on ADC-only pin -> pin capability error
    const badPinEval = evaluateElectricalCompatibility({
      sourceComponent: controller5V,
      sourceInterface: controller5V.interfaces[1],
      sourcePin: controller5V.pins[1], // PWM D3
      targetComponent: controller5V,
      targetInterface: controller5V.interfaces[1],
      targetPin: controller5V.pins[2], // ADC A0 (pwmCapable: false)
      signalProtocol: "pwm",
    });
    expect(badPinEval.status).toBe("incompatible");

    // 5. Missing motor voltage spec -> honest "unknown" status
    const unknownSpec: ElectricalComponentSpec = {
      specId: "motor-unk",
      componentType: "motor",
      interfaces: [
        {
          interfaceId: "m-in",
          name: "M+",
          role: "power-input",
          pinIds: [],
          provenance: { method: "unknown" },
        },
      ],
      pins: [],
      connectors: [],
      assumptions: [],
      unknownFields: ["nominalVoltageV"],
      provenance: { method: "unknown" },
    };
    const unknownEval = evaluateElectricalCompatibility({
      sourceComponent: battery2S,
      sourceInterface: battery2S.interfaces[0],
      targetComponent: unknownSpec,
      targetInterface: unknownSpec.interfaces[0],
    });
    expect(unknownEval.status).toBe("unknown");
  });

  it("validates logical connections for missing references, duplicates, contention, ground, and overvoltage", () => {
    const store = useRobotStore.getState();
    store.installBattery("heavy-duty-lipo"); // 14.8V nom, 16.8V max -> exceeds 12V Arduino VIN!
    store.installController("arduino-uno");

    const state = useRobotStore.getState();
    const bat = state.parts.find((p) => p.type === "Battery")!;
    const ctrl = state.parts.find((p) => p.type === "Controller")!;

    const report = validateElectricalAssembly({
      parts: state.parts,
      electricalConnections: [
        {
          id: "w-overvolt",
          sourcePartId: bat.id,
          sourceInterfaceId: "bat-power-out",
          targetPartId: ctrl.id,
          targetInterfaceId: "ctrl-power-in",
          connectionType: "power",
          provenance: { method: "user-supplied" },
        },
        {
          id: "w-dup",
          sourcePartId: bat.id,
          sourceInterfaceId: "bat-power-out",
          targetPartId: ctrl.id,
          targetInterfaceId: "ctrl-power-in",
          connectionType: "power",
          provenance: { method: "user-supplied" },
        },
        {
          id: "w-missing-pin",
          sourcePartId: bat.id,
          sourceInterfaceId: "bat-power-out",
          sourcePinId: "non-existent-pin",
          targetPartId: ctrl.id,
          targetInterfaceId: "ctrl-power-in",
          connectionType: "power",
          provenance: { method: "user-supplied" },
        },
      ],
    });

    expect(report.isValid).toBe(false);
    expect(report.diagnostics.some((d) => d.code === "voltage-mismatch")).toBe(true);
    expect(report.diagnostics.some((d) => d.code === "duplicate-connection")).toBe(true);
    expect(report.diagnostics.some((d) => d.code === "multi-driver-conflict")).toBe(true);
    expect(report.diagnostics.some((d) => d.code === "missing-pin")).toBe(true);
    expect(report.diagnostics.some((d) => d.code === "missing-ground-reference")).toBe(true);
  });

  it("integrates electrical state into useRobotStore, assembly validation, cascade delete, and undo/redo", () => {
    const store = useRobotStore.getState();
    store.installBattery("compact-lipo"); // 7.4V (6.0-8.4V)
    store.installController("arduino-uno"); // 7-12V VIN

    // Compatible battery -> controller power + ground connections
    const state1 = useRobotStore.getState();
    const bat = state1.parts.find((p) => p.type === "Battery")!;
    const ctrl = state1.parts.find((p) => p.type === "Controller")!;

    const powerWireId = state1.addElectricalConnection({
      sourcePartId: bat.id,
      sourceInterfaceId: "bat-power-out",
      targetPartId: ctrl.id,
      targetInterfaceId: "ctrl-power-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    const gndWireId = useRobotStore.getState().addElectricalConnection({
      sourcePartId: bat.id,
      sourceInterfaceId: "bat-gnd",
      targetPartId: ctrl.id,
      targetInterfaceId: "ctrl-gnd",
      connectionType: "ground",
      provenance: { method: "user-supplied" },
    });
    expect(powerWireId).toBeTruthy();
    expect(gndWireId).toBeTruthy();

    // Assign connector onto battery interface + pin override cleanly
    const xt60: ElectricalConnectorSpec = {
      connectorId: "conn-xt60-bat",
      connectorType: "xt60",
      name: "XT60 Female",
      pinCount: 2,
      pinDefinitions: [
        { pinNumber: 1, pinId: "pin-bat-pos", label: "+" },
        { pinNumber: 2, pinId: "pin-bat-neg", label: "-" },
      ],
      provenance: { method: "user-supplied" },
    };
    useRobotStore.getState().assignConnectorToInterface(bat.id, "bat-power-out", xt60);

    // Combined mechanical + electrical validation inside validateRobotAssembly
    const wiredState = useRobotStore.getState();
    const combinedReport = validateRobotAssembly({
      parts: wiredState.parts,
      connections: wiredState.connections,
      foundation: wiredState.foundation,
      drivetrain: wiredState.drivetrain,
      electricalConnections: wiredState.electricalConnections,
    });
    expect(combinedReport.electricalReport).toBeDefined();
    expect(combinedReport.electricalReport?.errorCount).toBe(0);

    // Deleting battery cleans up referencing electricalConnections without dangling pointers
    wiredState.removeBattery();
    expect(useRobotStore.getState().electricalConnections).toHaveLength(0);

    // Undo restores battery AND both electrical connections!
    expect(useRobotStore.getState().undo()).toBe(true);
    expect(useRobotStore.getState().parts.some((p) => p.type === "Battery")).toBe(true);
    expect(useRobotStore.getState().electricalConnections).toHaveLength(2);

    // Custom electrical spec override preserves compatibility without changing RobotPart structure
    const customDriverSpec: ElectricalComponentSpec = {
      specId: "drv-spec",
      componentType: "motor-driver",
      interfaces: [],
      pins: [],
      connectors: [],
      assumptions: [],
      unknownFields: [],
      provenance: { method: "user-supplied" },
    };
    useRobotStore.getState().assignPartElectricalSpec(ctrl.id, customDriverSpec);
    const updatedCtrl = useRobotStore.getState().parts.find((p: RobotPart) => p.id === ctrl.id);
    expect(updatedCtrl?.electricalSpec?.componentType).toBe("motor-driver");
  });

  it("supports adding/updating/removing custom electrical components and cascading motor removal cleanly", () => {
    const store = useRobotStore.getState();
    store.installBattery("compact-lipo"); // 7.4V
    store.selectMountZone("front-left");
    store.selectMotorCatalogueItem("standard-dc"); // 12V nom, 6-14V
    store.placeMotor();

    const driverSpec: ElectricalComponentSpec = {
      specId: "spec-drv-l298n",
      componentType: "motor-driver",
      interfaces: [
        {
          interfaceId: "drv-pwr-in",
          name: "VM Power In",
          role: "power-input",
          pinIds: ["drv-vm"],
          voltageSpec: { minV: 5, nominalV: 7.4, maxV: 12 },
          currentSpec: { maxContinuousA: 20 },
          provenance: { method: "datasheet", verified: true, source: "L298N Datasheet" },
        },
        {
          interfaceId: "drv-pwr-out",
          name: "OUT A",
          role: "power-output",
          pinIds: ["drv-outa"],
          voltageSpec: { minV: 5, nominalV: 7.4, maxV: 12 },
          currentSpec: { maxContinuousA: 20 },
          provenance: { method: "datasheet", verified: true, source: "L298N Datasheet" },
        },
        {
          interfaceId: "drv-gnd",
          name: "GND",
          role: "ground",
          pinIds: ["drv-gnd-pin"],
          provenance: { method: "datasheet", verified: true, source: "L298N Datasheet" },
        },
      ],
      pins: [
        {
          pinId: "drv-vm",
          pinName: "VM",
          pinNumber: 1,
          pinType: "power",
          role: "power-input",
          direction: "input",
          supportedVoltage: { minV: 5, nominalV: 7.4, maxV: 12 },
          signalTypes: [],
          isPower: true,
          provenance: { method: "datasheet", verified: true, source: "L298N Datasheet" },
        },
        {
          pinId: "drv-outa",
          pinName: "OUT1",
          pinNumber: 2,
          pinType: "power",
          role: "power-output",
          direction: "output",
          supportedVoltage: { minV: 5, nominalV: 7.4, maxV: 12 },
          signalTypes: [],
          isPower: true,
          provenance: { method: "datasheet", verified: true, source: "L298N Datasheet" },
        },
        {
          pinId: "drv-gnd-pin",
          pinName: "GND",
          pinNumber: 3,
          pinType: "ground",
          role: "ground",
          direction: "reference",
          signalTypes: [],
          isGround: true,
          provenance: { method: "datasheet", verified: true, source: "L298N Datasheet" },
        },
      ],
      connectors: [],
      driverOrRegulatorSpec: {
        inputVoltageRangeV: { minV: 5, maxV: 12 },
        outputVoltageRangeV: { minV: 5, maxV: 12 },
        continuousCurrentPerChannelA: 12,
        channelCount: 2,
        logicControlVoltageV: 5,
      },
      assumptions: [],
      unknownFields: [],
      provenance: { method: "datasheet", verified: true, source: "L298N Datasheet" },
    };

    const driverId = useRobotStore.getState().addElectricalComponent({
      name: "Dual H-Bridge Driver",
      electricalSpec: driverSpec,
    });

    const stateAfterAdd = useRobotStore.getState();
    const bat = stateAfterAdd.parts.find((p) => p.type === "Battery")!;
    const motor = stateAfterAdd.parts.find((p) => p.type === "Motor")!;
    expect(stateAfterAdd.parts.some((p) => p.id === driverId)).toBe(true);

    // Update property patch preserves rest of spec and updates assumptions
    stateAfterAdd.updatePartElectricalProperties(driverId, {
      assumptions: ["Ambient cooling only"],
    });
    expect(
      useRobotStore.getState().parts.find((p) => p.id === driverId)?.electricalSpec?.assumptions
    ).toEqual(["Ambient cooling only"]);

    // Wire Battery -> Driver -> Motor + GND
    useRobotStore.getState().addElectricalConnection({
      sourcePartId: bat.id,
      sourceInterfaceId: "bat-power-out",
      targetPartId: driverId,
      targetInterfaceId: "drv-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    useRobotStore.getState().addElectricalConnection({
      sourcePartId: driverId,
      sourceInterfaceId: "drv-pwr-out",
      targetPartId: motor.id,
      targetInterfaceId: "motor-drive-input",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    useRobotStore.getState().addElectricalConnection({
      sourcePartId: bat.id,
      sourceInterfaceId: "bat-gnd",
      targetPartId: driverId,
      targetInterfaceId: "drv-gnd",
      connectionType: "ground",
      provenance: { method: "user-supplied" },
    });

    const report = useRobotStore.getState().validateElectricalState();
    expect(report.isValid).toBe(true);
    expect(report.errorCount).toBe(0);

    // Removing the motor cascades to remove the driver -> motor wire without leaving dangling refs
    useRobotStore.getState().removeMotor("front-left");
    expect(useRobotStore.getState().electricalConnections).toHaveLength(2);
    expect(
      useRobotStore
        .getState()
        .electricalConnections.some((c) => c.targetPartId === motor.id)
    ).toBe(false);

    // Removing the electrical driver removes both the part and remaining driver wires, undo restores
    useRobotStore.getState().removeElectricalComponent(driverId);
    expect(useRobotStore.getState().parts.some((p) => p.id === driverId)).toBe(false);
    expect(useRobotStore.getState().electricalConnections).toHaveLength(0);

    expect(useRobotStore.getState().undo()).toBe(true);
    expect(useRobotStore.getState().parts.some((p) => p.id === driverId)).toBe(true);
    expect(useRobotStore.getState().electricalConnections).toHaveLength(2);
  });

  it("enforces minimum voltage, continuous current, and motor stall current supply requirements with actionable diagnostics", () => {
    const store = useRobotStore.getState();
    store.confirmFoundation();

    // 1. Undervoltage check: 5V buck converter supplying 12V JGA25-370 motor (minVoltageV = 6.0V)
    const buckId = store.installElectricalCatalogueItem("elec-buck-5v")!;
    store.selectMountZone("front-left");
    store.selectMotorCatalogueItem("standard-dc");
    store.placeMotor();

    const state1 = useRobotStore.getState();
    const buckPart = state1.parts.find((p) => p.id === buckId)!;
    const jgaMotor = state1.parts.find((p) => p.type === "Motor")!;
    const buckSpec = resolvePartElectricalSpec(buckPart)!;
    const jgaSpec = resolvePartElectricalSpec(jgaMotor)!;

    const uvEval = evaluateElectricalCompatibility({
      sourceComponent: buckSpec,
      sourceInterface: buckSpec.interfaces.find((i) => i.interfaceId === "elec-buck-5v-pwr-out")!,
      targetComponent: jgaSpec,
      targetInterface: jgaSpec.interfaces.find((i) => i.interfaceId === "motor-drive-input")!,
    });
    expect(uvEval.status).toBe("incompatible");
    const uvCheck = uvEval.checks.find((c) => c.id === "voltage-undervoltage");
    expect(uvCheck?.status).toBe("error");
    expect(uvCheck?.message).toContain("6.0V");

    // 2. Continuous & peak/stall current check: L298N (2.0A cont / 3.0A peak) driving RS-550 (2.8A rated / 28.0A stall)
    const l298nId = store.installElectricalCatalogueItem("elec-l298n-hbridge")!;
    store.selectMountZone("front-right");
    store.selectMotorCatalogueItem("rs-550-gearmotor");
    store.placeMotor();

    const state2 = useRobotStore.getState();
    const l298nPart = state2.parts.find((p) => p.id === l298nId)!;
    const rs550Motor = state2.parts.find((p) => p.motorCatalogueId === "rs-550-gearmotor")!;
    const l298nSpec = resolvePartElectricalSpec(l298nPart)!;
    const rs550Spec = resolvePartElectricalSpec(rs550Motor)!;

    const l298OutIface = l298nSpec.interfaces.find((i) => i.interfaceId === "l298n-motor-out")!;
    const overloadEval = evaluateElectricalCompatibility({
      sourceComponent: l298nSpec,
      sourceInterface: {
        ...l298OutIface,
        voltageSpec: { minV: 7.4, nominalV: 11.1, maxV: 12.6 },
      },
      targetComponent: rs550Spec,
      targetInterface: rs550Spec.interfaces.find((i) => i.interfaceId === "motor-drive-input")!,
    });
    expect(overloadEval.status).toBe("compatible-with-warnings");
    const currentChecks = overloadEval.checks.filter((c) => c.id === "current-overload");
    expect(currentChecks.length).toBe(2);
    expect(currentChecks.some((c) => c.message.includes("2.80A continuous"))).toBe(true);
    expect(currentChecks.some((c) => c.message.includes("28.00A peak/stall"))).toBe(true);

    // 3. Peak-only stall check: TB6612 (1.2A cont / 3.2A peak) vs 37D (0.85A rated / 5.2A stall)
    const tb6612Id = store.installElectricalCatalogueItem("elec-tb6612-dual-dc")!;
    store.selectMountZone("rear-left");
    store.selectMotorCatalogueItem("high-torque-dc");
    store.placeMotor();

    const state3 = useRobotStore.getState();
    const tbSpec = resolvePartElectricalSpec(state3.parts.find((p) => p.id === tb6612Id)!)!;
    const m37dSpec = resolvePartElectricalSpec(
      state3.parts.find((p) => p.motorCatalogueId === "high-torque-dc")!
    )!;

    const tbOutIface = tbSpec.interfaces.find((i) => i.interfaceId === "tb6612-motor-out")!;
    const stallOnlyEval = evaluateElectricalCompatibility({
      sourceComponent: tbSpec,
      sourceInterface: {
        ...tbOutIface,
        voltageSpec: { minV: 7.4, nominalV: 11.1, maxV: 12.6 },
      },
      targetComponent: m37dSpec,
      targetInterface: m37dSpec.interfaces.find((i) => i.interfaceId === "motor-drive-input")!,
    });
    expect(stallOnlyEval.status).toBe("compatible-with-warnings");
    const stallChecks = stallOnlyEval.checks.filter((c) => c.id === "current-overload");
    expect(stallChecks).toHaveLength(1);
    expect(stallChecks[0].message).toContain("5.20A peak/stall");

    // 4. Properly sized driver: BTS7960 (20A cont / 43A peak) passes RS-550 cleanly with 3S LiPo
    const btsId = store.installElectricalCatalogueItem("elec-bts7960-driver")!;
    store.installBattery("standard-lipo");
    const state4 = useRobotStore.getState();
    const bat4 = state4.parts.find((p) => p.type === "Battery")!;
    const btsSpec = resolvePartElectricalSpec(state4.parts.find((p) => p.id === btsId)!)!;
    const btsOutIface = btsSpec.interfaces.find((i) => i.interfaceId === "bts7960-motor-out")!;
    const rsPassEval = evaluateElectricalCompatibility({
      sourceComponent: btsSpec,
      sourceInterface: {
        ...btsOutIface,
        voltageSpec: { minV: 9.0, nominalV: 11.1, maxV: 12.6 },
      },
      targetComponent: rs550Spec,
      targetInterface: rs550Spec.interfaces.find((i) => i.interfaceId === "motor-drive-input")!,
    });
    expect(rsPassEval.status).toBe("compatible");

    // 5. validateElectricalAssembly surfaces both undervoltage and current limit diagnostics
    const validationReport = validateElectricalAssembly({
      parts: state4.parts,
      electricalConnections: [
        {
          id: "conn-uv",
          sourcePartId: buckId,
          sourceInterfaceId: "elec-buck-5v-pwr-out",
          targetPartId: jgaMotor.id,
          targetInterfaceId: "motor-drive-input",
          connectionType: "power",
          provenance: { method: "user-supplied" },
        },
        {
          id: "conn-lipo-bts",
          sourcePartId: bat4.id,
          sourceInterfaceId: "bat-power-out",
          targetPartId: btsId,
          targetInterfaceId: "bts7960-vm-in",
          connectionType: "power",
          provenance: { method: "user-supplied" },
        },
        {
          id: "conn-lipo-l298",
          sourcePartId: bat4.id,
          sourceInterfaceId: "bat-power-out",
          targetPartId: l298nId,
          targetInterfaceId: "l298n-vm-in",
          connectionType: "power",
          provenance: { method: "user-supplied" },
        },
        {
          id: "conn-l298-rs550",
          sourcePartId: l298nId,
          sourceInterfaceId: "l298n-motor-out",
          targetPartId: rs550Motor.id,
          targetInterfaceId: "motor-drive-input",
          connectionType: "power",
          provenance: { method: "user-supplied" },
        },
      ],
    });
    expect(validationReport.isValid).toBe(false);
    expect(
      validationReport.diagnostics.some(
        (d) => d.code === "voltage-mismatch" && d.reason.includes("6.0V")
      )
    ).toBe(true);
    expect(
      validationReport.diagnostics.some(
        (d) =>
          d.code === "current-limit-exceeded" &&
          (d.reason.includes("2.80A") || d.reason.includes("28.00A") || d.reason.includes("28.0A"))
      )
    ).toBe(true);
  });

  it("Phase D: flags servo-pwm vs DC/brushless motor and non-servo driver vs servo as driver-topology-mismatch", () => {
    const store = useRobotStore.getState();
    const pcaId = store.installHardwareComponent("elec-pca9685-servo-ctrl")!;
    const l298nId = store.installHardwareComponent("elec-l298n-hbridge")!;
    const dcMotorId = store.installHardwareComponent("elec-dc-motor-actuator")!;
    const blMotorId = store.installHardwareComponent("elec-brushless-2212")!;
    const servoId = store.installHardwareComponent("elec-servo-actuator")!;

    const parts = useRobotStore.getState().parts;
    const pca = resolvePartElectricalSpec(parts.find((p) => p.id === pcaId)!)!;
    const l298n = resolvePartElectricalSpec(parts.find((p) => p.id === l298nId)!)!;
    const dcMotor = resolvePartElectricalSpec(parts.find((p) => p.id === dcMotorId)!)!;
    const blMotor = resolvePartElectricalSpec(parts.find((p) => p.id === blMotorId)!)!;
    const servo = resolvePartElectricalSpec(parts.find((p) => p.id === servoId)!)!;

    const pcaToDc = evaluateElectricalCompatibility({
      sourceComponent: pca,
      sourceInterface: pca.interfaces.find((i) => i.interfaceId === "pca-pwm-out")!,
      targetComponent: dcMotor,
      targetInterface: dcMotor.interfaces.find((i) => i.interfaceId === "motor-drive-input")!,
    });
    expect(
      pcaToDc.checks.some(
        (c) => c.id === "driver-topology-mismatch" && c.status === "error"
      )
    ).toBe(true);

    const pcaToBl = evaluateElectricalCompatibility({
      sourceComponent: pca,
      sourceInterface: pca.interfaces.find((i) => i.interfaceId === "pca-pwm-out")!,
      targetComponent: blMotor,
      targetInterface: blMotor.interfaces.find((i) => i.interfaceId === "bl-motor-drive-input")!,
    });
    expect(
      pcaToBl.checks.some(
        (c) => c.id === "driver-topology-mismatch" && c.status === "error"
      )
    ).toBe(true);

    const l298nToServo = evaluateElectricalCompatibility({
      sourceComponent: l298n,
      sourceInterface: l298n.interfaces.find((i) => i.interfaceId === "l298n-motor-out")!,
      targetComponent: servo,
      targetInterface: servo.interfaces.find((i) => i.interfaceId === "servo-pwr-in")!,
    });
    expect(
      l298nToServo.checks.some(
        (c) => c.id === "driver-topology-mismatch" && c.status === "error"
      )
    ).toBe(true);

    // Valid servo-PWM pairing passes with zero driver-topology-mismatch
    const pcaToServo = evaluateElectricalCompatibility({
      sourceComponent: pca,
      sourceInterface: pca.interfaces.find((i) => i.interfaceId === "pca-pwm-out")!,
      targetComponent: servo,
      targetInterface: servo.interfaces.find((i) => i.interfaceId === "servo-pwm-in")!,
    });
    expect(
      pcaToServo.checks.some((c) => c.id === "driver-topology-mismatch")
    ).toBe(false);
  });
});
