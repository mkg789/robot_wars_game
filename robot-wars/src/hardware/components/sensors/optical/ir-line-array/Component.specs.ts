import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeSensorItem } from "../../../../shared/electricalBuilders";

const electricalCatalogueItem = makeSensorItem({
  id: "elec-line-follower",
  name: "5-Ch Line-Following Sensor Array",
  description:
    "5-channel TCRT5000 reflective optical array for track following.",
  vMin: 3.3,
  vNom: 5.0,
  vMax: 5.5,
  typCurrentA: 0.08,
  signals: ["digital", "analog"],
  signalNames: ["S1..S5"],
  dims: { length: 0.095, height: 0.01, width: 0.022 },
  massKg: 0.018,
  prov: estimatedProv("5× IR LEDs (~15mA each) + comparator array"),
  assumptions: [
    "5 TCRT5000 emitters draw ~80mA total at 5V.",
  ],
});

export const irLineArraySpecs: HardwareComponentSpecs = {
  id: "ir-line-array",
  legacyIds: ["elec-line-follower"],
  name: "5-Channel IR Line Array",
  description:
    "Downward-facing infrared array for line tracking and arena edge sensing.",
  category: "sensors",
  subcategory: "optical",
  dimensions: { length: 0.018, width: 0.095, height: 0.008 },
  massKg: 0.012,
  color: "#dc2626",
  geometry: {
    shape: "box",
    length: 0.018,
    height: 0.008,
    width: 0.095,
  },
  sensorProfile: {
    sensorType: "Line / Optical",
    interfaceProtocol: "Analog",
    operatingVoltage: "3.3V / 5V",
    rangeOrSpec: "1 mm – 25 mm detection height",
    workshopElectrical: {
      nominalVoltageV: 5.0,
      minVoltageV: 3.3,
      maxVoltageV: 5.5,
      continuousCurrentA: 0.08,
    },
    simulationKind: "line-sensor",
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
