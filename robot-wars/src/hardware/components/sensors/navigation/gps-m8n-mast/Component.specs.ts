import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeGroundPair } from "../../../../shared/electricalBuilders";

const GPS_PROV = estimatedProv("u-blox M8N GPS + compass mast puck reference spec");

export const gpsM8nMastSpecs: HardwareComponentSpecs = {
  id: "gps-m8n-mast",
  legacyIds: ["elec-gps-m8n-mast"],
  name: "M8N GPS + Compass Mast",
  description:
    "Elevated GPS + I2C magnetometer puck on a vertical EMI-clearance mast (UART + I2C, 5V supply, +X forward arrow).",
  category: "sensors",
  subcategory: "navigation",
  dimensions: { length: 0.05, width: 0.05, height: 0.11 },
  massKg: 0.032,
  color: "#111827",
  geometry: {
    shape: "cylinder",
    diameter: 0.05,
    axialWidth: 0.11,
    axis: "y",
  },
  sensorProfile: {
    sensorType: "Navigation / GPS",
    interfaceProtocol: "UART",
    operatingVoltage: "5V",
    rangeOrSpec: "GPS/GLONASS + QMC5883L compass",
    workshopElectrical: {
      nominalVoltageV: 5.0,
      minVoltageV: 4.5,
      maxVoltageV: 5.5,
      continuousCurrentA: 0.05,
    },
  },
  electricalCatalogueProfile: {
    id: "gps-m8n-mast",
    name: "M8N GPS + Compass Mast",
    category: "sensors",
    description: "Elevated M8N GPS + compass puck clearing PDB/ESC electromagnetic interference.",
    partType: "Structural Block",
    dimensions: { length: 0.05, height: 0.11, width: 0.05 },
    massKg: 0.032,
    color: "#111827",
    mechanicalMountCategory: "plate-mount",
    provenance: GPS_PROV,
    assumptions: [
      "Mount mast upright with printed arrow aligned strictly to +X forward.",
      "Elevate puck >=80 mm above PDB/ESC battery leads to limit compass EMI heading drift.",
    ],
    electricalSpecTemplate: {
      componentType: "sensor",
      model: "M8N GPS + Compass",
      interfaces: [
        {
          interfaceId: "gps-pwr-in",
          name: "5V Power Input",
          role: "power-input",
          voltageSpec: { minV: 4.5, nominalV: 5.0, maxV: 5.5 },
          currentSpec: { nominalA: 0.05, maxContinuousA: 0.08 },
          pinIds: ["gps-5v"],
          connectorId: "gps-jst",
          groundReferenceInterfaceId: "gps-gnd",
          provenance: GPS_PROV,
        },
        {
          interfaceId: "gps-uart-i2c",
          name: "6-Pin UART + I2C Compass",
          role: "signal-bidirectional",
          voltageSpec: { minV: 0, nominalV: 3.3, maxV: 3.6, logicLevelV: 3.3 },
          supportedSignals: ["uart", "i2c"],
          pinIds: ["gps-tx", "gps-rx", "gps-sda", "gps-scl"],
          connectorId: "gps-jst",
          groundReferenceInterfaceId: "gps-gnd",
          provenance: GPS_PROV,
        },
        makeGroundPair("gps", GPS_PROV, "gps-jst").iface,
      ],
      pins: [
        { pinId: "gps-5v", pinName: "5V", pinType: "power", role: "power-input", direction: "input", supportedVoltage: { minV: 4.5, maxV: 5.5 }, signalTypes: [], isPower: true, connectorId: "gps-jst", provenance: GPS_PROV },
        { pinId: "gps-tx", pinName: "TX", pinType: "signal", role: "signal-bidirectional", direction: "bidirectional", supportedVoltage: { minV: 0, maxV: 3.6, logicLevelV: 3.3 }, signalTypes: ["uart"], connectorId: "gps-jst", provenance: GPS_PROV },
        { pinId: "gps-rx", pinName: "RX", pinType: "signal", role: "signal-bidirectional", direction: "bidirectional", supportedVoltage: { minV: 0, maxV: 3.6, logicLevelV: 3.3 }, signalTypes: ["uart"], connectorId: "gps-jst", provenance: GPS_PROV },
        { pinId: "gps-sda", pinName: "SDA", pinType: "signal", role: "signal-bidirectional", direction: "bidirectional", supportedVoltage: { minV: 0, maxV: 3.6, logicLevelV: 3.3 }, signalTypes: ["i2c"], connectorId: "gps-jst", provenance: GPS_PROV },
        { pinId: "gps-scl", pinName: "SCL", pinType: "signal", role: "signal-bidirectional", direction: "bidirectional", supportedVoltage: { minV: 0, maxV: 3.6, logicLevelV: 3.3 }, signalTypes: ["i2c"], connectorId: "gps-jst", provenance: GPS_PROV },
        makeGroundPair("gps", GPS_PROV, "gps-jst").pin,
      ],
      connectors: [
        {
          connectorId: "gps-jst",
          connectorType: "jst-sh",
          name: "6-Pin GPS/Compass Cable",
          pinCount: 6,
          pinDefinitions: [
            { pinNumber: 1, pinId: "gps-5v", label: "5V" },
            { pinNumber: 2, pinId: "gps-gnd-pin", label: "GND" },
            { pinNumber: 3, pinId: "gps-tx", label: "TX" },
            { pinNumber: 4, pinId: "gps-rx", label: "RX" },
            { pinNumber: 5, pinId: "gps-sda", label: "SDA" },
            { pinNumber: 6, pinId: "gps-scl", label: "SCL" },
          ],
          provenance: GPS_PROV,
        },
      ],
      assumptions: ["Elevated mast reduces magnetic interference from high-current ESC leads."],
      unknownFields: [],
      provenance: GPS_PROV,
    },
  },
};
