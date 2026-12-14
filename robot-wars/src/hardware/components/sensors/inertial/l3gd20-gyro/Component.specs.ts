import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeSensorItem } from "../../../../shared/electricalBuilders";

const DATASHEET_URL =
  "https://www.st.com/resource/en/datasheet/l3gd20h.pdf";

const electricalCatalogueItem = makeSensorItem({
  id: "elec-l3gd20-gyro",
  name: "L3GD20H 3-Axis Gyroscope",
  description:
    "3-axis digital MEMS angular rate sensor over I2C/SPI (±2000°/s, VDD 2.4–3.6V).",
  vMin: 2.4,
  vNom: 3.3,
  vMax: 3.6,
  typCurrentA: 0.005,
  signals: ["i2c", "spi"],
  signalNames: ["I2C/SPI"],
  dims: { length: 0.02, height: 0.004, width: 0.015 },
  massKg: 0.003,
  datasheetUrl: DATASHEET_URL,
  prov: datasheetProv(DATASHEET_URL),
  assumptions: [
    "3.3V logic and core supply; up to 2000 dps angular rate measurement.",
  ],
});

export const l3gd20GyroSpecs: HardwareComponentSpecs = {
  id: "elec-l3gd20-gyro",
  legacyIds: ["l3gd20-gyro"],
  name: electricalCatalogueItem.name,
  description: electricalCatalogueItem.description,
  category: "sensors",
  subcategory: "inertial",
  dimensions: { length: 0.02, width: 0.015, height: 0.004 },
  massKg: 0.003,
  color: electricalCatalogueItem.color ?? "#6366f1",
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
    rangeOrSpec: "±2000°/s 3-axis gyroscope",
    workshopElectrical: {
      nominalVoltageV: 3.3,
      minVoltageV: 2.4,
      maxVoltageV: 3.6,
      continuousCurrentA: 0.005,
    },
    simulationKind: "gyroscope",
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
