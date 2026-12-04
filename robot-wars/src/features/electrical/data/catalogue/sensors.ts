import type { ElectricalCatalogueItem } from "../../types/electrical.types";
import {
  datasheetProv,
  estimatedProv,
  makeSensorItem,
} from "../catalogueBuilders";

export const sensorCatalogue: ElectricalCatalogueItem[] = [
  makeSensorItem({
    id: "elec-hcsr04-ultrasonic",
    name: "HC-SR04 Ultrasonic Sensor",
    description:
      "5V sonar rangefinder module using TRIG/ECHO digital timing pulses (2–400cm).",
    vMin: 4.5,
    vNom: 5.0,
    vMax: 5.5,
    typCurrentA: 0.015,
    signals: ["digital"],
    signalNames: ["TRIG/ECHO"],
    datasheetUrl:
      "https://cdn.sparkfun.com/datasheets/Sensors/Proximity/HCSR04.pdf",
    prov: datasheetProv(
      "https://cdn.sparkfun.com/datasheets/Sensors/Proximity/HCSR04.pdf"
    ),
    assumptions: [
      "ECHO pin outputs 5V pulse; use resistor divider when wiring to 3.3V MCUs.",
    ],
  }),
  makeSensorItem({
    id: "elec-ir-obstacle",
    name: "IR Obstacle Avoidance Sensor",
    description:
      "Short-range reflective infrared comparator module (3.3–5V, digital OUT).",
    vMin: 3.0,
    vNom: 5.0,
    vMax: 5.5,
    signals: ["digital"],
    signalNames: ["OUT"],
    prov: estimatedProv("Generic LM393 IR obstacle breakout"),
    unknownFields: ["nominalCurrentA"],
  }),
  makeSensorItem({
    id: "elec-line-follower",
    name: "5-Ch Line-Following Sensor Array",
    description:
      "5-channel TCRT5000 reflective optical array for track following.",
    vMin: 3.3,
    vNom: 5.0,
    vMax: 5.5,
    typCurrentA: 0.08,
    signals: ["digital", "analog"],
    signalNames: ["S1..S5"],
    dims: { length: 0.095, height: 0.01, width: 0.022 },
    massKg: 0.018,
    prov: estimatedProv("5× IR LEDs (~15mA each) + comparator array"),
  }),
  makeSensorItem({
    id: "elec-mpu6050-imu",
    name: "MPU-6050 6-Axis IMU",
    description:
      "3-axis accelerometer + 3-axis gyroscope over I2C bus (VDD 2.4–3.46V).",
    vMin: 2.4,
    vNom: 3.3,
    vMax: 3.46,
    typCurrentA: 0.004,
    signals: ["i2c"],
    signalNames: ["SDA/SCL"],
    dims: { length: 0.021, height: 0.004, width: 0.016 },
    massKg: 0.003,
    datasheetUrl:
      "https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6000-Datasheet1.pdf",
    prov: datasheetProv(
      "https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6000-Datasheet1.pdf"
    ),
  }),
  makeSensorItem({
    id: "elec-adxl345-accel",
    name: "ADXL345 3-Axis Accelerometer",
    description:
      "Ultralow-power 3-axis digital accelerometer (2.0–3.6V, I2C / SPI).",
    vMin: 2.0,
    vNom: 3.3,
    vMax: 3.6,
    typCurrentA: 0.001,
    signals: ["i2c", "spi"],
    signalNames: ["I2C/SPI"],
    dims: { length: 0.02, height: 0.004, width: 0.015 },
    massKg: 0.003,
    datasheetUrl:
      "https://www.analog.com/media/en/technical-documentation/data-sheets/ADXL345.pdf",
    prov: datasheetProv(
      "https://www.analog.com/media/en/technical-documentation/data-sheets/ADXL345.pdf"
    ),
  }),
  makeSensorItem({
    id: "elec-l3gd20-gyro",
    name: "L3GD20H 3-Axis Gyroscope",
    description: "MEMS 3-axis angular rate gyroscope sensor (2.4–3.6V, I2C / SPI).",
    vMin: 2.4,
    vNom: 3.3,
    vMax: 3.6,
    typCurrentA: 0.005,
    signals: ["i2c", "spi"],
    signalNames: ["I2C/SPI"],
    dims: { length: 0.02, height: 0.004, width: 0.015 },
    massKg: 0.003,
    datasheetUrl: "https://www.st.com/resource/en/datasheet/l3gd20h.pdf",
    prov: datasheetProv("https://www.st.com/resource/en/datasheet/l3gd20h.pdf"),
  }),
  makeSensorItem({
    id: "elec-quadrature-encoder",
    name: "Quadrature Wheel Encoder",
    description:
      "Dual-channel A/B optical or Hall wheel speed/direction encoder (3.3–5.5V).",
    vMin: 3.3,
    vNom: 5.0,
    vMax: 5.5,
    typCurrentA: 0.02,
    signals: ["digital"],
    signalNames: ["ENC A/B"],
    prov: estimatedProv("Typical Hall/optical motor quadrature disc sensor"),
  }),
  makeSensorItem({
    id: "elec-temp-sensor",
    name: "Temperature Sensor Probe (TMP36/DS18B20)",
    description:
      "Thermal monitoring sensor for motors/drivers (3.0–5.5V, analog/digital out).",
    vMin: 3.0,
    vNom: 5.0,
    vMax: 5.5,
    typCurrentA: 0.002,
    signals: ["analog", "digital"],
    signalNames: ["TEMP"],
    prov: estimatedProv("Standard analog/1-wire thermal probe envelope"),
  }),
  makeSensorItem({
    id: "elec-vl53l0x-tof",
    name: "VL53L0X ToF Laser Distance Sensor",
    description:
      "Time-of-Flight infrared ranging sensor up to 2m via I2C (2.6–3.5V).",
    vMin: 2.6,
    vNom: 3.3,
    vMax: 3.5,
    typCurrentA: 0.02,
    signals: ["i2c"],
    signalNames: ["SDA/SCL"],
    dims: { length: 0.024, height: 0.005, width: 0.014 },
    massKg: 0.003,
    datasheetUrl: "https://www.st.com/resource/en/datasheet/vl53l0x.pdf",
    prov: datasheetProv("https://www.st.com/resource/en/datasheet/vl53l0x.pdf"),
  }),
];