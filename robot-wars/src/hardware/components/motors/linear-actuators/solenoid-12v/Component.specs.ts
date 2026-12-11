import type { HardwareComponentSpecs } from "../../../../contracts";
import { makeGroundPair, unknownProv } from "../../../../shared/electricalBuilders";

export const solenoid12vSpecs: HardwareComponentSpecs = {
  id: "elec-solenoid-actuator",
  legacyIds: ["solenoid-12v"],
  name: "12V Linear Push-Pull Solenoid",
  description:
    "12V electromagnetic linear actuator (inductive coil; requires driver/MOSFET + flyback).",
  category: "motors",
  subcategory: "linear-actuators",
  dimensions: { length: 0.052, height: 0.025, width: 0.026 },
  massKg: 0.145,
  color: "#64748b",
  geometry: {
    shape: "box",
    length: 0.052,
    height: 0.025,
    width: 0.026,
  },
  motorProfile: {
    rpm: 0,
    torque: 0.25,
    mountingFootprint: [0.052, 0.026],
    mechanical: {
      stallTorqueNm: 0.25,
      noLoadRpm: 0,
    },
    isDrivetrainMotor: false,
  },
  workshopProfile: {
    mountCategory: "bracket-face",
    selectable: true,
  },
  electricalCatalogueProfile: {
    id: "elec-solenoid-actuator",
    name: "12V Linear Push-Pull Solenoid",
    category: "actuators",
    description:
      "12V electromagnetic linear actuator (inductive coil; requires driver/MOSFET + flyback).",
    partType: "Structural Block",
    dimensions: { length: 0.052, height: 0.025, width: 0.026 },
    massKg: 0.145,
    color: "#64748b",
    mechanicalMountCategory: "bracket-face",
    provenance: unknownProv(
      "Generic 12V linear solenoid; duty cycle and coil surge unknown."
    ),
    assumptions: [
      "Must be switched by high-current MOSFET/driver with flyback diode.",
    ],
    electricalSpecTemplate: {
      componentType: "actuator",
      model: "12V Linear Solenoid",
      interfaces: [
        {
          interfaceId: "solenoid-coil-in",
          name: "Solenoid Coil Input",
          role: "power-input",
          voltageSpec: { minV: 10.0, nominalV: 12.0, maxV: 13.8 },
          currentSpec: { nominalA: 1.5, peakOrStallA: 2.5 },
          pinIds: ["sol-pos"],
          groundReferenceInterfaceId: "sol-gnd",
          provenance: unknownProv("Coil thermal duty cycle unverified."),
        },
        makeGroundPair("sol", unknownProv("Solenoid return")).iface,
      ],
      pins: [
        {
          pinId: "sol-pos",
          pinName: "COIL+",
          pinNumber: 1,
          pinType: "power",
          role: "power-input",
          direction: "input",
          supportedVoltage: { minV: 10.0, nominalV: 12.0, maxV: 13.8 },
          currentLimits: { nominalA: 1.5, peakOrStallA: 2.5 },
          signalTypes: [],
          isPower: true,
          provenance: unknownProv("Inductive coil"),
        },
        makeGroundPair("sol", unknownProv("Solenoid return")).pin,
      ],
      connectors: [],
      assumptions: [
        "Inductive kickback flyback diode omitted in Phase 5.2 topology.",
      ],
      unknownFields: ["coilInductanceMh", "maxDutyCyclePercent"],
      provenance: unknownProv("Generic solenoid"),
    },
  },
};
