import {
  PROJECT_DOCUMENT_VERSION,
  type ComponentProjectDocument,
  type ElectricalConnectorSpec,
  type ElectricalPinSpec,
  type ElectricalSignalType,
  type MountingHoleSpec,
} from "../../contracts";

const MEGA_DIMENSIONS = {
  length: 0.10152, // 101.52 mm
  width: 0.0533,   // 53.3 mm
  height: 0.015,   // 15.0 mm (PCB + pin headers)
} as const;

const ARDUINO_MEGA_CONNECTORS: readonly ElectricalConnectorSpec[] = [
  {
    connectorId: "power-header",
    label: "Power Header (8-pin)",
    connectorType: "pin-header",
    pitchMm: 2.54,
    pinCount: 8,
  },
  {
    connectorId: "analog-low",
    label: "Analog In A0–A7 (8-pin)",
    connectorType: "pin-header",
    pitchMm: 2.54,
    pinCount: 8,
  },
  {
    connectorId: "analog-high",
    label: "Analog In A8–A15 (8-pin)",
    connectorType: "pin-header",
    pitchMm: 2.54,
    pinCount: 8,
  },
  {
    connectorId: "pwm-top",
    label: "PWM & Comm D0–D13 / AREF / SDA1 / SCL1 (18-pin)",
    connectorType: "pin-header",
    pitchMm: 2.54,
    pinCount: 18,
  },
  {
    connectorId: "comm-header",
    label: "Communication Header D14–D21 (8-pin)",
    connectorType: "pin-header",
    pitchMm: 2.54,
    pinCount: 8,
  },
  {
    connectorId: "digital-dual-row",
    label: "Digital I/O D22–D53 (2×18 Dual Row)",
    connectorType: "pin-header",
    pitchMm: 2.54,
    pinCount: 36,
  },
  {
    connectorId: "usb-b",
    label: "USB Type-B Programming & 5V Port",
    connectorType: "usb",
    pinCount: 4,
  },
  {
    connectorId: "barrel-jack",
    label: "DC Barrel Jack (2.1mm Center-Positive)",
    connectorType: "barrel-jack",
    pinCount: 2,
  },
];

// Official Arduino Mega 2560 Rev3 M3 mounting holes relative to PCB center
const ARDUINO_MEGA_MOUNTING_HOLES: readonly MountingHoleSpec[] = [
  {
    holeId: "mh-usb-top",
    label: "USB Top-Left M3",
    diameterM: 0.0032,
    positionM: [-0.03619, 0.02413],
  },
  {
    holeId: "mh-usb-bottom",
    label: "Barrel Bottom-Left M3",
    diameterM: 0.0032,
    positionM: [-0.03746, -0.02413],
  },
  {
    holeId: "mh-mid-top",
    label: "Center Top M3",
    diameterM: 0.0032,
    positionM: [0.01524, 0.02413],
  },
  {
    holeId: "mh-mid-bottom",
    label: "Center Bottom M3",
    diameterM: 0.0032,
    positionM: [0.01524, -0.02413],
  },
  {
    holeId: "mh-end-top",
    label: "Header End Top M3",
    diameterM: 0.0032,
    positionM: [0.04572, 0.01651],
  },
  {
    holeId: "mh-end-bottom",
    label: "Header End Bottom M3",
    diameterM: 0.0032,
    positionM: [0.04572, -0.01143],
  },
];

const MEGA_PWM_PINS = new Set<number>([
  2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 44, 45, 46,
]);

const MEGA_DIGITAL_SPECIALS: Readonly<
  Record<number, readonly ElectricalSignalType[]>
> = {
  0: ["digital", "uart"], // RX0
  1: ["digital", "uart"], // TX0
  14: ["digital", "uart"], // TX3
  15: ["digital", "uart"], // RX3
  16: ["digital", "uart"], // TX2
  17: ["digital", "uart"], // RX2
  18: ["digital", "uart"], // TX1
  19: ["digital", "uart"], // RX1
  20: ["digital", "i2c"], // SDA
  21: ["digital", "i2c"], // SCL
  50: ["digital", "spi"], // MISO
  51: ["digital", "spi"], // MOSI
  52: ["digital", "spi"], // SCK
  53: ["digital", "spi"], // SS
};

const MEGA_DIGITAL_SUFFIX: Readonly<Record<number, string>> = {
  0: " (RX0)",
  1: " (TX0)",
  14: " (TX3)",
  15: " (RX3)",
  16: " (TX2)",
  17: " (RX2)",
  18: " (TX1)",
  19: " (RX1)",
  20: " (SDA)",
  21: " (SCL)",
  50: " (MISO)",
  51: " (MOSI)",
  52: " (SCK)",
  53: " (SS)",
};

function buildArduinoMegaPins(): readonly ElectricalPinSpec[] {
  const pins: ElectricalPinSpec[] = [];
  let pinNumber = 1;

  const pushPin = (spec: Omit<ElectricalPinSpec, "pinNumber">) => {
    pins.push({ ...spec, pinNumber });
    pinNumber += 1;
  };

  // Power & System Header
  pushPin({
    pinId: "pwr-ioref",
    pinName: "IOREF",
    pinType: "power",
    role: "power-output",
    direction: "output",
    supportedVoltage: { nominalV: 5, logicLevelV: 5 },
    signalTypes: [],
    isPower: true,
    connectorId: "power-header",
  });
  pushPin({
    pinId: "sys-reset",
    pinName: "RESET",
    pinType: "signal",
    role: "signal-input",
    direction: "input",
    supportedVoltage: { nominalV: 5, logicLevelV: 5 },
    signalTypes: ["digital"],
    digitalCapable: true,
    connectorId: "power-header",
  });
  pushPin({
    pinId: "pwr-3v3",
    pinName: "3V3",
    pinType: "power",
    role: "power-output",
    direction: "output",
    supportedVoltage: { nominalV: 3.3 },
    currentLimits: { maxContinuousA: 0.05 },
    signalTypes: [],
    isPower: true,
    connectorId: "power-header",
  });
  pushPin({
    pinId: "pwr-5v",
    pinName: "5V",
    pinType: "power",
    role: "power-output",
    direction: "output",
    supportedVoltage: { nominalV: 5 },
    currentLimits: { maxContinuousA: 0.5, peakOrStallA: 0.8 },
    signalTypes: [],
    isPower: true,
    connectorId: "power-header",
  });
  pushPin({
    pinId: "gnd-1",
    pinName: "GND1",
    pinType: "ground",
    role: "ground",
    direction: "bidirectional",
    signalTypes: [],
    isGround: true,
    connectorId: "power-header",
  });
  pushPin({
    pinId: "gnd-2",
    pinName: "GND2",
    pinType: "ground",
    role: "ground",
    direction: "bidirectional",
    signalTypes: [],
    isGround: true,
    connectorId: "power-header",
  });
  pushPin({
    pinId: "pwr-vin",
    pinName: "VIN",
    pinType: "power",
    role: "power-input",
    direction: "input",
    supportedVoltage: { nominalV: 9, minV: 7, maxV: 12 },
    currentLimits: { maxContinuousA: 0.8 },
    signalTypes: [],
    isPower: true,
    connectorId: "power-header",
  });

  // Digital D0–D53
  for (let d = 0; d <= 53; d += 1) {
    const isPwm = MEGA_PWM_PINS.has(d);
    const special = MEGA_DIGITAL_SPECIALS[d];
    const baseSignals: ElectricalSignalType[] = special
      ? [...special]
      : ["digital"];
    if (isPwm && !baseSignals.includes("pwm")) {
      baseSignals.push("pwm");
    }
    const connectorId =
      d <= 13
        ? "pwm-top"
        : d <= 21
          ? "comm-header"
          : "digital-dual-row";

    pushPin({
      pinId: `gpio-d${d}`,
      pinName: `D${d}${MEGA_DIGITAL_SUFFIX[d] ?? ""}`,
      pinType: "signal",
      role: "signal-bidirectional",
      direction: "bidirectional",
      supportedVoltage: { nominalV: 5, logicLevelV: 5 },
      currentLimits: { maxContinuousA: 0.02, peakOrStallA: 0.04 },
      signalTypes: baseSignals,
      digitalCapable: true,
      pwmCapable: isPwm,
      connectorId,
    });
  }

  // Analog Inputs A0–A15
  for (let a = 0; a <= 15; a += 1) {
    pushPin({
      pinId: `analog-a${a}`,
      pinName: `A${a}`,
      pinType: "signal",
      role: "signal-bidirectional",
      direction: "bidirectional",
      supportedVoltage: { nominalV: 5, logicLevelV: 5 },
      currentLimits: { maxContinuousA: 0.02, peakOrStallA: 0.04 },
      signalTypes: ["analog", "digital"],
      digitalCapable: true,
      analogCapable: true,
      connectorId: a <= 7 ? "analog-low" : "analog-high",
    });
  }

  return pins;
}

/**
 * Isolated first pilot component project: Arduino Mega 2560 Rev3.
 * Uses canonical datasheet mechanical/electrical specifications without coupling
 * any generic editor code to Arduino Mega.
 */
export function createArduinoMega2560Project(options?: {
  readonly projectId?: string;
  readonly nowIso?: string;
}): ComponentProjectDocument {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const projectId = options?.projectId ?? "pilot-arduino-mega-2560";
  const datasheetUrl =
    "https://docs.arduino.cc/resources/datasheets/A000067-datasheet.pdf";

  return {
    schemaVersion: PROJECT_DOCUMENT_VERSION,
    projectId,
    createdAt: nowIso,
    updatedAt: nowIso,
    templateCategory: "controllers",
    identity: {
      id: "arduino-mega-2560",
      version: "1.0.0",
      legacyIds: ["elec-arduino-mega-2560"],
      name: "Arduino Mega 2560 Rev3",
      category: "controllers",
      subcategory: "microcontrollers",
      description:
        "ATmega2560 5V microcontroller board (54 digital I/O, 15 PWM, 16 analog inputs, 4 UARTs, VIN 7-12V).",
      datasheetUrl,
      tags: ["avr", "5v", "microcontroller", "atmega2560", "pilot"],
      provenance: {
        method: "datasheet",
        verified: true,
        source: datasheetUrl,
        notes:
          "Official Arduino Mega 2560 Rev3 specs: 101.52mm x 53.3mm PCB, 6x M3 mounting holes, 5V logic, 7-12V recommended VIN (6-20V absolute limit).",
      },
      assumptions: [
        "Total combined 5V rail continuous draw limited to ~500mA via USB polyfuse and ~800mA thermal ceiling on NCP1117 regulator.",
        "Each ATmega2560 GPIO pin rated 20mA recommended / 40mA absolute max.",
      ],
    },
    specifications: {
      dimensions: { ...MEGA_DIMENSIONS },
      massKg: 0.037,
      geometry: {
        shape: "box",
        length: MEGA_DIMENSIONS.length,
        width: MEGA_DIMENSIONS.width,
        height: MEGA_DIMENSIONS.height,
      },
      nominalVoltageV: 5,
      minVoltageV: 4.75,
      maxVoltageV: 12,
      maxContinuousCurrentA: 0.5,
      peakCurrentA: 0.8,
      connectors: ARDUINO_MEGA_CONNECTORS,
      pins: buildArduinoMegaPins(),
      mountingHoles: ARDUINO_MEGA_MOUNTING_HOLES,
      controllerProfile: {
        controllerType: "AVR 8-bit RISC",
        processor: "ATmega2560",
        clockMHz: 16,
        operatingVoltage: "5V",
        digitalPins: 54,
        pwmChannels: 15,
        analogInputs: 16,
        boardVariant: "arduino-mega-2560",
        workshopElectrical: {
          nominalVoltageV: 5,
          minVoltageV: 4.75,
          maxVoltageV: 12,
          continuousCurrentA: 0.5,
          peakCurrentA: 0.8,
        },
      },
    },
    model: {
      modelKind: "procedural",
      primaryColor: "#00878f",
      primitives: [
        {
          nodeId: "mega-pcb",
          label: "Mega 2560 PCB",
          shape: "rounded-box",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          dimensions: [MEGA_DIMENSIONS.length, MEGA_DIMENSIONS.height, MEGA_DIMENSIONS.width],
          color: "#00878f",
          metalness: 0.15,
          roughness: 0.55,
        },
      ],
      meshUnit: "mm",
      meshTransform: {
        position: [0, 0, 0],
        rotationDeg: [0, 0, 0],
        scale: [1, 1, 1],
      },
      assets: [],
    },
    logic: {
      config: { kind: "controller" },
      simulationSupported: true,
      electricalSupported: true,
      notes: "Pilot controller bound to controller runtime contract.",
    },
    validation: {
      lastValidatedAt: null,
      errorCount: 0,
      warningCount: 0,
    },
  };
}
