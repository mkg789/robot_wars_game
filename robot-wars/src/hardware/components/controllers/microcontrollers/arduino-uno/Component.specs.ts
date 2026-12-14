import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeControllerItem } from "../../../../shared/electricalBuilders";

const DIMENSIONS = { length: 0.069, width: 0.053, height: 0.014 } as const;
const MASS_KG = 0.025;
const COLOR = "#177e89";
const DATASHEET_URL =
  "https://docs.arduino.cc/resources/datasheets/A000066-datasheet.pdf";

const electricalCatalogueItem = makeControllerItem({
  id: "elec-arduino-uno",
  name: "Arduino Uno Rev3",
  description:
    "ATmega328P 5V microcontroller board (VIN 7–12V, 6×PWM, 6×ADC, UART/I2C/SPI).",
  boardArchitecture: "AVR 8-bit RISC",
  logicV: 5.0,
  vinMinV: 7.0,
  vinMaxV: 12.0,
  idleCurrentA: 0.05,
  maxRailA: 0.5,
  pwmCount: 6,
  adcCount: 6,
  digitalCount: 14,
  protocols: ["uart", "spi", "i2c", "usb"],
  powerConnector: "barrel-jack",
  dims: { length: DIMENSIONS.length, height: DIMENSIONS.height, width: DIMENSIONS.width },
  massKg: MASS_KG,
  color: COLOR,
  datasheetUrl: DATASHEET_URL,
  prov: datasheetProv(DATASHEET_URL),
});

export const arduinoUnoSpecs: HardwareComponentSpecs = {
  id: "arduino-uno",
  legacyIds: ["elec-arduino-uno"],
  name: "Arduino Uno",
  description:
    "ATmega328P 5V microcontroller board (VIN 7–12V, 6×PWM, 6×ADC, UART/I2C/SPI).",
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
      idleCurrentA: 0.05,
      maxLogicRailCurrentA: 0.5,
      provenance: {
        method: "datasheet",
        verified: true,
        source: DATASHEET_URL,
        notes:
          "Official Arduino Uno Rev3 recommended input voltage range 7-12V (limits 6-20V). 5V USB rail protected by 500mA PTC polyfuse (net external usable budget ~450mA after onboard draw). Under higher VIN (e.g. 12V), NCP1117 linear regulator thermally derates to ~150-250mA. Onboard 3.3V rail (LP2985) is limited to 50mA.",
      },
    },
    interfaces: {
      digitalIoPins: 14,
      pwmOutputs: 6,
      analogInputs: 6,
      supportedProtocols: ["uart", "spi", "i2c", "usb"],
    },
    mounting: {
      patternType: "face-mount",
      boltPattern: {
        boltSize: "M3",
        holeCount: 4,
      },
    },
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: DATASHEET_URL,
      notes:
        "Arduino Uno Rev3 Reference Datasheet (A000066) & Microchip ATmega328P Datasheet. USB 500mA PTC polyfuse limits external usable current budget (~450mA after quiescent draw); VIN linear regulator thermally derates at higher input voltages; onboard 3.3V rail limited to ~50mA.",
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
    boardVariant: "arduino-uno",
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
