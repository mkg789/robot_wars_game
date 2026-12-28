import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeSensorItem } from "../../../../shared/electricalBuilders";

const DATASHEET_URL = "https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bmp280-ds001.pdf";

const electricalCatalogueItem = makeSensorItem({
  id: "baro-bmp280",
  name: "BMP280 Barometer",
  description: "I2C barometric pressure & altitude sensor breakout (VDD 1.71–3.6V, metallic vent lid).",
  vMin: 1.71,
  vNom: 3.3,
  vMax: 3.6,
  typCurrentA: 0.001,
  signals: ["i2c"],
  signalNames: ["SDA/SCL"],
  dims: { length: 0.015, height: 0.004, width: 0.012 },
  massKg: 0.0015,
  datasheetUrl: DATASHEET_URL,
  prov: datasheetProv(DATASHEET_URL),
  assumptions: ["Shield from direct propwash using open-cell acoustic foam for clean altitude hold."],
});

export const baroBmp280Specs: HardwareComponentSpecs = {
  id: "baro-bmp280",
  legacyIds: ["elec-baro-bmp280"],
  name: "BMP280 Barometer",
  description: "Compact I2C barometric pressure/temperature breakout for DIY flight stacks.",
  category: "sensors",
  subcategory: "environmental",
  dimensions: { length: 0.015, width: 0.012, height: 0.004 },
  massKg: 0.0015,
  color: "#6366f1",
  geometry: {
    shape: "box",
    length: 0.015,
    height: 0.004,
    width: 0.012,
  },
  datasheetUrl: DATASHEET_URL,
  sensorProfile: {
    sensorType: "Environmental",
    interfaceProtocol: "I2C",
    operatingVoltage: "3.3V",
    rangeOrSpec: "300–1100 hPa (±1 m alt)",
    workshopElectrical: {
      nominalVoltageV: 3.3,
      minVoltageV: 1.71,
      maxVoltageV: 3.6,
      continuousCurrentA: 0.001,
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
    color: "#6366f1",
    mechanicalMountCategory: electricalCatalogueItem.mechanicalMountCategory,
    datasheetUrl: electricalCatalogueItem.datasheetUrl,
    provenance: electricalCatalogueItem.provenance,
    assumptions: electricalCatalogueItem.assumptions,
    electricalSpecTemplate: electricalCatalogueItem.electricalSpecTemplate,
  },
};
