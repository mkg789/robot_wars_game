import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeBatteryItem } from "../../../../shared/electricalBuilders";

const electricalCatalogueItem = makeBatteryItem({
  id: "elec-lipo-2s",
  name: "2S LiPo Battery (7.4V 1500mAh)",
  description: "2-cell 7.4V nominal (6.0–8.4V) compact LiPo battery pack.",
  nomV: 7.4,
  minV: 6.0,
  maxV: 8.4,
  capacityMah: 1500,
  chemistry: "lipo",
  cellCountS: 2,
  connectorType: "xt30",
  dims: { length: 0.16, height: 0.035, width: 0.07 },
  massKg: 0.12,
  color: "#d97706",
  prov: estimatedProv("2S LiPo cell voltage curve (3.0–4.2V/cell)"),
  unknownFields: ["maxContinuousDischargeA", "internalResistanceOhm"],
  assumptions: [
    "Continuous/peak C-rating omitted until user specifies pack C-rating.",
  ],
});

export const compactLipoSpecs: HardwareComponentSpecs = {
  id: "compact-lipo",
  legacyIds: ["elec-lipo-2s"],
  name: "Compact LiPo",
  description: "2-cell 7.4V nominal (6.0–8.4V) compact LiPo battery pack.",
  category: "batteries",
  subcategory: "lipo",
  dimensions: { length: 0.16, width: 0.07, height: 0.035 },
  massKg: 0.12,
  color: "#d97706",
  geometry: {
    shape: "box",
    length: 0.16,
    height: 0.035,
    width: 0.07,
  },
  batteryProfile: {
    chemistry: "LiPo",
    voltage: 7.4,
    capacityMah: 1500,
    workshopElectrical: {
      nominalVoltageV: 7.4,
      capacityMah: 1500,
    },
    visualDesign: "soft-2s",
    visualTypeLabel: "LiPo 2S",
  },
  engineeringSpec: {
    category: "battery",
    chemistry: "lipo",
    cellCountS: 2,
    parallelCountP: 1,
    electrical: {
      nominalVoltageV: 7.4,
      fullyChargedVoltageV: 8.4,
      cutoffVoltageV: 6.0,
      capacityMah: 1500,
      provenance: {
        method: "datasheet",
        verified: false,
        source: "catalogue:battery:compact-lipo",
        notes:
          "Generic game preset battery. Nominal voltage (7.4V) and capacity (1500mAh) from catalogue preset; full charge (8.4V) and cutoff (6.0V) derived from standard 2S LiPo cell thresholds (4.2V max, 3.0V cutoff). C-ratings and internal resistance are omitted to avoid fabrication.",
      },
    },
    fieldProvenance: {
      cellCountS: {
        method: "estimated",
        basis: "Derived from nominal 7.4V / 3.7V per LiPo cell",
        notes: "2S series configuration",
      },
      parallelCountP: {
        method: "estimated",
        basis: "Standard single-string battery pack construction",
        notes: "1P parallel configuration",
      },
      "electrical.fullyChargedVoltageV": {
        method: "estimated",
        basis: "Calculated as 2S × 4.2V/cell maximum charge voltage",
      },
      "electrical.cutoffVoltageV": {
        method: "estimated",
        basis: "Calculated as 2S × 3.0V/cell minimum discharge floor",
      },
    },
    generalProvenance: {
      method: "datasheet",
      verified: false,
      source: "catalogue:battery:compact-lipo",
      notes:
        "Generic game preset battery (2S 7.4V 1500mAh). Not verified against an official manufacturer datasheet; continuous/peak C-ratings, internal resistance, and connector type are unverified and left undefined.",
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
