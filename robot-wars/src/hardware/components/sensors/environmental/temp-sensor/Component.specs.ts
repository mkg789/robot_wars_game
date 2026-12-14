import type { HardwareComponentSpecs } from "../../../../contracts";
import { estimatedProv, makeSensorItem } from "../../../../shared/electricalBuilders";

const electricalCatalogueItem = makeSensorItem({
  id: "elec-temp-sensor",
  name: "Motor/Board Temperature Sensor",
  description:
    "NTC/digital thermal monitor probe for ESC or motor casing overtemperature detection.",
  vMin: 3.0,
  vNom: 5.0,
  vMax: 5.5,
  typCurrentA: 0.002,
  signals: ["analog", "digital"],
  signalNames: ["TEMP"],
  prov: estimatedProv("Standard analog/1-wire thermal probe envelope"),
  assumptions: [
    "Analog thermistor divider output or 1-Wire digital probe (~2mA draw).",
  ],
});

export const tempSensorSpecs: HardwareComponentSpecs = {
  id: "elec-temp-sensor",
  legacyIds: ["temp-sensor"],
  name: electricalCatalogueItem.name,
  description: electricalCatalogueItem.description,
  category: "sensors",
  subcategory: "environmental",
  dimensions: { length: 0.032, width: 0.022, height: 0.012 },
  massKg: 0.012,
  color: electricalCatalogueItem.color ?? "#0284c7",
  geometry: {
    shape: "box",
    length: 0.032,
    height: 0.012,
    width: 0.022,
  },
  sensorProfile: {
    sensorType: "Line / Optical",
    interfaceProtocol: "Analog",
    operatingVoltage: "3.3V / 5V",
    rangeOrSpec: "Thermal monitoring probe",
    workshopElectrical: {
      nominalVoltageV: 5.0,
      minVoltageV: 3.0,
      maxVoltageV: 5.5,
      continuousCurrentA: 0.002,
    },
    simulationKind: "temperature",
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
