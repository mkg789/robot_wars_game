import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeRegulatorItem } from "../../../../shared/electricalBuilders";

const DIMENSIONS = { length: 0.044, height: 0.014, width: 0.024 } as const;
const MASS_KG = 0.018;
const COLOR = "#15803d";
const DATASHEET_URL = "https://www.st.com/resource/en/datasheet/l78.pdf";

const electricalCatalogueItem = makeRegulatorItem({
  id: "elec-reg-7805",
  name: "L7805 5V Linear Regulator",
  description:
    "Three-terminal 5.0V linear voltage regulator (7–25V in, thermal drop limited).",
  componentType: "voltage-regulator",
  powerRole: "linear",
  inMinV: 7.0,
  inMaxV: 25.0,
  outNomV: 5.0,
  outMinV: 4.8,
  outMaxV: 5.2,
  maxContA: 1.0,
  dropoutVoltageV: 2.0,
  quiescentA: 0.008,
  dims: DIMENSIONS,
  massKg: MASS_KG,
  color: COLOR,
  datasheetUrl: DATASHEET_URL,
  prov: datasheetProv(DATASHEET_URL, "ST L78xx linear regulator datasheet"),
  assumptions: [
    "L78xx specifies ~2.0V dropout and ~8mA quiescent draw; dissipates (Vin - 5V)*I as heat (~7.7W at 12.6V/1A, ~20W at 25V/1A — heatsink required).",
    "2S LiPo discharge below 7V drops below guaranteed regulation headroom.",
  ],
});

export const linearReg7805Specs: HardwareComponentSpecs = {
  id: "elec-reg-7805",
  legacyIds: ["linear-reg-7805"],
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
    powerRole: "linear",
    inputVoltageRangeV: { minV: 7.0, maxV: 25.0 },
    outputVoltageRangeV: { minV: 4.8, maxV: 5.2 },
    continuousCurrentA: 1.0,
    workshopElectrical: {
      nominalVoltageV: 5.0,
      minVoltageV: 7.0,
      maxVoltageV: 25.0,
      continuousCurrentA: 1.0,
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
