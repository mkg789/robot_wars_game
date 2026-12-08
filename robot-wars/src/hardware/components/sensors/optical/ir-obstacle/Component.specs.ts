import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeSensorItem } from "../../../../shared/electricalBuilders";

const electricalCatalogueItem = makeSensorItem({
  id: "elec-ir-obstacle",
  name: "IR Obstacle Avoidance Sensor",
  description:
    "3.3–5V active infrared reflection proximity module with comparator digital OUT.",
  vMin: 3.0,
  vNom: 5.0,
  vMax: 5.5,
  signals: ["digital"],
  signalNames: ["OUT"],
  prov: estimatedProv("Generic LM393 IR obstacle breakout"),
  unknownFields: ["nominalCurrentA"],
  assumptions: [
    "Quiescent and IR LED drive current depends on trim-pot adjustment (~15–25mA typical).",
  ],
});

export const irObstacleSpecs: HardwareComponentSpecs = {
  id: "elec-ir-obstacle",
  legacyIds: ["ir-obstacle"],
  name: electricalCatalogueItem.name,
  description: electricalCatalogueItem.description,
  category: "sensors",
  subcategory: "optical",
  dimensions: { length: 0.032, width: 0.022, height: 0.012 },
  massKg: 0.012,
  color: electricalCatalogueItem.color ?? "#0284c7",
  geometry: {
    shape: "box",
    length: 0.032,
    height: 0.012,
    width: 0.022,
  },
  sensorProfile: {
    sensorType: "Line / Optical",
    interfaceProtocol: "GPIO",
    operatingVoltage: "3.3V / 5V",
    rangeOrSpec: "2 cm – 30 cm digital proximity",
    workshopElectrical: {
      nominalVoltageV: 5.0,
      minVoltageV: 3.0,
      maxVoltageV: 5.5,
    },
    simulationKind: "ir-proximity",
    thresholdMeters: 0.25,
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
