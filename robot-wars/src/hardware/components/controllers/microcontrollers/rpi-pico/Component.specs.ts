import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeControllerItem } from "../../../../shared/electricalBuilders";

const DATASHEET_URL =
  "https://datasheets.raspberrypi.com/pico/pico-datasheet.pdf";

const electricalCatalogueItem = makeControllerItem({
  id: "elec-rpi-pico",
  name: "Raspberry Pi Pico (RP2040)",
  description:
    "Dual ARM Cortex-M0+ 3.3V board with wide VSYS 1.8–5.5V buck-boost regulator.",
  boardArchitecture: "ARM Cortex-M0+ Dual-Core",
  logicV: 3.3,
  vinMinV: 1.8,
  vinMaxV: 5.5,
  idleCurrentA: 0.03,
  maxRailA: 0.3,
  pwmCount: 16,
  adcCount: 3,
  digitalCount: 26,
  protocols: ["uart", "spi", "i2c", "usb"],
  powerConnector: "micro-usb",
  dims: { length: 0.051, height: 0.004, width: 0.021 },
  massKg: 0.004,
  color: "#16a34a",
  datasheetUrl: DATASHEET_URL,
  prov: datasheetProv(DATASHEET_URL),
});

export const rpiPicoSpecs: HardwareComponentSpecs = {
  id: "rpi-pico",
  legacyIds: [electricalCatalogueItem.id],
  name: electricalCatalogueItem.name,
  description: electricalCatalogueItem.description,
  category: "controllers",
  subcategory: "microcontrollers",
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
  datasheetUrl: electricalCatalogueItem.datasheetUrl,
  provenance: electricalCatalogueItem.provenance,
  assumptions: electricalCatalogueItem.assumptions,
  engineeringSpec: {
    category: "controller",
    controllerType: "microcontroller-board",
    processorArchitecture: "ARM Cortex-M0+ (Dual-Core RP2040)",
    clockSpeedHz: 133_000_000,
    electrical: {
      logicLevelV: 3.3,
      inputVoltageRangeV: {
        minV: 1.8,
        maxV: 5.5,
      },
      idleCurrentA: 0.03,
      maxLogicRailCurrentA: 0.3,
      provenance: {
        method: "datasheet",
        verified: true,
        source: DATASHEET_URL,
      },
    },
    interfaces: {
      digitalIoPins: 26,
      pwmOutputs: 16,
      analogInputs: 3,
      supportedProtocols: ["uart", "spi", "i2c", "usb"],
    },
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: DATASHEET_URL,
    },
  },
  controllerProfile: {
    controllerType: "Microcontroller board",
    processor: "RP2040",
    clockMHz: 133,
    operatingVoltage: "3.3V",
    workshopElectrical: {
      nominalVoltageV: 3.3,
    },
    boardVariant: "rpi-pico",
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
