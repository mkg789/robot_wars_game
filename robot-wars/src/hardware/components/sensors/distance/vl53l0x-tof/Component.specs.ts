import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeSensorItem } from "../../../../shared/electricalBuilders";

const DATASHEET_URL = "https://www.st.com/resource/en/datasheet/vl53l0x.pdf";

const electricalCatalogueItem = makeSensorItem({
  id: "elec-vl53l0x-tof",
  name: "VL53L0X ToF Laser Distance Sensor",
  description:
    "Time-of-Flight infrared ranging sensor up to 2m via I2C (2.6–3.5V).",
  vMin: 2.6,
  vNom: 3.3,
  vMax: 3.5,
  typCurrentA: 0.02,
  signals: ["i2c"],
  signalNames: ["SDA/SCL"],
  dims: { length: 0.024, height: 0.005, width: 0.014 },
  massKg: 0.003,
  datasheetUrl: DATASHEET_URL,
  prov: datasheetProv(DATASHEET_URL),
});

export const vl53l0xTofSpecs: HardwareComponentSpecs = {
  id: electricalCatalogueItem.id,
  legacyIds: ["vl53l0x-tof"],
  name: electricalCatalogueItem.name,
  description: electricalCatalogueItem.description,
  category: "sensors",
  subcategory: "distance",
  dimensions: {
    length: electricalCatalogueItem.dimensions.length,
    width: electricalCatalogueItem.dimensions.width,
    height: electricalCatalogueItem.dimensions.height,
  },
  massKg: electricalCatalogueItem.massKg,
  color: electricalCatalogueItem.color,
  geometry: {
    shape: "box",
    length: electricalCatalogueItem.dimensions.length,
    height: electricalCatalogueItem.dimensions.height,
    width: electricalCatalogueItem.dimensions.width,
  },
  datasheetUrl: DATASHEET_URL,
  provenance: electricalCatalogueItem.provenance,
  assumptions: electricalCatalogueItem.assumptions,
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
