import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeBatteryItem } from "../../../../shared/electricalBuilders";

const electricalCatalogueItem = makeBatteryItem({
  id: "elec-battery-holder-18650",
  name: "Dual 18650 Li-Ion Cell Holder (7.4V)",
  description:
    "2S 18650 holder carrier (6.0–8.4V when populated with unprotected/protected cells).",
  nomV: 7.4,
  minV: 6.0,
  maxV: 8.4,
  chemistry: "li-ion",
  cellCountS: 2,
  connectorType: "direct-solder",
  dims: { length: 0.078, height: 0.022, width: 0.042 },
  massKg: 0.11,
  color: "#334155",
  prov: estimatedProv("Generic 2S 18650 sled holder estimate"),
  unknownFields: [
    "capacityMah",
    "maxContinuousDischargeA",
    "internalResistanceOhm",
  ],
  assumptions: ["Actual capacity and CDR depend on installed 18650 cells."],
});

export const dual18650HolderSpecs: HardwareComponentSpecs = {
  id: "elec-battery-holder-18650",
  legacyIds: ["dual-18650-holder"],
  name: electricalCatalogueItem.name,
  description: electricalCatalogueItem.description,
  category: "batteries",
  subcategory: "packs",
  dimensions: { length: 0.078, width: 0.042, height: 0.022 },
  massKg: 0.11,
  color: "#334155",
  geometry: {
    shape: "box",
    length: 0.078,
    height: 0.022,
    width: 0.042,
  },
  batteryProfile: {
    chemistry: "LiPo",
    voltage: 7.4,
    capacityMah: 2600,
    workshopElectrical: {
      nominalVoltageV: 7.4,
    },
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
