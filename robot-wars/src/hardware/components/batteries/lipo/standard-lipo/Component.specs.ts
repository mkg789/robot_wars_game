import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeBatteryItem } from "../../../../shared/electricalBuilders";

const electricalCatalogueItem = makeBatteryItem({
  id: "elec-lipo-3s",
  name: "3S LiPo Battery (11.1V 2200mAh)",
  description: "3-cell 11.1V nominal (9.0–12.6V) standard drive battery pack.",
  nomV: 11.1,
  minV: 9.0,
  maxV: 12.6,
  capacityMah: 2200,
  chemistry: "lipo",
  cellCountS: 3,
  connectorType: "xt60",
  dims: { length: 0.2, height: 0.04, width: 0.09 },
  massKg: 0.22,
  color: "#b45309",
  prov: estimatedProv("3S LiPo cell voltage curve (3.0–4.2V/cell)"),
  unknownFields: ["maxContinuousDischargeA", "internalResistanceOhm"],
  assumptions: [
    "Continuous C-rating and IR left unknown pending pack datasheet.",
  ],
});

export const standardLipoSpecs: HardwareComponentSpecs = {
  id: "standard-lipo",
  legacyIds: ["elec-lipo-3s"],
  name: "Standard LiPo",
  description: "3-cell 11.1V nominal (9.0–12.6V) standard drive battery pack.",
  category: "batteries",
  subcategory: "lipo",
  dimensions: { length: 0.2, width: 0.09, height: 0.04 },
  massKg: 0.22,
  color: "#b45309",
  geometry: {
    shape: "box",
    length: 0.2,
    height: 0.04,
    width: 0.09,
  },
  batteryProfile: {
    chemistry: "LiPo",
    voltage: 11.1,
    capacityMah: 2200,
    workshopElectrical: {
      nominalVoltageV: 11.1,
      capacityMah: 2200,
    },
    visualDesign: "hardcase-3s",
    visualTypeLabel: "LiPo 3S",
  },
  engineeringSpec: {
    category: "battery",
    chemistry: "lipo",
    cellCountS: 3,
    parallelCountP: 1,
    electrical: {
      nominalVoltageV: 11.1,
      fullyChargedVoltageV: 12.6,
      cutoffVoltageV: 9.0,
      capacityMah: 2200,
      provenance: {
        method: "datasheet",
        verified: false,
        source: "catalogue:battery:standard-lipo",
        notes:
          "Generic game preset battery. Nominal voltage (11.1V) and capacity (2200mAh) from catalogue preset; full charge (12.6V) and cutoff (9.0V) derived from standard 3S LiPo cell thresholds (4.2V max, 3.0V cutoff). C-ratings and internal resistance are omitted to avoid fabrication.",
      },
    },
    fieldProvenance: {
      cellCountS: {
        method: "estimated",
        basis: "Derived from nominal 11.1V / 3.7V per LiPo cell",
        notes: "3S series configuration",
      },
      parallelCountP: {
        method: "estimated",
        basis: "Standard single-string battery pack construction",
        notes: "1P parallel configuration",
      },
      "electrical.fullyChargedVoltageV": {
        method: "estimated",
        basis: "Calculated as 3S × 4.2V/cell maximum charge voltage",
      },
      "electrical.cutoffVoltageV": {
        method: "estimated",
        basis: "Calculated as 3S × 3.0V/cell minimum discharge floor",
      },
    },
    generalProvenance: {
      method: "datasheet",
      verified: false,
      source: "catalogue:battery:standard-lipo",
      notes:
        "Generic game preset battery (3S 11.1V 2200mAh). Not verified against an official manufacturer datasheet; continuous/peak C-ratings, internal resistance, and connector type are unverified and left undefined.",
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
