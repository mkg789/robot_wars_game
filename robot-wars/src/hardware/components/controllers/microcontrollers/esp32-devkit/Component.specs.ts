import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv, makeControllerItem } from "../../../../shared/electricalBuilders";

const DIMENSIONS = { length: 0.055, width: 0.028, height: 0.012 } as const;
const MASS_KG = 0.01;
const COLOR = "#263746";
const WORKSHOP_DATASHEET_URL =
  "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc.html";
const ELEC_DATASHEET_URL =
  "https://www.espressif.com/sites/default/files/documentation/esp32-wroom-32_datasheet_en.pdf";

const electricalCatalogueItem = makeControllerItem({
  id: "elec-esp32-devkit",
  name: "ESP32 DevKit V1",
  description:
    "Dual-core 3.3V wireless dev board (VIN 4.5–5.5V, PWM, ADC, I2C/SPI/UART/CAN).",
  boardArchitecture: "Xtensa 32-bit LX6",
  logicV: 3.3,
  vinMinV: 4.5,
  vinMaxV: 5.5,
  idleCurrentA: 0.08,
  maxRailA: 0.5,
  pwmCount: 16,
  adcCount: 12,
  digitalCount: 25,
  protocols: ["uart", "spi", "i2c", "can", "usb"],
  powerConnector: "micro-usb",
  dims: { length: DIMENSIONS.length, height: DIMENSIONS.height, width: DIMENSIONS.width },
  massKg: MASS_KG,
  color: COLOR,
  datasheetUrl: ELEC_DATASHEET_URL,
  prov: datasheetProv(ELEC_DATASHEET_URL),
});

export const esp32DevkitSpecs: HardwareComponentSpecs = {
  id: "esp32-devkit",
  legacyIds: ["elec-esp32-devkit"],
  name: "ESP32 DevKit",
  description:
    "Dual-core 3.3V wireless dev board (VIN 4.5–5.5V, PWM, ADC, I2C/SPI/UART/CAN).",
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
  datasheetUrl: WORKSHOP_DATASHEET_URL,
  provenance: {
    method: "datasheet",
    verified: true,
    source: WORKSHOP_DATASHEET_URL,
  },
  engineeringSpec: {
    category: "controller",
    controllerType: "microcontroller-board",
    processorArchitecture: "Xtensa dual-core 32-bit LX6",
    clockSpeedHz: 240_000_000,
    electrical: {
      logicLevelV: 3.3,
      inputVoltageRangeV: {
        minV: 4.5,
        maxV: 5.5,
      },
      idleCurrentA: 0.08,
      maxLogicRailCurrentA: 0.5,
      provenance: {
        method: "datasheet",
        verified: true,
        source: WORKSHOP_DATASHEET_URL,
        notes:
          "5V input via Micro-USB or 5V pin regulated to 3.3V via on-board LDO (typically 500mA capacity). Direct 3V3 pin supports 3.0-3.6V.",
      },
    },
    interfaces: {
      digitalIoPins: 28,
      pwmOutputs: 16,
      analogInputs: 16,
      supportedProtocols: ["wifi", "bluetooth", "uart", "spi", "i2c", "can", "pwm"],
    },
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: WORKSHOP_DATASHEET_URL,
      notes:
        "Espressif ESP32-DevKitC V4 Getting Started Guide & ESP32 Series Datasheet v4.4. 28 accessible GPIOs include 4 input-only pins (GPI 34, 35, 36, 39) and strapping pins (GPIO 0, 2, 5, 12, 15) with boot-related constraints. 16 accessible ADC channels broken out (ADC2 channels conflict with active Wi-Fi operation). CAN protocol supported via internal TWAI controller (requires external physical CAN transceiver). Preserves verified 16 PWM channel capability.",
    },
  },
  controllerProfile: {
    controllerType: "Wireless development board",
    processor: "ESP32",
    clockMHz: 240,
    operatingVoltage: "3.3V",
    workshopElectrical: {
      nominalVoltageV: 3.3,
    },
    boardVariant: "esp32",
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
