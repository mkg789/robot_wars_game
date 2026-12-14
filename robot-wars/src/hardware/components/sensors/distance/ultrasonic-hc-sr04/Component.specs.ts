import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeSensorItem } from "../../../../shared/electricalBuilders";

const DATASHEET_URL =
  "https://cdn.sparkfun.com/datasheets/Sensors/Proximity/HCSR04.pdf";

const electricalCatalogueItem = makeSensorItem({
  id: "elec-hcsr04-ultrasonic",
  name: "HC-SR04 Ultrasonic Sensor",
  description:
    "5V sonar rangefinder module using TRIG/ECHO digital timing pulses (2–400cm).",
  vMin: 4.5,
  vNom: 5.0,
  vMax: 5.5,
  typCurrentA: 0.015,
  signals: ["digital"],
  signalNames: ["TRIG/ECHO"],
  dims: { length: 0.045, height: 0.02, width: 0.015 },
  massKg: 0.009,
  datasheetUrl: DATASHEET_URL,
  prov: datasheetProv(DATASHEET_URL),
  assumptions: [
    "ECHO pin outputs 5V pulse; use resistor divider when wiring to 3.3V MCUs.",
  ],
});

export const ultrasonicHcSr04Specs: HardwareComponentSpecs = {
  id: "ultrasonic-hc-sr04",
  legacyIds: ["elec-hcsr04-ultrasonic"],
  name: "Ultrasonic HC-SR04",
  description:
    "Dual-transducer ultrasonic sonar module for forward obstacle ranging.",
  category: "sensors",
  subcategory: "distance",
  dimensions: { length: 0.045, width: 0.015, height: 0.02 },
  massKg: 0.009,
  color: "#0284c7",
  geometry: {
    shape: "box",
    length: 0.045,
    height: 0.02,
    width: 0.015,
  },
  datasheetUrl: DATASHEET_URL,
  sensorProfile: {
    sensorType: "Distance / Ultrasonic",
    interfaceProtocol: "GPIO",
    operatingVoltage: "5V",
    rangeOrSpec: "2 cm – 400 cm · 15° beam",
    workshopElectrical: {
      nominalVoltageV: 5.0,
      minVoltageV: 4.5,
      maxVoltageV: 5.5,
      continuousCurrentA: 0.015,
    },
    simulationKind: "ultrasonic",
    minRangeMeters: 0.02,
    maxRangeMeters: 4.0,
  },
  electricalCatalogueProfile: {
    id: electricalCatalogueItem.id,
    name: electricalCatalogueItem.name,
    category: electricalCatalogueItem.category,
    description: electricalCatalogueItem.description,
    partType: electricalCatalogueItem.partType,
    dimensions: electricalCatalogueItem.dimensions,
    massKg: electricalCatalogueItem.massKg,
    color: electricalCatalogueItem.color,
    mechanicalMountCategory: electricalCatalogueItem.mechanicalMountCategory,
    datasheetUrl: electricalCatalogueItem.datasheetUrl,
    provenance: electricalCatalogueItem.provenance,
    assumptions: electricalCatalogueItem.assumptions,
    electricalSpecTemplate: electricalCatalogueItem.electricalSpecTemplate,
  },
};
