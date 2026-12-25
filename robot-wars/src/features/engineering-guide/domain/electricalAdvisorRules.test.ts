import { describe, expect, it } from "vitest";
import type {
  ElectricalComponentSpec,
  ElectricalConnection,
} from "../../electrical/electricalApi";
import type { RobotPart } from "../../robot-builder/mechanicalApi";
import {
  analyzeRobotEngineering,
  CONNECTIVITY_AND_CONNECTOR_GUIDANCE,
  electricalGuideAdapter,
  type EngineeringGuideInput,
} from "../engineeringGuideApi";
import { useRobotStore } from "../../../store/robotStore";

const VERIFIED_PROV = {
  method: "datasheet" as const,
  verified: true,
  source: "eg3-fixture",
};

function makePartWithSpec(
  id: string,
  name: string,
  type: RobotPart["type"],
  electricalSpec: ElectricalComponentSpec
): RobotPart {
  return {
    id,
    name,
    type,
    position: [0, 0.2, 0],
    rotation: [0, 0, 0],
    size: [0.1, 0.05, 0.1],
    color: "#334155",
    mass: 0.3,
    massKg: 0.3,
    electricalSpec,
  };
}

function makeVerifiedBattery(
  id = "bat-1",
  options?: {
    readonly nominalV?: number;
    readonly minV?: number;
    readonly maxV?: number;
    readonly maxContinuousA?: number;
    readonly peakOrStallA?: number;
    readonly omitDischargeSpecs?: boolean;
  }
): RobotPart {
  const nominalV = options?.nominalV ?? 11.1;
  const minV = options?.minV ?? 9.6;
  const maxV = options?.maxV ?? 12.6;
  const contA = options?.omitDischargeSpecs
    ? undefined
    : (options?.maxContinuousA ?? 30);
  const peakA = options?.omitDischargeSpecs
    ? undefined
    : (options?.peakOrStallA ?? 50);

  return makePartWithSpec(id, "3S Drive Battery", "Battery", {
    specId: `spec-${id}`,
    partId: id,
    componentType: "battery",
    model: "3S LiPo",
    batterySpec: {
      nominalVoltageV: nominalV,
      minOperatingVoltageV: minV,
      maxVoltageV: maxV,
      maxContinuousDischargeA: contA,
      peakDischargeA: peakA,
    },
    interfaces: [
      {
        interfaceId: "bat-out",
        name: "Main XT60 +",
        role: "power-output",
        voltageSpec: { minV, nominalV, maxV },
        currentSpec:
          contA !== undefined || peakA !== undefined
            ? { maxContinuousA: contA, peakOrStallA: peakA }
            : undefined,
        pinIds: ["bat-pos"],
        connectorId: "bat-xt60",
        groundReferenceInterfaceId: "bat-gnd",
        provenance: VERIFIED_PROV,
      },
      {
        interfaceId: "bat-gnd",
        name: "BAT-",
        role: "ground",
        pinIds: ["bat-neg"],
        connectorId: "bat-xt60",
        provenance: VERIFIED_PROV,
      },
    ],
    pins: [
      {
        pinId: "bat-pos",
        pinName: "BAT+",
        pinNumber: 1,
        pinType: "power",
        role: "power-output",
        direction: "output",
        supportedVoltage: { minV, nominalV, maxV },
        currentLimits:
          contA !== undefined || peakA !== undefined
            ? { maxContinuousA: contA, peakOrStallA: peakA }
            : undefined,
        signalTypes: [],
        isPower: true,
        connectorId: "bat-xt60",
        provenance: VERIFIED_PROV,
      },
      {
        pinId: "bat-neg",
        pinName: "GND",
        pinNumber: 2,
        pinType: "ground",
        role: "ground",
        direction: "reference",
        signalTypes: [],
        isGround: true,
        connectorId: "bat-xt60",
        provenance: VERIFIED_PROV,
      },
    ],
    connectors: [
      {
        connectorId: "bat-xt60",
        connectorType: "xt60",
        name: "XT60",
        pinCount: 2,
        pinDefinitions: [
          { pinNumber: 1, pinId: "bat-pos", label: "+" },
          { pinNumber: 2, pinId: "bat-neg", label: "-" },
        ],
        ratedCurrentA: 60,
        provenance: VERIFIED_PROV,
      },
    ],
    assumptions: [],
    unknownFields: options?.omitDischargeSpecs
      ? ["maxContinuousDischargeA"]
      : [],
    provenance: VERIFIED_PROV,
  });
}

function makeVerifiedController(id = "ctrl-1"): RobotPart {
  return makePartWithSpec(id, "Main Controller", "Controller", {
    specId: `spec-${id}`,
    partId: id,
    componentType: "controller",
    model: "RoboMCU",
    controllerSpec: {
      logicLevelV: 5.0,
      inputVoltageRangeV: { minV: 4.5, maxV: 5.5 },
      idleCurrentA: 0.25,
      communicationProtocols: ["pwm"],
    },
    interfaces: [
      {
        interfaceId: "ctrl-in",
        name: "5V Power In",
        role: "power-input",
        voltageSpec: { minV: 4.5, nominalV: 5.0, maxV: 5.5 },
        currentSpec: { nominalA: 0.25, maxContinuousA: 0.5, peakOrStallA: 0.5 },
        pinIds: ["ctrl-vcc"],
        connectorId: "ctrl-pwr-conn",
        groundReferenceInterfaceId: "ctrl-gnd",
        provenance: VERIFIED_PROV,
      },
      {
        interfaceId: "ctrl-pwm",
        name: "PWM Drive Out",
        role: "signal-output",
        voltageSpec: { minV: 0, nominalV: 5.0, maxV: 5.0 },
        supportedSignals: ["pwm"],
        pinIds: ["ctrl-d3"],
        connectorId: "ctrl-sig-conn",
        groundReferenceInterfaceId: "ctrl-gnd",
        provenance: VERIFIED_PROV,
      },
      {
        interfaceId: "ctrl-gnd",
        name: "GND",
        role: "ground",
        pinIds: ["ctrl-gnd-pin"],
        connectorId: "ctrl-pwr-conn",
        provenance: VERIFIED_PROV,
      },
    ],
    pins: [
      {
        pinId: "ctrl-vcc",
        pinName: "5V",
        pinNumber: 1,
        pinType: "power",
        role: "power-input",
        direction: "input",
        supportedVoltage: { minV: 4.5, nominalV: 5.0, maxV: 5.5 },
        currentLimits: { maxContinuousA: 0.5, peakOrStallA: 0.5 },
        signalTypes: [],
        isPower: true,
        connectorId: "ctrl-pwr-conn",
        provenance: VERIFIED_PROV,
      },
      {
        pinId: "ctrl-gnd-pin",
        pinName: "GND",
        pinNumber: 2,
        pinType: "ground",
        role: "ground",
        direction: "reference",
        signalTypes: [],
        isGround: true,
        connectorId: "ctrl-pwr-conn",
        provenance: VERIFIED_PROV,
      },
      {
        pinId: "ctrl-d3",
        pinName: "D3 PWM",
        pinNumber: 3,
        pinType: "signal",
        role: "signal-output",
        direction: "output",
        supportedVoltage: { minV: 0, nominalV: 5.0, maxV: 5.0 },
        signalTypes: ["pwm"],
        pwmCapable: true,
        connectorId: "ctrl-sig-conn",
        provenance: VERIFIED_PROV,
      },
    ],
    connectors: [
      {
        connectorId: "ctrl-pwr-conn",
        connectorType: "xt60",
        name: "Power Bus",
        pinCount: 2,
        pinDefinitions: [
          { pinNumber: 1, pinId: "ctrl-vcc", label: "5V" },
          { pinNumber: 2, pinId: "ctrl-gnd-pin", label: "GND" },
        ],
        provenance: VERIFIED_PROV,
      },
      {
        connectorId: "ctrl-sig-conn",
        connectorType: "dupont-header",
        name: "PWM Header",
        pinCount: 1,
        pinDefinitions: [{ pinNumber: 1, pinId: "ctrl-d3", label: "PWM" }],
        provenance: VERIFIED_PROV,
      },
    ],
    assumptions: [],
    unknownFields: [],
    provenance: VERIFIED_PROV,
  });
}

function makeVerifiedBuck(id = "buck-1", maxContA = 5.0): RobotPart {
  return makePartWithSpec(id, "5V Buck Converter", "Structural Block", {
    specId: `spec-${id}`,
    partId: id,
    componentType: "voltage-regulator",
    model: "5V Buck",
    driverOrRegulatorSpec: {
      powerRole: "buck",
      inputVoltageRangeV: { minV: 7.0, maxV: 24.0 },
      outputVoltageRangeV: { minV: 4.9, maxV: 5.1 },
      continuousCurrentPerChannelA: maxContA,
      peakCurrentA: maxContA,
      efficiency: 0.9,
      quiescentCurrentA: 0.01,
    },
    interfaces: [
      {
        interfaceId: "buck-in",
        name: "VIN",
        role: "power-input",
        voltageSpec: { minV: 7.0, maxV: 24.0 },
        currentSpec: { maxContinuousA: maxContA, peakOrStallA: maxContA },
        pinIds: ["buck-vin"],
        connectorId: "buck-conn",
        groundReferenceInterfaceId: "buck-gnd",
        provenance: VERIFIED_PROV,
      },
      {
        interfaceId: "buck-out",
        name: "5V OUT",
        role: "power-output",
        voltageSpec: { minV: 4.9, nominalV: 5.0, maxV: 5.1 },
        currentSpec: { maxContinuousA: maxContA, peakOrStallA: maxContA },
        pinIds: ["buck-vout"],
        connectorId: "buck-conn",
        groundReferenceInterfaceId: "buck-gnd",
        provenance: VERIFIED_PROV,
      },
      {
        interfaceId: "buck-gnd",
        name: "GND",
        role: "ground",
        pinIds: ["buck-gnd-pin"],
        connectorId: "buck-conn",
        provenance: VERIFIED_PROV,
      },
    ],
    pins: [
      {
        pinId: "buck-vin",
        pinName: "VIN",
        pinNumber: 1,
        pinType: "power",
        role: "power-input",
        direction: "input",
        supportedVoltage: { minV: 7.0, maxV: 24.0 },
        currentLimits: { maxContinuousA: maxContA, peakOrStallA: maxContA },
        signalTypes: [],
        isPower: true,
        connectorId: "buck-conn",
        provenance: VERIFIED_PROV,
      },
      {
        pinId: "buck-vout",
        pinName: "VOUT",
        pinNumber: 2,
        pinType: "power",
        role: "power-output",
        direction: "output",
        supportedVoltage: { minV: 4.9, nominalV: 5.0, maxV: 5.1 },
        currentLimits: { maxContinuousA: maxContA, peakOrStallA: maxContA },
        signalTypes: [],
        isPower: true,
        connectorId: "buck-conn",
        provenance: VERIFIED_PROV,
      },
      {
        pinId: "buck-gnd-pin",
        pinName: "GND",
        pinNumber: 3,
        pinType: "ground",
        role: "ground",
        direction: "reference",
        signalTypes: [],
        isGround: true,
        connectorId: "buck-conn",
        provenance: VERIFIED_PROV,
      },
    ],
    connectors: [
      {
        connectorId: "buck-conn",
        connectorType: "xt60",
        name: "Buck Terminals",
        pinCount: 3,
        pinDefinitions: [
          { pinNumber: 1, pinId: "buck-vin", label: "IN" },
          { pinNumber: 2, pinId: "buck-vout", label: "OUT" },
          { pinNumber: 3, pinId: "buck-gnd-pin", label: "GND" },
        ],
        ratedCurrentA: 60,
        provenance: VERIFIED_PROV,
      },
    ],
    assumptions: [],
    unknownFields: [],
    provenance: VERIFIED_PROV,
  });
}

function makeVerifiedMotorDriver(
  id = "esc-1",
  maxContA = 20,
  peakA = 30
): RobotPart {
  return makePartWithSpec(id, "Brushed ESC", "Structural Block", {
    specId: `spec-${id}`,
    partId: id,
    componentType: "motor-driver",
    model: "20A Brushed ESC",
    driverOrRegulatorSpec: {
      powerRole: "motor-driver",
      inputVoltageRangeV: { minV: 6.0, maxV: 14.0 },
      continuousCurrentPerChannelA: maxContA,
      peakCurrentA: peakA,
      quiescentCurrentA: 0.05,
    },
    interfaces: [
      {
        interfaceId: "esc-bat-in",
        name: "Battery In",
        role: "power-input",
        voltageSpec: { minV: 6.0, nominalV: 11.1, maxV: 14.0 },
        currentSpec: { nominalA: 0.05, maxContinuousA: maxContA, peakOrStallA: peakA },
        pinIds: ["esc-vin"],
        connectorId: "esc-pwr-conn",
        groundReferenceInterfaceId: "esc-gnd",
        provenance: VERIFIED_PROV,
      },
      {
        interfaceId: "esc-motor-out",
        name: "Motor Out",
        role: "power-output",
        voltageSpec: { minV: 6.0, nominalV: 11.1, maxV: 14.0 },
        currentSpec: { maxContinuousA: maxContA, peakOrStallA: peakA },
        pinIds: ["esc-mplus"],
        connectorId: "esc-pwr-conn",
        groundReferenceInterfaceId: "esc-gnd",
        provenance: VERIFIED_PROV,
      },
      {
        interfaceId: "esc-pwm-in",
        name: "PWM Input",
        role: "signal-input",
        voltageSpec: { minV: 0, nominalV: 5.0, maxV: 5.5 },
        supportedSignals: ["pwm"],
        pinIds: ["esc-sig-pin"],
        connectorId: "esc-sig-conn",
        groundReferenceInterfaceId: "esc-gnd",
        provenance: VERIFIED_PROV,
      },
      {
        interfaceId: "esc-gnd",
        name: "GND",
        role: "ground",
        pinIds: ["esc-gnd-pin"],
        connectorId: "esc-pwr-conn",
        provenance: VERIFIED_PROV,
      },
    ],
    pins: [
      {
        pinId: "esc-vin",
        pinName: "VIN",
        pinNumber: 1,
        pinType: "power",
        role: "power-input",
        direction: "input",
        supportedVoltage: { minV: 6.0, nominalV: 11.1, maxV: 14.0 },
        currentLimits: { maxContinuousA: maxContA, peakOrStallA: peakA },
        signalTypes: [],
        isPower: true,
        connectorId: "esc-pwr-conn",
        provenance: VERIFIED_PROV,
      },
      {
        pinId: "esc-mplus",
        pinName: "M+",
        pinNumber: 2,
        pinType: "power",
        role: "power-output",
        direction: "output",
        supportedVoltage: { minV: 6.0, nominalV: 11.1, maxV: 14.0 },
        currentLimits: { maxContinuousA: maxContA, peakOrStallA: peakA },
        signalTypes: [],
        isPower: true,
        connectorId: "esc-pwr-conn",
        provenance: VERIFIED_PROV,
      },
      {
        pinId: "esc-gnd-pin",
        pinName: "GND",
        pinNumber: 3,
        pinType: "ground",
        role: "ground",
        direction: "reference",
        signalTypes: [],
        isGround: true,
        connectorId: "esc-pwr-conn",
        provenance: VERIFIED_PROV,
      },
      {
        pinId: "esc-sig-pin",
        pinName: "PWM",
        pinNumber: 4,
        pinType: "signal",
        role: "signal-input",
        direction: "input",
        supportedVoltage: { minV: 0, nominalV: 5.0, maxV: 5.5 },
        signalTypes: ["pwm"],
        pwmCapable: true,
        connectorId: "esc-sig-conn",
        provenance: VERIFIED_PROV,
      },
    ],
    connectors: [
      {
        connectorId: "esc-pwr-conn",
        connectorType: "xt60",
        name: "Power",
        pinCount: 3,
        pinDefinitions: [
          { pinNumber: 1, pinId: "esc-vin", label: "IN" },
          { pinNumber: 2, pinId: "esc-mplus", label: "OUT" },
          { pinNumber: 3, pinId: "esc-gnd-pin", label: "GND" },
        ],
        ratedCurrentA: 60,
        provenance: VERIFIED_PROV,
      },
      {
        connectorId: "esc-sig-conn",
        connectorType: "dupont-header",
        name: "PWM Header",
        pinCount: 1,
        pinDefinitions: [{ pinNumber: 1, pinId: "esc-sig-pin", label: "PWM" }],
        provenance: VERIFIED_PROV,
      },
    ],
    assumptions: [],
    unknownFields: [],
    provenance: VERIFIED_PROV,
  });
}

function makeVerifiedMotor(
  id = "motor-1",
  options?: {
    readonly nominalA?: number;
    readonly maxContinuousA?: number;
    readonly stallA?: number;
    readonly omitCurrentSpecs?: boolean;
  }
): RobotPart {
  const nominalA = options?.omitCurrentSpecs
    ? undefined
    : (options?.nominalA ?? 4.0);
  const maxContA = options?.omitCurrentSpecs
    ? undefined
    : (options?.maxContinuousA ?? 6.0);
  const stallA = options?.omitCurrentSpecs
    ? undefined
    : (options?.stallA ?? 12.0);

  return makePartWithSpec(id, `Drive Motor ${id}`, "Motor", {
    specId: `spec-${id}`,
    partId: id,
    componentType: "motor",
    model: "12V Brushed Motor",
    motorSpec: {
      nominalVoltageV: 11.1,
      minVoltageV: 6.0,
      maxVoltageV: 14.0,
      ratedCurrentA: nominalA,
      stallCurrentA: stallA,
    },
    interfaces: [
      {
        interfaceId: "motor-in",
        name: "Motor Leads",
        role: "power-input",
        voltageSpec: { minV: 6.0, nominalV: 11.1, maxV: 14.0 },
        currentSpec:
          nominalA !== undefined || stallA !== undefined
            ? { nominalA, maxContinuousA: maxContA, peakOrStallA: stallA }
            : undefined,
        pinIds: ["motor-pos"],
        connectorId: "motor-conn",
        groundReferenceInterfaceId: "motor-gnd",
        provenance: VERIFIED_PROV,
      },
      {
        interfaceId: "motor-gnd",
        name: "Motor GND",
        role: "ground",
        pinIds: ["motor-neg"],
        connectorId: "motor-conn",
        provenance: VERIFIED_PROV,
      },
    ],
    pins: [
      {
        pinId: "motor-pos",
        pinName: "M+",
        pinNumber: 1,
        pinType: "power",
        role: "power-input",
        direction: "input",
        supportedVoltage: { minV: 6.0, nominalV: 11.1, maxV: 14.0 },
        currentLimits:
          maxContA !== undefined || stallA !== undefined
            ? { maxContinuousA: maxContA, peakOrStallA: stallA }
            : undefined,
        signalTypes: [],
        isPower: true,
        connectorId: "motor-conn",
        provenance: VERIFIED_PROV,
      },
      {
        pinId: "motor-neg",
        pinName: "M-",
        pinNumber: 2,
        pinType: "ground",
        role: "ground",
        direction: "reference",
        signalTypes: [],
        isGround: true,
        connectorId: "motor-conn",
        provenance: VERIFIED_PROV,
      },
    ],
    connectors: [
      {
        connectorId: "motor-conn",
        connectorType: "xt60",
        name: "XT60",
        pinCount: 2,
        pinDefinitions: [
          { pinNumber: 1, pinId: "motor-pos", label: "+" },
          { pinNumber: 2, pinId: "motor-neg", label: "-" },
        ],
        ratedCurrentA: 60,
        provenance: VERIFIED_PROV,
      },
    ],
    assumptions: [],
    unknownFields: options?.omitCurrentSpecs ? ["currentSpec"] : [],
    provenance: VERIFIED_PROV,
  });
}

function makeVerifiedLoad(
  id: string,
  name: string,
  options?: {
    readonly nominalA?: number;
    readonly maxContA?: number;
    readonly peakA?: number;
    readonly minV?: number;
    readonly nominalV?: number;
    readonly maxV?: number;
  }
): RobotPart {
  const nominalA = options?.nominalA ?? 0.5;
  const maxContA = options?.maxContA ?? nominalA;
  const peakA = options?.peakA ?? maxContA;
  const minV = options?.minV ?? 4.5;
  const nominalV = options?.nominalV ?? 5.0;
  const maxV = options?.maxV ?? 5.5;

  return makePartWithSpec(id, name, "Structural Block", {
    specId: `spec-${id}`,
    partId: id,
    componentType: "actuator",
    model: name,
    interfaces: [
      {
        interfaceId: "load-in",
        name: "Power In",
        role: "power-input",
        voltageSpec: { minV, nominalV, maxV },
        currentSpec: { nominalA, maxContinuousA: maxContA, peakOrStallA: peakA },
        pinIds: ["load-vcc"],
        connectorId: "load-conn",
        groundReferenceInterfaceId: "load-gnd",
        provenance: VERIFIED_PROV,
      },
      {
        interfaceId: "load-gnd",
        name: "GND",
        role: "ground",
        pinIds: ["load-gnd-pin"],
        connectorId: "load-conn",
        provenance: VERIFIED_PROV,
      },
    ],
    pins: [
      {
        pinId: "load-vcc",
        pinName: "VCC",
        pinNumber: 1,
        pinType: "power",
        role: "power-input",
        direction: "input",
        supportedVoltage: { minV, nominalV, maxV },
        currentLimits: { maxContinuousA: maxContA, peakOrStallA: peakA },
        signalTypes: [],
        isPower: true,
        connectorId: "load-conn",
        provenance: VERIFIED_PROV,
      },
      {
        pinId: "load-gnd-pin",
        pinName: "GND",
        pinNumber: 2,
        pinType: "ground",
        role: "ground",
        direction: "reference",
        signalTypes: [],
        isGround: true,
        connectorId: "load-conn",
        provenance: VERIFIED_PROV,
      },
    ],
    connectors: [
      {
        connectorId: "load-conn",
        connectorType: "xt60",
        name: "XT60",
        pinCount: 2,
        pinDefinitions: [
          { pinNumber: 1, pinId: "load-vcc", label: "+" },
          { pinNumber: 2, pinId: "load-gnd-pin", label: "-" },
        ],
        ratedCurrentA: 60,
        provenance: VERIFIED_PROV,
      },
    ],
    assumptions: [],
    unknownFields: [],
    provenance: VERIFIED_PROV,
  });
}

function makeGuideInput(
  parts: readonly RobotPart[],
  electricalConnections: readonly ElectricalConnection[]
): EngineeringGuideInput {
  return {
    parts,
    connections: [],
    electricalConnections,
    foundation: null,
    drivetrain: null,
    visualProgram: null,
  };
}

describe("EG-3 Electrical Engineering Advisor", () => {
  it("reports healthy battery -> buck/controller & driver -> motor assemblies cleanly with zero false warnings or runtime fabrication", () => {
    const bat = makeVerifiedBattery();
    const buck = makeVerifiedBuck();
    const ctrl = makeVerifiedController();
    const esc = makeVerifiedMotorDriver();
    const motor = makeVerifiedMotor();

    const conns: ElectricalConnection[] = [
      {
        id: "c-bat-buck",
        sourcePartId: bat.id,
        sourceInterfaceId: "bat-out",
        sourcePinId: "bat-pos",
        targetPartId: buck.id,
        targetInterfaceId: "buck-in",
        targetPinId: "buck-vin",
        connectionType: "power",
        provenance: VERIFIED_PROV,
      },
      {
        id: "c-buck-ctrl",
        sourcePartId: buck.id,
        sourceInterfaceId: "buck-out",
        sourcePinId: "buck-vout",
        targetPartId: ctrl.id,
        targetInterfaceId: "ctrl-in",
        targetPinId: "ctrl-vcc",
        connectionType: "power",
        provenance: VERIFIED_PROV,
      },
      {
        id: "c-bat-esc",
        sourcePartId: bat.id,
        sourceInterfaceId: "bat-out",
        sourcePinId: "bat-pos",
        targetPartId: esc.id,
        targetInterfaceId: "esc-bat-in",
        targetPinId: "esc-vin",
        connectionType: "power",
        provenance: VERIFIED_PROV,
      },
      {
        id: "c-esc-motor",
        sourcePartId: esc.id,
        sourceInterfaceId: "esc-motor-out",
        sourcePinId: "esc-mplus",
        targetPartId: motor.id,
        targetInterfaceId: "motor-in",
        targetPinId: "motor-pos",
        connectionType: "power",
        provenance: VERIFIED_PROV,
      },
      {
        id: "c-ctrl-esc-pwm",
        sourcePartId: ctrl.id,
        sourceInterfaceId: "ctrl-pwm",
        sourcePinId: "ctrl-d3",
        targetPartId: esc.id,
        targetInterfaceId: "esc-pwm-in",
        targetPinId: "esc-sig-pin",
        connectionType: "signal",
        signalProtocol: "pwm",
        provenance: VERIFIED_PROV,
      },
      {
        id: "g-buck",
        sourcePartId: bat.id,
        sourceInterfaceId: "bat-gnd",
        sourcePinId: "bat-neg",
        targetPartId: buck.id,
        targetInterfaceId: "buck-gnd",
        targetPinId: "buck-gnd-pin",
        connectionType: "ground",
        provenance: VERIFIED_PROV,
      },
      {
        id: "g-ctrl",
        sourcePartId: bat.id,
        sourceInterfaceId: "bat-gnd",
        sourcePinId: "bat-neg",
        targetPartId: ctrl.id,
        targetInterfaceId: "ctrl-gnd",
        targetPinId: "ctrl-gnd-pin",
        connectionType: "ground",
        provenance: VERIFIED_PROV,
      },
      {
        id: "g-esc",
        sourcePartId: bat.id,
        sourceInterfaceId: "bat-gnd",
        sourcePinId: "bat-neg",
        targetPartId: esc.id,
        targetInterfaceId: "esc-gnd",
        targetPinId: "esc-gnd-pin",
        connectionType: "ground",
        provenance: VERIFIED_PROV,
      },
      {
        id: "g-motor",
        sourcePartId: bat.id,
        sourceInterfaceId: "bat-gnd",
        sourcePinId: "bat-neg",
        targetPartId: motor.id,
        targetInterfaceId: "motor-gnd",
        targetPinId: "motor-neg",
        connectionType: "ground",
        provenance: VERIFIED_PROV,
      },
    ];

    const findings = electricalGuideAdapter.analyze(
      makeGuideInput([bat, buck, ctrl, esc, motor], conns)
    );

    expect(
      findings.filter(
        (f) =>
          f.kind === "error" ||
          f.kind === "warning" ||
          f.kind === "suggestion" ||
          f.verificationStatus === "unverified"
      )
    ).toEqual([]);
    expect(
      findings.some(
        (f) =>
          f.code === "electrical-topology-verified" && f.kind === "passed"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) => f.code === "power-distribution-verified" && f.kind === "passed"
      )
    ).toBe(true);
    expect(
      findings.some((f) => f.title.toLowerCase().includes("runtime"))
    ).toBe(false);
  });

  it("detects voltage incompatibility and unregulated voltage-sag headroom with clear targets and consequences", () => {
    const bat = makeVerifiedBattery();
    const ctrl = makeVerifiedController();
    const overvoltFindings = electricalGuideAdapter.analyze(
      makeGuideInput(
        [bat, ctrl],
        [
          {
            id: "c-ov",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-out",
            sourcePinId: "bat-pos",
            targetPartId: ctrl.id,
            targetInterfaceId: "ctrl-in",
            targetPinId: "ctrl-vcc",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-ov",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: ctrl.id,
            targetInterfaceId: "ctrl-gnd",
            targetPinId: "ctrl-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
        ]
      )
    );
    const voltageErr = overvoltFindings.find(
      (f) => f.code === "voltage-mismatch" && f.kind === "error"
    );
    expect(voltageErr?.category).toBe("Electrical Compatibility");
    expect(voltageErr?.consequence).toContain("damage");
    expect(voltageErr?.correctiveAction).toBeTruthy();
    expect(voltageErr?.target).toEqual(
      expect.objectContaining({
        partId: ctrl.id,
        relatedPartId: bat.id,
        connectionId: "c-ov",
      })
    );

    const tightLoad = makeVerifiedLoad("load-sag", "Payload Solenoid", {
      minV: 9.5,
      nominalV: 11.1,
      maxV: 13.0,
      nominalA: 1.0,
      maxContA: 2.0,
      peakA: 3.0,
    });
    const sagFindings = electricalGuideAdapter.analyze(
      makeGuideInput(
        [bat, tightLoad],
        [
          {
            id: "c-sag",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-out",
            sourcePinId: "bat-pos",
            targetPartId: tightLoad.id,
            targetInterfaceId: "load-in",
            targetPinId: "load-vcc",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-sag",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: tightLoad.id,
            targetInterfaceId: "load-gnd",
            targetPinId: "load-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
        ]
      )
    );
    const sagSuggestion = sagFindings.find(
      (f) => f.code === "voltage-sag-headroom-tight"
    );
    expect(sagSuggestion?.kind).toBe("suggestion");
    expect(sagSuggestion?.category).toBe("Power Distribution");
    expect(sagSuggestion?.target?.partId).toBe(tightLoad.id);
  });

  it("identifies motor-without-driver wiring, uncommanded drivers, and driver peak current faults", () => {
    const bat = makeVerifiedBattery();
    const motor = makeVerifiedMotor();
    const directFindings = electricalGuideAdapter.analyze(
      makeGuideInput(
        [bat, motor],
        [
          {
            id: "c-direct-motor",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-out",
            sourcePinId: "bat-pos",
            targetPartId: motor.id,
            targetInterfaceId: "motor-in",
            targetPinId: "motor-pos",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-direct-motor",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: motor.id,
            targetInterfaceId: "motor-gnd",
            targetPinId: "motor-neg",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
        ]
      )
    );
    const noDriverWarn = directFindings.find(
      (f) => f.code === "motor-wired-without-driver"
    );
    expect(noDriverWarn?.kind).toBe("warning");
    expect(noDriverWarn?.category).toBe("Electrical Compatibility");
    expect(noDriverWarn?.target).toEqual(
      expect.objectContaining({
        partId: motor.id,
        relatedPartId: bat.id,
        connectionId: "c-direct-motor",
      })
    );

    const bigEsc = makeVerifiedMotorDriver("esc-2", 25, 22);
    const stallMotor = makeVerifiedMotor("motor-stall", {
      nominalA: 6,
      maxContinuousA: 10,
      stallA: 24,
    });
    const ctrl = makeVerifiedController();
    const buck = makeVerifiedBuck();
    const driverFindings = electricalGuideAdapter.analyze(
      makeGuideInput(
        [bat, buck, ctrl, bigEsc, stallMotor],
        [
          {
            id: "c-bb",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-out",
            sourcePinId: "bat-pos",
            targetPartId: buck.id,
            targetInterfaceId: "buck-in",
            targetPinId: "buck-vin",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-bc",
            sourcePartId: buck.id,
            sourceInterfaceId: "buck-out",
            sourcePinId: "buck-vout",
            targetPartId: ctrl.id,
            targetInterfaceId: "ctrl-in",
            targetPinId: "ctrl-vcc",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-be",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-out",
            sourcePinId: "bat-pos",
            targetPartId: bigEsc.id,
            targetInterfaceId: "esc-bat-in",
            targetPinId: "esc-vin",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-em",
            sourcePartId: bigEsc.id,
            sourceInterfaceId: "esc-motor-out",
            sourcePinId: "esc-mplus",
            targetPartId: stallMotor.id,
            targetInterfaceId: "motor-in",
            targetPinId: "motor-pos",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-1",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: buck.id,
            targetInterfaceId: "buck-gnd",
            targetPinId: "buck-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-2",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: ctrl.id,
            targetInterfaceId: "ctrl-gnd",
            targetPinId: "ctrl-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-3",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: bigEsc.id,
            targetInterfaceId: "esc-gnd",
            targetPinId: "esc-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-4",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: stallMotor.id,
            targetInterfaceId: "motor-gnd",
            targetPinId: "motor-neg",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
        ]
      )
    );

    const noSigSuggestion = driverFindings.find(
      (f) => f.code === "driver-missing-control-signal"
    );
    expect(noSigSuggestion?.kind).toBe("suggestion");
    expect(noSigSuggestion?.target).toEqual(
      expect.objectContaining({
        partId: bigEsc.id,
        interfaceId: "esc-pwm-in",
      })
    );

    const peakWarn = driverFindings.find(
      (f) => f.code === "driver-peak-current-exceeded"
    );
    expect(peakWarn?.kind).toBe("warning");
    expect(peakWarn?.target).toEqual(
      expect.objectContaining({
        partId: bigEsc.id,
        relatedPartId: stallMotor.id,
        connectionId: "c-em",
      })
    );
  });

  it("identifies overloaded rails, tight continuous current headroom, and combined peak demand with consumer attribution", () => {
    const bat = makeVerifiedBattery();
    const buck = makeVerifiedBuck("buck-3a", 3.0);
    const loadA = makeVerifiedLoad("load-a", "Servo Arm A", {
      nominalA: 1.4,
      maxContA: 1.4,
      peakA: 2.2,
    });
    const loadB = makeVerifiedLoad("load-b", "Servo Arm B", {
      nominalA: 1.2,
      maxContA: 1.2,
      peakA: 2.0,
    });

    const tightFindings = electricalGuideAdapter.analyze(
      makeGuideInput(
        [bat, buck, loadA, loadB],
        [
          {
            id: "c-bat-buck",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-out",
            sourcePinId: "bat-pos",
            targetPartId: buck.id,
            targetInterfaceId: "buck-in",
            targetPinId: "buck-vin",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-a",
            sourcePartId: buck.id,
            sourceInterfaceId: "buck-out",
            sourcePinId: "buck-vout",
            targetPartId: loadA.id,
            targetInterfaceId: "load-in",
            targetPinId: "load-vcc",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-b",
            sourcePartId: buck.id,
            sourceInterfaceId: "buck-out",
            sourcePinId: "buck-vout",
            targetPartId: loadB.id,
            targetInterfaceId: "load-in",
            targetPinId: "load-vcc",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-buck",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: buck.id,
            targetInterfaceId: "buck-gnd",
            targetPinId: "buck-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-a",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: loadA.id,
            targetInterfaceId: "load-gnd",
            targetPinId: "load-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-b",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: loadB.id,
            targetInterfaceId: "load-gnd",
            targetPinId: "load-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
        ]
      )
    );

    const headroomFinding = tightFindings.find(
      (f) => f.code === "rail-current-headroom-tight"
    );
    expect(headroomFinding?.kind).toBe("suggestion");
    expect(headroomFinding?.explanation).toContain("Servo Arm A");
    expect(headroomFinding?.target?.partId).toBe(buck.id);

    const peakDemandFinding = tightFindings.find(
      (f) => f.code === "rail-peak-current-demand"
    );
    expect(peakDemandFinding?.kind).toBe("warning");
    expect(peakDemandFinding?.explanation).toContain("Servo Arm A");
    expect(peakDemandFinding?.target?.partId).toBe(buck.id);

    const heavyLoadA = makeVerifiedLoad("load-a", "Servo Arm A", {
      nominalA: 2.4,
      maxContA: 2.4,
      peakA: 2.4,
    });
    const overloadReport = analyzeRobotEngineering(
      makeGuideInput(
        [bat, buck, heavyLoadA, loadB],
        [
          {
            id: "c-bat-buck",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-out",
            sourcePinId: "bat-pos",
            targetPartId: buck.id,
            targetInterfaceId: "buck-in",
            targetPinId: "buck-vin",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-a",
            sourcePartId: buck.id,
            sourceInterfaceId: "buck-out",
            sourcePinId: "buck-vout",
            targetPartId: heavyLoadA.id,
            targetInterfaceId: "load-in",
            targetPinId: "load-vcc",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-b",
            sourcePartId: buck.id,
            sourceInterfaceId: "buck-out",
            sourcePinId: "buck-vout",
            targetPartId: loadB.id,
            targetInterfaceId: "load-in",
            targetPinId: "load-vcc",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-buck",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: buck.id,
            targetInterfaceId: "buck-gnd",
            targetPinId: "buck-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-a",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: heavyLoadA.id,
            targetInterfaceId: "load-gnd",
            targetPinId: "load-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-b",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: loadB.id,
            targetInterfaceId: "load-gnd",
            targetPinId: "load-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
        ]
      ),
      { adapters: [electricalGuideAdapter] }
    );

    const overloadCount = overloadReport.findings.filter(
      (f) =>
        f.code === "regulator-overload" || f.code === "rail-current-exceeded"
    ).length;
    expect(overloadCount).toBe(1);
    expect(
      overloadReport.findings.some(
        (f) => f.code === "rail-current-headroom-tight"
      )
    ).toBe(false);
  });

  it("handles missing battery discharge specs, unverified current specs, and missing battery source without passing or fabricating data", () => {
    const unspecBat = makeVerifiedBattery("bat-unspec", {
      omitDischargeSpecs: true,
    });
    const esc = makeVerifiedMotorDriver();
    const unspecMotor = makeVerifiedMotor("motor-unspec", {
      omitCurrentSpecs: true,
    });
    const ctrl = makeVerifiedController();
    const buck = makeVerifiedBuck();

    const unverifiedFindings = electricalGuideAdapter.analyze(
      makeGuideInput(
        [unspecBat, buck, ctrl, esc, unspecMotor],
        [
          {
            id: "c-bb",
            sourcePartId: unspecBat.id,
            sourceInterfaceId: "bat-out",
            sourcePinId: "bat-pos",
            targetPartId: buck.id,
            targetInterfaceId: "buck-in",
            targetPinId: "buck-vin",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-bc",
            sourcePartId: buck.id,
            sourceInterfaceId: "buck-out",
            sourcePinId: "buck-vout",
            targetPartId: ctrl.id,
            targetInterfaceId: "ctrl-in",
            targetPinId: "ctrl-vcc",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-be",
            sourcePartId: unspecBat.id,
            sourceInterfaceId: "bat-out",
            sourcePinId: "bat-pos",
            targetPartId: esc.id,
            targetInterfaceId: "esc-bat-in",
            targetPinId: "esc-vin",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-em",
            sourcePartId: esc.id,
            sourceInterfaceId: "esc-motor-out",
            sourcePinId: "esc-mplus",
            targetPartId: unspecMotor.id,
            targetInterfaceId: "motor-in",
            targetPinId: "motor-pos",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-sig",
            sourcePartId: ctrl.id,
            sourceInterfaceId: "ctrl-pwm",
            sourcePinId: "ctrl-d3",
            targetPartId: esc.id,
            targetInterfaceId: "esc-pwm-in",
            targetPinId: "esc-sig-pin",
            connectionType: "signal",
            signalProtocol: "pwm",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-1",
            sourcePartId: unspecBat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: buck.id,
            targetInterfaceId: "buck-gnd",
            targetPinId: "buck-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-2",
            sourcePartId: unspecBat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: ctrl.id,
            targetInterfaceId: "ctrl-gnd",
            targetPinId: "ctrl-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-3",
            sourcePartId: unspecBat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: esc.id,
            targetInterfaceId: "esc-gnd",
            targetPinId: "esc-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-4",
            sourcePartId: unspecBat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: unspecMotor.id,
            targetInterfaceId: "motor-gnd",
            targetPinId: "motor-neg",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
        ]
      )
    );

    expect(
      unverifiedFindings.some(
        (f) =>
          f.code === "missing-electrical-spec" &&
          f.verificationStatus === "unverified" &&
          f.target?.partId === unspecBat.id
      )
    ).toBe(true);
    // Avoid duplicate battery-discharge-unverified when missing-electrical-spec is already emitted
    expect(
      unverifiedFindings.some(
        (f) => f.code === "battery-discharge-unverified"
      )
    ).toBe(false);

    // Battery with connector current limit only (cell discharge rating unknown) triggers battery-discharge-unverified
    const connectorOnlyBat = makeVerifiedBattery("bat-conn-only", {
      omitDischargeSpecs: true,
    });
    const connectorOnlySpec = connectorOnlyBat.electricalSpec!;
    const patchedBat: RobotPart = {
      ...connectorOnlyBat,
      electricalSpec: {
        ...connectorOnlySpec,
        interfaces: connectorOnlySpec.interfaces.map((iface) =>
          iface.interfaceId === "bat-out"
            ? { ...iface, currentSpec: { maxContinuousA: 60 } }
            : iface
        ),
      },
    };
    const cellUnverifiedFindings = electricalGuideAdapter.analyze(
      makeGuideInput(
        [patchedBat, buck],
        [
          {
            id: "c-conn-only",
            sourcePartId: patchedBat.id,
            sourceInterfaceId: "bat-out",
            sourcePinId: "bat-pos",
            targetPartId: buck.id,
            targetInterfaceId: "buck-in",
            targetPinId: "buck-vin",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "g-conn-only",
            sourcePartId: patchedBat.id,
            sourceInterfaceId: "bat-gnd",
            sourcePinId: "bat-neg",
            targetPartId: buck.id,
            targetInterfaceId: "buck-gnd",
            targetPinId: "buck-gnd-pin",
            connectionType: "ground",
            provenance: VERIFIED_PROV,
          },
        ]
      )
    );
    expect(
      cellUnverifiedFindings.some(
        (f) =>
          f.code === "battery-discharge-unverified" &&
          f.verificationStatus === "unverified" &&
          f.target?.partId === patchedBat.id
      )
    ).toBe(true);
    expect(
      unverifiedFindings.some(
        (f) =>
          f.verificationStatus === "unverified" &&
          (f.target?.partId === unspecMotor.id ||
            f.target?.relatedPartId === unspecMotor.id)
      )
    ).toBe(true);
    expect(
      unverifiedFindings.some((f) => f.code === "power-distribution-verified")
    ).toBe(false);

    const noBatFindings = electricalGuideAdapter.analyze(
      makeGuideInput(
        [buck, ctrl],
        [
          {
            id: "c-no-bat",
            sourcePartId: buck.id,
            sourceInterfaceId: "buck-out",
            sourcePinId: "buck-vout",
            targetPartId: ctrl.id,
            targetInterfaceId: "ctrl-in",
            targetPinId: "ctrl-vcc",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
        ]
      )
    );
    expect(
      noBatFindings.some(
        (f) =>
          f.code === "missing-battery-source" &&
          f.kind === "warning" &&
          f.category === "Battery & Supply"
      )
    ).toBe(true);
  });

  it("flags solderless breadboard motor/high-current loads, jumper >2A paths, and exposes connectivity/connector guidance", () => {
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.confirmFoundation();
    const batId = store.installBattery("compact-lipo")!;
    const bbId = store.installHardwareComponent("elec-breadboard-400")!;
    const motorId = store.installHardwareComponent("elec-dc-motor-actuator")!;
    const motor2Id = store.installHardwareComponent("elec-dc-motor-actuator")!;
    const jmpId = store.installHardwareComponent("elec-jumper-wires")!;
    const state1 = useRobotStore.getState();
    const batPart = state1.parts.find((p) => p.id === batId || p.type === "Battery")!;
    const bbPart = state1.parts.find((p) => p.id === bbId)!;
    const motorPart = state1.parts.find((p) => p.id === motorId)!;
    const motor2Part = state1.parts.find((p) => p.id === motor2Id)!;
    const jmpPart = state1.parts.find((p) => p.id === jmpId)!;

    const findings = electricalGuideAdapter.analyze(
      makeGuideInput(
        [batPart, bbPart, motorPart, motor2Part, jmpPart],
        [
          {
            id: "c-bat-bb",
            sourcePartId: batPart.id,
            sourceInterfaceId: "bat-power-out",
            targetPartId: bbPart.id,
            targetInterfaceId: "bb400-pwr-in",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-bb-motor",
            sourcePartId: bbPart.id,
            sourceInterfaceId: "bb400-pwr-out",
            targetPartId: motorPart.id,
            targetInterfaceId: "motor-drive-input",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-bb-motor-2",
            sourcePartId: bbPart.id,
            sourceInterfaceId: "bb400-pwr-out",
            targetPartId: motor2Part.id,
            targetInterfaceId: "motor-drive-input",
            connectionType: "power",
            provenance: VERIFIED_PROV,
          },
          {
            id: "c-jmp-bb",
            sourcePartId: jmpPart.id,
            sourceInterfaceId: "jmp-in",
            targetPartId: motorPart.id,
            targetInterfaceId: "motor-drive-input",
            connectionType: "signal",
            provenance: VERIFIED_PROV,
          },
        ]
      )
    );

    expect(
      findings.some(
        (f) => f.code === "breadboard-high-current-load" && f.kind === "warning"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) =>
          f.code === "breadboard-vibration-retention" && f.kind === "suggestion"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) => f.code === "jumper-wire-current-exceeded" && f.kind === "warning"
      )
    ).toBe(true);

    for (const key of [
      "elec-xt60-adapter",
      "elec-passive-pullup",
      "elec-terminal-block",
      "elec-jumper-wires",
      "elec-breadboard-170",
      "elec-breadboard-400",
      "xt60",
      "jst-xh",
      "dupont-header",
      "jr-3pin",
      "ferrule",
      "solder-pad",
    ]) {
      expect(CONNECTIVITY_AND_CONNECTOR_GUIDANCE[key]).toBeDefined();
    }
  });
});
