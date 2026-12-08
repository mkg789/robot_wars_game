import type { HardwareComponentSpecs } from "../../../../contracts";

export const lidarRplidarA1Specs: HardwareComponentSpecs = {
  id: "lidar-rplidar-a1",
  name: "RPLIDAR A1 360°",
  description: "360-degree 2D laser range scanner for SLAM and obstacle mapping.",
  category: "sensors",
  subcategory: "distance",
  dimensions: { length: 0.098, width: 0.07, height: 0.06 },
  massKg: 0.17,
  color: "#1e293b",
  geometry: {
    shape: "cylinder",
    diameter: 0.07,
    axialWidth: 0.06,
    axis: "y",
  },
  sensorProfile: {
    sensorType: "LiDAR",
    interfaceProtocol: "UART",
    operatingVoltage: "5V",
    rangeOrSpec: "0.15 m – 12 m · 360° · 5.5 Hz",
    workshopElectrical: {
      nominalVoltageV: 5.0,
    },
  },
};
