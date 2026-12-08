import type { HardwareComponentSpecs } from "../../../../contracts";

export const heavyDutyLipoSpecs: HardwareComponentSpecs = {
  id: "heavy-duty-lipo",
  name: "Heavy Duty LiPo",
  description:
    "4-cell 14.8V 5000mAh high-discharge LiPo pack for demanding builds.",
  category: "batteries",
  subcategory: "lipo",
  dimensions: { length: 0.24, width: 0.12, height: 0.055 },
  massKg: 0.46,
  color: "#7c2d12",
  geometry: {
    shape: "box",
    length: 0.24,
    height: 0.055,
    width: 0.12,
  },
  batteryProfile: {
    chemistry: "LiPo",
    voltage: 14.8,
    capacityMah: 5000,
    workshopElectrical: {
      nominalVoltageV: 14.8,
      capacityMah: 5000,
    },
    visualDesign: "drone-6s",
    visualTypeLabel: "LiPo 4S",
  },
  engineeringSpec: {
    category: "battery",
    chemistry: "lipo",
    cellCountS: 4,
    parallelCountP: 1,
    electrical: {
      nominalVoltageV: 14.8,
      fullyChargedVoltageV: 16.8,
      cutoffVoltageV: 12.0,
      capacityMah: 5000,
      provenance: {
        method: "datasheet",
        verified: false,
        source: "catalogue:battery:heavy-duty-lipo",
        notes:
          "Generic game preset battery. Nominal voltage (14.8V) and capacity (5000mAh) from catalogue preset; full charge (16.8V) and cutoff (12.0V) derived from standard 4S LiPo cell thresholds (4.2V max, 3.0V cutoff). C-ratings and internal resistance are omitted to avoid fabrication.",
      },
    },
    fieldProvenance: {
      cellCountS: {
        method: "estimated",
        basis: "Derived from nominal 14.8V / 3.7V per LiPo cell",
        notes: "4S series configuration",
      },
      parallelCountP: {
        method: "estimated",
        basis: "Standard single-string battery pack construction",
        notes: "1P parallel configuration",
      },
      "electrical.fullyChargedVoltageV": {
        method: "estimated",
        basis: "Calculated as 4S × 4.2V/cell maximum charge voltage",
      },
      "electrical.cutoffVoltageV": {
        method: "estimated",
        basis: "Calculated as 4S × 3.0V/cell minimum discharge floor",
      },
    },
    generalProvenance: {
      method: "datasheet",
      verified: false,
      source: "catalogue:battery:heavy-duty-lipo",
      notes:
        "Generic game preset battery (4S 14.8V 5000mAh). Not verified against an official manufacturer datasheet; continuous/peak C-ratings, internal resistance, and connector type are unverified and left undefined.",
    },
  },
};
