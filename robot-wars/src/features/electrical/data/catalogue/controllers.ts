import type { ElectricalCatalogueItem } from "../../types/electrical.types";
import { datasheetProv, makeControllerItem } from "../catalogueBuilders";

export const controllerCatalogue: ElectricalCatalogueItem[] = [
  makeControllerItem({
    id: "elec-arduino-uno",
    name: "Arduino Uno Rev3",
    description:
      "ATmega328P 5V microcontroller board (VIN 7–12V, 6×PWM, 6×ADC, UART/I2C/SPI).",
    boardArchitecture: "AVR 8-bit RISC",
    logicV: 5.0,
    vinMinV: 7.0,
    vinMaxV: 12.0,
    maxRailA: 0.5,
    pwmCount: 6,
    adcCount: 6,
    digitalCount: 14,
    protocols: ["uart", "spi", "i2c", "usb"],
    powerConnector: "barrel-jack",
    dims: { length: 0.069, height: 0.015, width: 0.054 },
    massKg: 0.025,
    color: "#177e89",
    datasheetUrl:
      "https://docs.arduino.cc/resources/datasheets/A000066-datasheet.pdf",
    prov: datasheetProv(
      "https://docs.arduino.cc/resources/datasheets/A000066-datasheet.pdf"
    ),
  }),
  makeControllerItem({
    id: "elec-esp32-devkit",
    name: "ESP32 DevKit V1",
    description:
      "Dual-core 3.3V wireless dev board (VIN 4.5–5.5V, PWM, ADC, I2C/SPI/UART/CAN).",
    boardArchitecture: "Xtensa 32-bit LX6",
    logicV: 3.3,
    vinMinV: 4.5,
    vinMaxV: 5.5,
    maxRailA: 0.5,
    pwmCount: 16,
    adcCount: 12,
    digitalCount: 25,
    protocols: ["uart", "spi", "i2c", "can", "usb"],
    powerConnector: "micro-usb",
    dims: { length: 0.055, height: 0.01, width: 0.028 },
    massKg: 0.009,
    color: "#263746",
    datasheetUrl:
      "https://www.espressif.com/sites/default/files/documentation/esp32-wroom-32_datasheet_en.pdf",
    prov: datasheetProv(
      "https://www.espressif.com/sites/default/files/documentation/esp32-wroom-32_datasheet_en.pdf"
    ),
  }),
  makeControllerItem({
    id: "elec-stm32-nucleo",
    name: "STM32 Nucleo-64",
    description:
      "ARM Cortex-M 3.3V development board (VIN 7–12V, timers/PWM, ADC, CAN/SPI/I2C/UART).",
    boardArchitecture: "ARM Cortex-M4 32-bit",
    logicV: 3.3,
    vinMinV: 7.0,
    vinMaxV: 12.0,
    maxRailA: 0.5,
    pwmCount: 12,
    adcCount: 16,
    digitalCount: 38,
    protocols: ["uart", "spi", "i2c", "can", "usb"],
    powerConnector: "pin-header",
    dims: { length: 0.082, height: 0.016, width: 0.07 },
    massKg: 0.036,
    color: "#1e40af",
    datasheetUrl:
      "https://www.st.com/resource/en/user_manual/um1724-stm32-nucleo64-boards-mb1136-stmicroelectronics.pdf",
    prov: datasheetProv(
      "https://www.st.com/resource/en/user_manual/um1724-stm32-nucleo64-boards-mb1136-stmicroelectronics.pdf"
    ),
  }),
  makeControllerItem({
    id: "elec-rpi-pico",
    name: "Raspberry Pi Pico (RP2040)",
    description:
      "Dual ARM Cortex-M0+ 3.3V board with wide VSYS 1.8–5.5V buck-boost regulator.",
    boardArchitecture: "ARM Cortex-M0+ Dual-Core",
    logicV: 3.3,
    vinMinV: 1.8,
    vinMaxV: 5.5,
    maxRailA: 0.3,
    pwmCount: 16,
    adcCount: 3,
    digitalCount: 26,
    protocols: ["uart", "spi", "i2c", "usb"],
    powerConnector: "micro-usb",
    dims: { length: 0.051, height: 0.008, width: 0.021 },
    massKg: 0.004,
    color: "#16a34a",
    datasheetUrl:
      "https://datasheets.raspberrypi.com/pico/pico-datasheet.pdf",
    prov: datasheetProv(
      "https://datasheets.raspberrypi.com/pico/pico-datasheet.pdf"
    ),
  }),
];