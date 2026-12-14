import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeSensorItem } from "../../../../shared/electricalBuilders";

const DATASHEET_URL =
  "https://www.analog.com/media/en/technical-documentation/data-sheets/ADXL345.pdf";

const electricalCatalogueItem = makeSensorItem({
  id: "elec-adxl345-accel",
  name: "ADXL345 3-Axis Accelerometer",
  description:
    "Digital 3-axis MEMS accelerometer with I2C/SPI interfaces (±16g, VDD 2.0–3.6V).",
  vMin: 2.0,
  vNom: 3.3,
  vMax: 3.6,
  typCurrentA: 0.001,
  signals: ["i2c", "spi"],
  signalNames: ["I2C/SPI"],
  dims: { length: 0.02, height: 0.004, width: 0.015 },
  massKg: 0.003,
  datasheetUrl: DATASHEET_URL,
  prov: datasheetProv(DATASHEET_URL),
  assumptions: [
    "3.3V digital logic interface; I2C or 4-wire SPI selectable via CS pin.",
  ],
});

export const adxl345AccelSpecs: HardwareComponentSpecs = {
  id: "elec-adxl345-accel",
  legacyIds: ["adxl345-accel"],
  name: electricalCatalogueItem.name,
  description: electricalCatalogueItem.description,
  category: "sensors",
  subcategory: "inertial",
  dimensions: { length: 0.02, width: 0.015, height: 0.004 },
  massKg: 0.003,
  color: electricalCatalogueItem.color ?? "#3b82f6",
  geometry: {
    shape: "box",
    length: 0.02,
    height: 0.004,
    width: 0.015,
  },
  datasheetUrl: DATASHEET_URL,
  sensorProfile: {
    sensorType: "IMU / Motion",
    interfaceProtocol: "I2C",
    operatingVoltage: "3.3V",
    rangeOrSpec: "±16g 3-axis accelerometer",
    workshopElectrical: {
      nominalVoltageV: 3.3,
      minVoltageV: 2.0,
      maxVoltageV: 3.6,
      continuousCurrentA: 0.001,
    },
    simulationKind: "accelerometer",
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
