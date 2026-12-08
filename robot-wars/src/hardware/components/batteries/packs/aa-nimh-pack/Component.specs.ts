import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeBatteryItem } from "../../../../shared/electricalBuilders";

const electricalCatalogueItem = makeBatteryItem({
  id: "elec-battery-pack-aa",
  name: "4×AA NiMH Battery Pack (4.8V)",
  description: "4-cell NiMH AA receiver/logic battery holder pack (4.0–5.6V).",
  nomV: 4.8,
  minV: 4.0,
  maxV: 5.6,
  capacityMah: 2000,
  chemistry: "nimh",
  cellCountS: 4,
  connectorType: "jst-rcy",
  dims: { length: 0.062, height: 0.03, width: 0.058 },
  massKg: 0.125,
  color: "#65a30d",
  prov: estimatedProv("Generic 4S NiMH AA pack nominal 1.2V/cell"),
  unknownFields: ["maxContinuousDischargeA", "internalResistanceOhm"],
  assumptions: ["High load sag likely above ~2A on spring battery holders."],
});

export const aaNimhPackSpecs: HardwareComponentSpecs = {
  id: "elec-battery-pack-aa",
  legacyIds: ["aa-nimh-pack"],
  name: electricalCatalogueItem.name,
  description: electricalCatalogueItem.description,
  category: "batteries",
  subcategory: "packs",
  dimensions: { length: 0.062, width: 0.058, height: 0.03 },
  massKg: 0.125,
  color: "#65a30d",
  geometry: {
    shape: "box",
    length: 0.062,
    height: 0.03,
    width: 0.058,
  },
  batteryProfile: {
    chemistry: "NiMH",
    voltage: 4.8,
    capacityMah: 2000,
    workshopElectrical: {
      nominalVoltageV: 4.8,
      capacityMah: 2000,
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
