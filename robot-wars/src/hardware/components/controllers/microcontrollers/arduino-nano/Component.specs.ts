import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeControllerItem } from "../../../../shared/electricalBuilders";

const DIMENSIONS = { length: 0.045, width: 0.018, height: 0.008 } as const;
const MASS_KG = 0.007;
const COLOR = "#0e7490";
const DATASHEET_URL =
  "https://docs.arduino.cc/resources/datasheets/A000005-datasheet.pdf";

const electricalCatalogueItem = makeControllerItem({
  id: "elec-arduino-nano",
  name: "Arduino Nano",
  description:
    "Compact ATmega328P 5V microcontroller board (VIN 7–12V, 6×PWM, 8×ADC, UART/I2C/SPI).",
  boardArchitecture: "AVR 8-bit RISC",
  logicV: 5.0,
  vinMinV: 7.0,
  vinMaxV: 12.0,
  idleCurrentA: 0.03,
  maxRailA: 0.5,
  pwmCount: 6,
  adcCount: 8,
  digitalCount: 14,
  protocols: ["uart", "spi", "i2c", "usb"],
  powerConnector: "mini-usb",
  dims: { length: DIMENSIONS.length, height: DIMENSIONS.height, width: DIMENSIONS.width },
  massKg: MASS_KG,
  color: COLOR,
  datasheetUrl: DATASHEET_URL,
  prov: datasheetProv(DATASHEET_URL),
});

export const arduinoNanoSpecs: HardwareComponentSpecs = {
  id: "arduino-nano",
  legacyIds: ["elec-arduino-nano"],
  name: "Arduino Nano",
  description:
    "Compact ATmega328P 5V microcontroller board (VIN 7–12V, 6×PWM, 8×ADC, UART/I2C/SPI).",
  category: "controllers",
  subcategory: "microcontrollers",
  dimensions: DIMENSIONS,
  massKg: MASS_KG,
  color: COLOR,
  geometry: {
    shape: "box",
    length: DIMENSIONS.length,
    height: DIMENSIONS.height,
    width: DIMENSIONS.width,
  },
  datasheetUrl: DATASHEET_URL,
  provenance: {
    method: "datasheet",
    verified: true,
    source: DATASHEET_URL,
  },
  engineeringSpec: {
    category: "controller",
    controllerType: "microcontroller-board",
    processorArchitecture: "AVR (8-bit RISC)",
    clockSpeedHz: 16_000_000,
    electrical: {
      logicLevelV: 5.0,
      inputVoltageRangeV: {
        minV: 7.0,
        maxV: 12.0,
      },
      idleCurrentA: 0.03,
      maxLogicRailCurrentA: 0.5,
      provenance: {
        method: "datasheet",
        verified: true,
        source: DATASHEET_URL,
      },
    },
    interfaces: {
      digitalIoPins: 14,
      pwmOutputs: 6,
      analogInputs: 8,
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
    processor: "ATmega328P",
    clockMHz: 16,
    operatingVoltage: "5V",
    workshopElectrical: {
      nominalVoltageV: 5.0,
    },
    boardVariant: "arduino-nano",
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
    assumptions: [
      ...electricalCatalogueItem.assumptions,
      "A6 and A7 are analog-input-only pins (no digital I/O buffer).",
      "D0 (RX) and D1 (TX) share the onboard USB-to-UART bridge (CH340/FT232R).",
      "Onboard 5V linear regulator (VIN 7–12V) is thermally derated near 12V; Mini-USB supply is limited to ~500mA via Schottky diode.",
    ],
    electricalSpecTemplate: {
      ...electricalCatalogueItem.electricalSpecTemplate,
      assumptions: [
        ...electricalCatalogueItem.electricalSpecTemplate.assumptions,
        "A6 and A7 are analog-input-only pins (no digital I/O buffer).",
        "D0 (RX) and D1 (TX) share the onboard USB-to-UART bridge (CH340/FT232R).",
        "Onboard 5V linear regulator (VIN 7–12V) is thermally derated near 12V; Mini-USB supply is limited to ~500mA via Schottky diode.",
      ],
    },
  },
};
