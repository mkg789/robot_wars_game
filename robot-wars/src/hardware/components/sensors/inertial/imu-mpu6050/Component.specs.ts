import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeSensorItem } from "../../../../shared/electricalBuilders";

const DATASHEET_URL =
  "https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6000-Datasheet1.pdf";

const electricalCatalogueItem = makeSensorItem({
  id: "elec-mpu6050-imu",
  name: "MPU-6050 6-Axis IMU",
  description:
    "3-axis accelerometer + 3-axis gyroscope over I2C bus (VDD 2.4–3.46V).",
  vMin: 2.4,
  vNom: 3.3,
  vMax: 3.46,
  typCurrentA: 0.004,
  signals: ["i2c"],
  signalNames: ["SDA/SCL"],
  dims: { length: 0.021, height: 0.003, width: 0.016 },
  massKg: 0.002,
  datasheetUrl: DATASHEET_URL,
  prov: datasheetProv(DATASHEET_URL),
  assumptions: [
    "Bare MPU-6050 IC VDD max is 3.46V (GY-521 breakout includes LDO); regulated 3.3V supply recommended.",
  ],
});

export const imuMpu6050Specs: HardwareComponentSpecs = {
  id: "imu-mpu6050",
  legacyIds: ["elec-mpu6050-imu"],
  name: "MPU-6050 6-Axis IMU",
  description:
    "3-axis accelerometer and 3-axis gyroscope for orientation and impact telemetry.",
  category: "sensors",
  subcategory: "inertial",
  dimensions: { length: 0.021, width: 0.016, height: 0.003 },
  massKg: 0.002,
  color: "#7c3aed",
  geometry: {
    shape: "box",
    length: 0.021,
    height: 0.003,
    width: 0.016,
  },
  datasheetUrl: DATASHEET_URL,
  sensorProfile: {
    sensorType: "IMU / Motion",
    interfaceProtocol: "I2C",
    operatingVoltage: "3.3V / 5V",
    rangeOrSpec: "±16g accel · ±2000°/s gyro",
    workshopElectrical: {
      nominalVoltageV: 3.3,
      minVoltageV: 3.3,
      maxVoltageV: 5.0,
      continuousCurrentA: 0.004,
    },
    simulationKind: "imu",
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
