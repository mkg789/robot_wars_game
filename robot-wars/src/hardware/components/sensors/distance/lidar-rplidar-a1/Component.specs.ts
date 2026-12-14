import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeSensorItem } from "../../../../shared/electricalBuilders";

const DATASHEET_URL = "https://www.slamtec.com/en/Lidar/A1";
const rpProv = datasheetProv(DATASHEET_URL, "Slamtec RPLIDAR A1M8 Datasheet");

const baseCatalogueItem = makeSensorItem({
  id: "elec-rplidar-a1",
  name: "RPLIDAR A1 360°",
  description: "360-degree 2D laser range scanner for SLAM and obstacle mapping.",
  vMin: 4.9,
  vNom: 5.0,
  vMax: 5.5,
  typCurrentA: 0.35,
  signals: ["uart"],
  signalNames: ["RX", "TX"],
  dims: { length: 0.098, height: 0.055, width: 0.07 },
  massKg: 0.17,
  color: "#1e293b",
  datasheetUrl: DATASHEET_URL,
  prov: rpProv,
  unknownFields: [],
  assumptions: [
    "Peak motor spin-up current reaches 0.80A on 5V VCC rail.",
  ],
});

const electricalCatalogueItem = {
  ...baseCatalogueItem,
  electricalSpecTemplate: {
    ...baseCatalogueItem.electricalSpecTemplate,
    interfaces: baseCatalogueItem.electricalSpecTemplate.interfaces.map((iface) =>
      iface.role === "power-input"
        ? {
            ...iface,
            currentSpec: { nominalA: 0.35, maxContinuousA: 0.35, peakOrStallA: 0.8 },
          }
        : iface
    ),
    pins: baseCatalogueItem.electricalSpecTemplate.pins.map((pin) =>
      pin.role === "power-input"
        ? {
            ...pin,
            currentLimits: { nominalA: 0.35, maxContinuousA: 0.35, peakOrStallA: 0.8 },
          }
        : pin
    ),
  },
};

export const lidarRplidarA1Specs: HardwareComponentSpecs = {
  id: "lidar-rplidar-a1",
  legacyIds: ["elec-rplidar-a1"],
  name: "RPLIDAR A1 360°",
  description: "360-degree 2D laser range scanner for SLAM and obstacle mapping.",
  category: "sensors",
  subcategory: "distance",
  dimensions: { length: 0.098, width: 0.07, height: 0.055 },
  massKg: 0.17,
  color: "#1e293b",
  geometry: {
    shape: "cylinder",
    diameter: 0.07,
    axialWidth: 0.055,
    axis: "y",
  },
  datasheetUrl: DATASHEET_URL,
  provenance: rpProv,
  sensorProfile: {
    sensorType: "LiDAR",
    interfaceProtocol: "UART",
    operatingVoltage: "5V",
    rangeOrSpec: "0.15 m – 12 m · 360° · 5.5 Hz",
    workshopElectrical: {
      nominalVoltageV: 5.0,
      minVoltageV: 4.9,
      maxVoltageV: 5.5,
      continuousCurrentA: 0.35,
      peakCurrentA: 0.8,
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
