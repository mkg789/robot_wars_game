import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeSensorItem } from "../../../../shared/electricalBuilders";

const electricalCatalogueItem = makeSensorItem({
  id: "elec-quadrature-encoder",
  name: "Quadrature Wheel Encoder",
  description:
    "Dual-channel Hall/optical quadrature encoder producing A/B pulse trains.",
  vMin: 3.3,
  vNom: 5.0,
  vMax: 5.5,
  typCurrentA: 0.02,
  signals: ["digital"],
  signalNames: ["ENC A/B"],
  prov: estimatedProv("Typical Hall/optical motor quadrature disc sensor"),
  assumptions: [
    "Outputs two 90°-shifted digital square waves; check MCU 5V tolerance when powered from 5V.",
  ],
});

export const quadratureEncoderSpecs: HardwareComponentSpecs = {
  id: "elec-quadrature-encoder",
  legacyIds: ["quadrature-encoder", "elec-wheel-encoder"],
  name: electricalCatalogueItem.name,
  description: electricalCatalogueItem.description,
  category: "sensors",
  subcategory: "encoders",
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
    rangeOrSpec: "360 PPR quadrature A/B",
    workshopElectrical: {
      nominalVoltageV: 5.0,
      minVoltageV: 3.3,
      maxVoltageV: 5.5,
      continuousCurrentA: 0.02,
    },
    simulationKind: "encoder",
    ticksPerRevolution: 360,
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
