import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeRegulatorItem } from "../../../../shared/electricalBuilders";

const DIMENSIONS = { length: 0.044, height: 0.014, width: 0.024 } as const;
const MASS_KG = 0.018;
const COLOR = "#15803d";
const DATASHEET_URL = "https://www.ti.com/lit/ds/symlink/lm2596.pdf";

const electricalCatalogueItem = makeRegulatorItem({
  id: "elec-buck-5v",
  name: "DC-DC Buck Converter (5V 3A)",
  description:
    "Step-down switching regulator converting 7–35V battery bus to 5.0V rail.",
  componentType: "voltage-regulator",
  powerRole: "buck",
  inMinV: 7,
  inMaxV: 35,
  outNomV: 5.0,
  outMinV: 4.85,
  outMaxV: 5.15,
  maxContA: 3.0,
  efficiency: 0.85,
  dropoutVoltageV: 2.0,
  quiescentA: 0.005,
  dims: DIMENSIONS,
  massKg: MASS_KG,
  color: COLOR,
  datasheetUrl: DATASHEET_URL,
  prov: datasheetProv(DATASHEET_URL, "TI LM2596 step-down datasheet"),
  assumptions: [
    "Continuous 3A rating assumes adequate airflow or heatsink above ~2A.",
    "Assumes ~85% typical buck efficiency and 2.0V minimum dropout headroom.",
    "Covers LM2596-5.0 or trimmer-adjusted LM2596-ADJ breakout modules; 35V input cap matches standard breakout electrolytic capacitors.",
    "2S LiPo discharge below 7V enters dropout headroom margin.",
  ],
});

export const buck5vSpecs: HardwareComponentSpecs = {
  id: "elec-buck-5v",
  legacyIds: ["buck-5v"],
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
  datasheetUrl: DATASHEET_URL,
  powerModuleProfile: {
    powerRole: "buck",
    inputVoltageRangeV: { minV: 7, maxV: 35 },
    outputVoltageRangeV: { minV: 4.85, maxV: 5.15 },
    continuousCurrentA: 3.0,
    efficiency: 0.85,
    workshopElectrical: {
      nominalVoltageV: 5.0,
      minVoltageV: 7,
      maxVoltageV: 35,
      continuousCurrentA: 3.0,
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
