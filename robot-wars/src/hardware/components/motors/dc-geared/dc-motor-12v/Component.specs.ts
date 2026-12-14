import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv } from "../../../../shared/electricalBuilders";

const dcMotor12vProv = datasheetProv(
  "Standard 12V 37mm auxiliary DC gearmotor datasheet envelope"
);

export const dcMotor12vSpecs: HardwareComponentSpecs = {
  id: "elec-dc-motor-actuator",
  legacyIds: ["dc-motor-12v"],
  name: "12V Auxiliary DC Gear Motor",
  description:
    "6–14V brushed DC actuator motor driven by H-bridge/ESC PWM terminals.",
  category: "motors",
  subcategory: "dc-geared",
  dimensions: { length: 0.065, height: 0.037, width: 0.037 },
  massKg: 0.14,
  color: "#334155",
  geometry: {
    shape: "box",
    length: 0.065,
    height: 0.037,
    width: 0.037,
  },
  motorProfile: {
    rpm: 150,
    torque: 0.5,
    mountingFootprint: [0.065, 0.037],
    mechanical: {
      stallTorqueNm: 0.5,
      noLoadRpm: 150,
    },
    isDrivetrainMotor: false,
  },
  electricalCatalogueProfile: {
    id: "elec-dc-motor-actuator",
    name: "12V Auxiliary DC Gear Motor",
    category: "actuators",
    description:
      "6–14V brushed DC actuator motor driven by H-bridge/ESC PWM terminals.",
    partType: "Motor",
    dimensions: { length: 0.065, height: 0.037, width: 0.037 },
    massKg: 0.14,
    color: "#334155",
    mechanicalMountCategory: "motor-mount",
    provenance: dcMotor12vProv,
    assumptions: [
      "Stall current 4.5A; drive via H-bridge/ESC PWM output rather than controller GPIO.",
    ],
    electricalSpecTemplate: {
      componentType: "motor",
      model: "12V DC Gear Motor",
      interfaces: [
        {
          interfaceId: "motor-drive-input",
          name: "DC Drive Input (M+/M-)",
          role: "power-input",
          voltageSpec: { minV: 6.0, nominalV: 12.0, maxV: 14.0 },
          currentSpec: { nominalA: 1.4, maxContinuousA: 1.8, peakOrStallA: 4.5 },
          supportedSignals: ["pwm"],
          pinIds: ["pin-motor-a", "pin-motor-b"],
          reversiblePolarity: true,
          provenance: dcMotor12vProv,
        },
      ],
      pins: [
        {
          pinId: "pin-motor-a",
          pinName: "Terminal A (M+)",
          pinNumber: 1,
          pinType: "power",
          role: "power-input",
          direction: "input",
          supportedVoltage: { minV: 6.0, nominalV: 12.0, maxV: 14.0 },
          currentLimits: {
            nominalA: 1.4,
            maxContinuousA: 1.8,
            peakOrStallA: 4.5,
          },
          signalTypes: ["pwm"],
          pwmCapable: true,
          isPower: true,
          provenance: dcMotor12vProv,
        },
        {
          pinId: "pin-motor-b",
          pinName: "Terminal B (M-)",
          pinNumber: 2,
          pinType: "mixed",
          role: "power-bidirectional",
          direction: "bidirectional",
          supportedVoltage: { minV: 6.0, nominalV: 12.0, maxV: 14.0 },
          signalTypes: ["pwm"],
          pwmCapable: true,
          isPower: true,
          provenance: dcMotor12vProv,
        },
      ],
      connectors: [],
      motorSpec: {
        nominalVoltageV: 12.0,
        minVoltageV: 6.0,
        maxVoltageV: 14.0,
        ratedCurrentA: 1.4,
        stallCurrentA: 4.5,
        noLoadCurrentA: 0.22,
        reversiblePolarity: true,
      },
      assumptions: [],
      unknownFields: [],
      provenance: dcMotor12vProv,
    },
  },
};
