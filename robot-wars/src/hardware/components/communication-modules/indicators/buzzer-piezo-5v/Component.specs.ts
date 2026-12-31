import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeGroundPair } from "../../../../shared/electricalBuilders";

const BUZ_PROV = estimatedProv("5V active piezo lost-model buzzer reference spec");

export const buzzerPiezo5vSpecs: HardwareComponentSpecs = {
  id: "buzzer-piezo-5v",
  legacyIds: ["elec-buzzer-5v"],
  name: "5V Active Piezo Buzzer",
  description:
    "Tiny 5 V active piezo beeper for low-battery warnings and lost-model beacon recovery.",
  category: "communication-modules",
  subcategory: "indicators",
  dimensions: { length: 0.012, height: 0.0095, width: 0.012 },
  massKg: 0.002,
  color: "#18181b",
  geometry: { shape: "cylinder", diameter: 0.012, axialWidth: 0.0095, axis: "y" },
  connectivityProfile: {
    connectivityKind: "indicator",
    protocol: "5V Active GPIO",
    logicVoltageV: 5.0,
    maxVoltageV: 5.5,
    maxCurrentA: 0.03,
    workshopElectrical: {
      nominalVoltageV: 5.0,
      minVoltageV: 4.5,
      maxVoltageV: 5.5,
      continuousCurrentA: 0.03,
    },
  },
  workshopProfile: {
    mountCategory: "plate-mount",
    selectable: true,
  },
  electricalCatalogueProfile: {
    id: "buzzer-piezo-5v",
    name: "5V Active Piezo Buzzer",
    category: "connectivity",
    description: "5 V active piezo lost-model beeper (4.5–5.5 V, ~30 mA).",
    partType: "Communication Module",
    dimensions: { length: 0.012, height: 0.0095, width: 0.012 },
    massKg: 0.002,
    color: "#18181b",
    mechanicalMountCategory: "plate-mount",
    provenance: BUZ_PROV,
    assumptions: ["Recommended for lost-model recovery beep and low-cell alarm."],
    electricalSpecTemplate: {
      componentType: "other",
      model: "5V Active Piezo Buzzer",
      interfaces: [
        {
          interfaceId: "buz-pwr-in",
          name: "5V Power Input",
          role: "power-input",
          voltageSpec: { minV: 4.5, nominalV: 5.0, maxV: 5.5 },
          currentSpec: { nominalA: 0.03, maxContinuousA: 0.04 },
          pinIds: ["buz-5v"],
          groundReferenceInterfaceId: "buz-gnd",
          provenance: BUZ_PROV,
        },
        {
          interfaceId: "buz-sig-in",
          name: "Beeper Signal",
          role: "signal-input",
          voltageSpec: { minV: 0, nominalV: 3.3, maxV: 5.5, logicLevelV: 3.3 },
          supportedSignals: ["gpio"],
          pinIds: ["buz-sig"],
          groundReferenceInterfaceId: "buz-gnd",
          provenance: BUZ_PROV,
        },
        makeGroundPair("buz", BUZ_PROV).iface,
      ],
      pins: [
        { pinId: "buz-5v", pinName: "5V", pinType: "power", role: "power-input", direction: "input", supportedVoltage: { minV: 4.5, maxV: 5.5 }, signalTypes: [], isPower: true, provenance: BUZ_PROV },
        { pinId: "buz-sig", pinName: "SIG", pinType: "signal", role: "signal-input", direction: "input", supportedVoltage: { minV: 0, maxV: 5.5 }, signalTypes: ["gpio"], provenance: BUZ_PROV },
        makeGroundPair("buz", BUZ_PROV).pin,
      ],
      connectors: [],
      assumptions: ["Mount sound port unobstructed for maximum outdoor range."],
      unknownFields: [],
      provenance: BUZ_PROV,
    },
  },
};
