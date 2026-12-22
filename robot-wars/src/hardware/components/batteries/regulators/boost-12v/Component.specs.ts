import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeRegulatorItem } from "../../../../shared/electricalBuilders";

const DIMENSIONS = { length: 0.044, height: 0.014, width: 0.024 } as const;
const MASS_KG = 0.018;
const COLOR = "#15803d";

const electricalCatalogueItem = makeRegulatorItem({
  id: "elec-boost-12v",
  name: "DC-DC Boost Converter (12V 2A)",
  description:
    "Step-up converter boosting lower battery rail (3.0–10.5V) to 12.0V output.",
  componentType: "voltage-regulator",
  powerRole: "boost",
  inMinV: 3.0,
  inMaxV: 10.5,
  outNomV: 12.0,
  outMinV: 11.6,
  outMaxV: 12.4,
  maxContA: 2.0,
  efficiency: 0.85,
  quiescentA: 0.002,
  dims: DIMENSIONS,
  massKg: MASS_KG,
  color: COLOR,
  prov: estimatedProv("Generic MT3608 step-up breakout estimate"),
  assumptions: [
    "Input current exceeds output current by (Vout/Vin)/efficiency (~85% assumed); e.g. ~9.4A input draw at 3V in for 12V/2A out.",
    "Specs represent a generic MT3608-class boost regulator mounted in a 44×14×24 mm breakout envelope.",
  ],
});

export const boost12vSpecs: HardwareComponentSpecs = {
  id: "elec-boost-12v",
  legacyIds: ["boost-12v"],
  name: electricalCatalogueItem.name,
  description: electricalCatalogueItem.description,
  category: "batteries",
  subcategory: "regulators",
  dimensions: DIMENSIONS,
  massKg: MASS_KG,
  color: COLOR,
  geometry: {
    shape: "box",
    length: DIMENSIONS.length,
    height: DIMENSIONS.height,
    width: DIMENSIONS.width,
  },
  powerModuleProfile: {
    powerRole: "boost",
    inputVoltageRangeV: { minV: 3.0, maxV: 10.5 },
    outputVoltageRangeV: { minV: 11.6, maxV: 12.4 },
    continuousCurrentA: 2.0,
    efficiency: 0.85,
    workshopElectrical: {
      nominalVoltageV: 12.0,
      minVoltageV: 3.0,
      maxVoltageV: 10.5,
      continuousCurrentA: 2.0,
    },
  },
  workshopProfile: {
    mountCategory: "plate-mount",
    selectable: true,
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
