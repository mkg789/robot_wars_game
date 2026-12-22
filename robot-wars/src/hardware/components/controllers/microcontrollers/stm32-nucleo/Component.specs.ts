import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeControllerItem } from "../../../../shared/electricalBuilders";

const DIMENSIONS = { length: 0.082, width: 0.07, height: 0.016 } as const;
const MASS_KG = 0.036;
const COLOR = "#2563eb";
const NAME = "STM32 Nucleo-64";
const DESCRIPTION =
  "ARM Cortex-M4 3.3V development board (VIN 7–12V, timers/PWM, ADC, SPI/I2C/UART/USB).";
const DATASHEET_URL =
  "https://www.st.com/resource/en/user_manual/um1724-stm32-nucleo64-boards-mb1136-stmicroelectronics.pdf";

const electricalCatalogueItem = makeControllerItem({
  id: "elec-stm32-nucleo",
  name: NAME,
  description: DESCRIPTION,
  boardArchitecture: "ARM Cortex-M4 32-bit",
  logicV: 3.3,
  vinMinV: 7.0,
  vinMaxV: 12.0,
  idleCurrentA: 0.05,
  maxRailA: 0.5,
  pwmCount: 16,
  adcCount: 16,
  digitalCount: 50,
  protocols: ["uart", "spi", "i2c", "usb"],
  powerConnector: "mini-usb",
  dims: { length: DIMENSIONS.length, height: DIMENSIONS.height, width: DIMENSIONS.width },
  massKg: MASS_KG,
  color: COLOR,
  datasheetUrl: DATASHEET_URL,
  prov: datasheetProv(DATASHEET_URL),
});

export const stm32NucleoSpecs: HardwareComponentSpecs = {
  id: "stm32-nucleo",
  legacyIds: ["elec-stm32-nucleo"],
  name: NAME,
  description: DESCRIPTION,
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
    processorArchitecture: "Arm Cortex-M4 (32-bit with FPU)",
    clockSpeedHz: 84_000_000,
    electrical: {
      logicLevelV: 3.3,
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
          "VIN external input range 7-12V recommended (6-15V limit) via cascaded dual-LDO regulators (5V LD1117S50TR -> 3.3V LD39050PU33R / 500mA); continuous 500mA draw at 12V VIN is thermally limited by the 5V LDO dissipation.",
      },
    },
    interfaces: {
      digitalIoPins: 50,
      pwmOutputs: 16,
      analogInputs: 16,
      supportedProtocols: ["uart", "spi", "i2c", "usb", "pwm"],
    },
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: DATASHEET_URL,
      notes:
        "STMicroelectronics UM1724 User Manual: STM32 Nucleo-64 boards (NUCLEO-F401RE) & STM32F401xD/xE Datasheet. Morpho headers expose full pin count (50 GPIOs, 16 ADC channels) while Arduino headers expose standard Arduino subset (16 GPIOs, 6 ADC channels). Onboard Mini-USB Type-B connector (CN1) connects to ST-LINK debugger/virtual COM port; native MCU USB 2.0 FS OTG peripheral requires external physical breakout hardware on PA11/PA12. STM32F401RE has no hardware CAN peripheral.",
    },
  },
  controllerProfile: {
    controllerType: "Development board",
    processor: "STM32F401RE",
    clockMHz: 84,
    operatingVoltage: "3.3V",
    workshopElectrical: {
      nominalVoltageV: 3.3,
    },
    boardVariant: "stm32-nucleo",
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
