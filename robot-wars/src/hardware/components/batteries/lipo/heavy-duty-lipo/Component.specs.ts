import type { HardwareComponentSpecs } from "../../../../contracts";

export const heavyDutyLipoSpecs: HardwareComponentSpecs = {
  id: "heavy-duty-lipo",
  name: "4S 5000mAh LiPo",
  description:
    "4-cell 14.8V (12.0–16.8V) 5000mAh 30C high-discharge LiPo pack for demanding builds.",
  category: "batteries",
  subcategory: "lipo",
  dimensions: { length: 0.138, width: 0.044, height: 0.048 },
  massKg: 0.52,
  color: "#7c2d12",
  geometry: {
    shape: "box",
    length: 0.138,
    height: 0.048,
    width: 0.044,
  },
  batteryProfile: {
    chemistry: "LiPo",
    voltage: 14.8,
    capacityMah: 5000,
    // Approximate burst C-rating from engineeringSpec.burstDischargeC (no peakDischargeA field defined).
    cRating: 60,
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
      continuousDischargeC: 30,
      burstDischargeC: 60,
      internalResistanceOhm: 0.012,
      provenance: {
        method: "datasheet",
        verified: true,
        source: "4S 5000mAh 30C LiPo Pack Commercial Datasheet",
      },
    },
    connector: {
      type: "xt90",
      ratedCurrentA: 90,
    },
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: "4S 5000mAh 30C LiPo Pack Commercial Datasheet",
    },
  },
};
