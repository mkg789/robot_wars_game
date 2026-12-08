import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeRegulatorItem } from "../../../../shared/electricalBuilders";

const electricalCatalogueItem = makeRegulatorItem({
  id: "elec-boost-12v",
  name: "DC-DC Boost Converter (12V 2A)",
  description:
    "Step-up converter boosting lower battery rail (3–10V) to 12.0V output.",
  componentType: "voltage-regulator",
  powerRole: "boost",
  inMinV: 3.0,
  inMaxV: 10.5,
  outNomV: 12.0,
  outMinV: 11.6,
  outMaxV: 12.4,
  maxContA: 2.0,
  efficiency: 0.85,
  prov: estimatedProv("Generic MT3608 step-up breakout estimate"),
  assumptions: [
    "Input current exceeds output current by (Vout/Vin)/efficiency (~85% assumed).",
  ],
});

export const boost12vSpecs: HardwareComponentSpecs = {
  id: "elec-boost-12v",
  legacyIds: ["boost-12v"],
  name: electricalCatalogueItem.name,
  description: electricalCatalogueItem.description,
  category: "batteries",
  subcategory: "regulators",
  dimensions: { length: 0.044, height: 0.014, width: 0.024 },
  massKg: 0.018,
  color: "#15803d",
  geometry: {
    shape: "box",
    length: 0.044,
    height: 0.014,
    width: 0.024,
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
