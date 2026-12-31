import { Euler, Quaternion, Vector3 } from "three";
import { hardwareRegistry } from "../../../hardware";
import { getPartBoxExtents } from "../../robot-builder/logic/geometryAdapters";
import type { RobotPart } from "../../robot-builder/types/robot.types";

export type ConnectorPlugKind =
  | "xt60"
  | "jst-xh"
  | "jst-sh"
  | "dupont"
  | "jr-3pin"
  | "ferrule"
  | "solder-pad"
  | "bullet-35"
  | "rf-ufl"
  | "usb"
  | "bare-lead";

export type Vec3 = readonly [number, number, number];

export interface ConnectorAnchor {
  readonly plugKind: ConnectorPlugKind;
  readonly exitNormal: Vec3;
  readonly resolveLocalPosition: (
    size: Vec3,
    pinId?: string
  ) => Vec3;
  readonly pinPitchAxis?: "x" | "y" | "z";
  readonly pinPitchRatio?: number;
  readonly pinCount?: number;
}

export interface ResolvedWorldConnectorAnchor {
  readonly position: Vec3;
  readonly exitNormal: Vec3;
  readonly plugKind: ConnectorPlugKind;
  readonly matchedModuleId: string | null;
  readonly usedFallback: boolean;
}

type ModuleAnchorMap = Readonly<Record<string, ConnectorAnchor>>;

function staticPos(
  fx: number,
  fy: number,
  fz: number
): ConnectorAnchor["resolveLocalPosition"] {
  return (size) => [size[0] * fx, size[1] * fy, size[2] * fz];
}

function pinPitchPos(
  base: Vec3,
  pinIds: readonly string[],
  axis: "x" | "y" | "z",
  pitchRatio: number
): ConnectorAnchor["resolveLocalPosition"] {
  return (size, pinId) => {
    const out: [number, number, number] = [
      size[0] * base[0],
      size[1] * base[1],
      size[2] * base[2],
    ];
    if (pinId) {
      const idx = pinIds.indexOf(pinId);
      if (idx >= 0) {
        const offset = (idx - (pinIds.length - 1) * 0.5) * pitchRatio;
        const axisIdx = axis === "x" ? 0 : axis === "y" ? 1 : 2;
        out[axisIdx] += size[axisIdx] * offset;
      }
    }
    return out;
  };
}

const LIPO_ANCHORS: ModuleAnchorMap = {
  "bat-power-out": {
    plugKind: "xt60",
    exitNormal: [-1, 0, 0],
    resolveLocalPosition: staticPos(-0.56, 0.05, 0),
    pinCount: 2,
  },
  "bat-gnd": {
    plugKind: "xt60",
    exitNormal: [-1, 0, 0],
    resolveLocalPosition: staticPos(-0.56, 0.05, 0.06),
    pinCount: 1,
  },
  "bat-balance": {
    plugKind: "jst-xh",
    exitNormal: [-1, 0, 0],
    resolveLocalPosition: staticPos(-0.52, -0.08, -0.18),
    pinCount: 4,
  },
};

const REGULATOR_ANCHORS = (prefix: string): ModuleAnchorMap => ({
  [`${prefix}-pwr-in`]: {
    plugKind: "ferrule",
    exitNormal: [-1, 0, 0],
    resolveLocalPosition: staticPos(-0.48, 0.18, -0.18),
  },
  [`${prefix}-pwr-out`]: {
    plugKind: "ferrule",
    exitNormal: [1, 0, 0],
    resolveLocalPosition: staticPos(0.48, 0.18, -0.18),
  },
  [`${prefix}-gnd`]: {
    plugKind: "ferrule",
    exitNormal: [-1, 0, 0],
    resolveLocalPosition: staticPos(-0.48, 0.18, 0.2),
  },
});

/**
 * Canonical local 3D connector-anchor registry keyed by primary hardware module ID.
 * Coordinates match rendered geometry formulas inside each module's `Component.graphics.tsx`
 * in local [X=length, Y=height, Z=width] space.
 */
export const MODULE_CONNECTOR_ANCHORS: Readonly<Record<string, ModuleAnchorMap>> = {
  // Power & Batteries
  "standard-lipo": LIPO_ANCHORS,
  "compact-lipo": LIPO_ANCHORS,
  "heavy-duty-lipo": LIPO_ANCHORS,
  "lipo-4s-1500mah-100c": LIPO_ANCHORS,
  "lipo-6s-1300mah-100c": LIPO_ANCHORS,

  "elec-pdb-xt60": {
    "pdb-pwr-in": {
      plugKind: "xt60",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.5, 0.15, 0),
    },
    "pdb-bus-out": {
      plugKind: "solder-pad",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [0.344, 0.5, -0.22],
        ["pdb-vout-1", "pdb-vout-2"],
        "z",
        0.22
      ),
      pinPitchAxis: "z",
      pinPitchRatio: 0.22,
      pinCount: 2,
    },
    "pdb-gnd": {
      plugKind: "solder-pad",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [0.344, 0.5, 0.22],
        ["pdb-gnd-pin", "pdb-gnd-a", "pdb-gnd-b"],
        "z",
        0.16
      ),
      pinPitchAxis: "z",
      pinPitchRatio: 0.16,
      pinCount: 3,
    },
  },

  "elec-power-switch": {
    "sw-in": {
      plugKind: "ferrule",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.48, -0.1, -0.18),
    },
    "sw-out": {
      plugKind: "ferrule",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.48, -0.1, -0.18),
    },
  },

  "elec-inline-fuse-20a": {
    "fuse-in": {
      plugKind: "bare-lead",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.52, 0, 0),
    },
    "fuse-out": {
      plugKind: "bare-lead",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.52, 0, 0),
    },
  },

  "elec-buck-5v": REGULATOR_ANCHORS("elec-buck-5v"),

  "elec-boost-12v": {
    "elec-boost-12v-pwr-in": {
      plugKind: "solder-pad",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.425, 0.5, 0.283),
    },
    "elec-boost-12v-pwr-out": {
      plugKind: "solder-pad",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(0.425, 0.5, 0.283),
    },
    "elec-boost-12v-gnd": {
      plugKind: "solder-pad",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.425, 0.5, -0.283),
    },
  },

  "elec-reg-7805": REGULATOR_ANCHORS("elec-reg-7805"),

  "elec-passive-pullup": {
    "pu-bus-io": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [0, 0.5, 0],
        ["pu-sda", "pu-scl"],
        "x",
        0.24
      ),
      pinPitchAxis: "x",
      pinPitchRatio: 0.24,
      pinCount: 2,
    },
  },

  "elec-xt60-adapter": {
    "xta-in": {
      plugKind: "xt60",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.5, 0, 0),
    },
    "xta-out": {
      plugKind: "ferrule",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.5, 0, -0.18),
    },
    "xta-gnd": {
      plugKind: "ferrule",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.5, 0, 0.2),
    },
  },

  // Phase 3 Breadboards, Terminal Block & Jumper Harness
  "elec-breadboard-170": {
    "bb170-pwr-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.36, 0.5, -0.26),
    },
    "bb170-pwr-out": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [0.08, 0.5, -0.26],
        ["bb170-bus-out-1", "bb170-bus-out-2"],
        "x",
        0.16
      ),
      pinPitchAxis: "x",
      pinPitchRatio: 0.16,
      pinCount: 2,
    },
    "bb170-gnd": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [0, 0.5, 0.26],
        ["bb170-gnd-1", "bb170-gnd-2"],
        "x",
        0.22
      ),
      pinPitchAxis: "x",
      pinPitchRatio: 0.22,
      pinCount: 2,
    },
  },

  "elec-breadboard-400": {
    "bb400-pwr-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.34, 0.5, -0.42),
    },
    "bb400-pwr-out": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [0.18, 0.5, -0.42],
        ["bb400-rail-out-1", "bb400-rail-out-2"],
        "x",
        0.16
      ),
      pinPitchAxis: "x",
      pinPitchRatio: 0.16,
      pinCount: 2,
    },
    "bb400-gnd": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [0, 0.5, 0.42],
        ["bb400-gnd-1", "bb400-gnd-2"],
        "x",
        0.34
      ),
      pinPitchAxis: "x",
      pinPitchRatio: 0.34,
      pinCount: 2,
    },
  },

  "elec-terminal-block": {
    "tb-pwr-in": {
      plugKind: "ferrule",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.285, 0.44, 0),
    },
    "tb-pwr-out": {
      plugKind: "ferrule",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [0.095, 0.44, 0],
        ["tb-vout-1", "tb-vout-2"],
        "x",
        0.19
      ),
      pinPitchAxis: "x",
      pinPitchRatio: 0.19,
      pinCount: 2,
    },
    "tb-gnd-bus": {
      plugKind: "ferrule",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [0, 0.44, 0.18],
        ["tb-g1", "tb-g2", "tb-g3", "tb-g4"],
        "x",
        0.19
      ),
      pinPitchAxis: "x",
      pinPitchRatio: 0.19,
      pinCount: 4,
    },
  },

  "elec-jumper-wires": {
    "jmp-in": {
      plugKind: "dupont",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.5, -0.1, 0),
    },
    "jmp-out": {
      plugKind: "dupont",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.5, -0.1, 0),
    },
  },

  // Motor Drivers & ESCs
  "elec-l298n-hbridge": {
    "l298n-vm-in": {
      plugKind: "ferrule",
      exitNormal: [0, 0, 1],
      resolveLocalPosition: staticPos(-0.28, 0.05, 0.48),
    },
    "l298n-gnd": {
      plugKind: "ferrule",
      exitNormal: [0, 0, 1],
      resolveLocalPosition: staticPos(-0.16, 0.05, 0.48),
    },
    "l298n-logic-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [0.2, 0.35, 0.4],
        ["l298n-ena", "l298n-in1", "l298n-in2"],
        "x",
        0.06
      ),
      pinPitchAxis: "x",
      pinPitchRatio: 0.06,
      pinCount: 3,
    },
    "l298n-motor-out": {
      plugKind: "ferrule",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.48, 0.05, 0.04),
    },
  },

  "elec-bts7960-driver": {
    "bts7960-vm-in": {
      plugKind: "ferrule",
      exitNormal: [0, 0, 1],
      resolveLocalPosition: staticPos(-0.22, 0.1, 0.48),
    },
    "bts7960-gnd": {
      plugKind: "ferrule",
      exitNormal: [0, 0, 1],
      resolveLocalPosition: staticPos(-0.08, 0.1, 0.48),
    },
    "bts7960-ctrl-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [0.22, 0.36, 0.36],
        ["bts7960-rpwm", "bts7960-lpwm"],
        "x",
        0.06
      ),
      pinPitchAxis: "x",
      pinPitchRatio: 0.06,
      pinCount: 2,
    },
    "bts7960-motor-out": {
      plugKind: "ferrule",
      exitNormal: [0, 0, 1],
      resolveLocalPosition: staticPos(0.18, 0.1, 0.48),
    },
  },

  "elec-tb6612-dual-dc": {
    "tb6612-vm-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.34, 0.48, -0.35),
    },
    "tb6612-gnd": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.22, 0.48, -0.35),
    },
    "tb6612-ctrl-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(0.12, 0.48, 0.35),
    },
    "tb6612-motor-out": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(0.28, 0.48, -0.35),
    },
  },

  "elec-pca9685-servo-ctrl": {
    "pca-vcc-in": {
      plugKind: "dupont",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.46, 0.25, -0.18),
    },
    "pca-i2c-in": {
      plugKind: "dupont",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.46, 0.25, 0.1),
    },
    "pca-vplus-in": {
      plugKind: "ferrule",
      exitNormal: [0, 0, -1],
      resolveLocalPosition: staticPos(-0.18, 0.22, -0.48),
    },
    "pca-gnd": {
      plugKind: "ferrule",
      exitNormal: [0, 0, -1],
      resolveLocalPosition: staticPos(0.02, 0.22, -0.48),
    },
    "pca-pwm-out": {
      plugKind: "jr-3pin",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(0.26, 0.46, 0.12),
      pinCount: 3,
    },
  },

  "elec-esc-brushed-30a": {
    "esc-bat-in": {
      plugKind: "xt60",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.56, 0, -0.1),
    },
    "esc-motor-out": {
      plugKind: "bare-lead",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.56, 0, 0),
    },
    "esc-pwm-in": {
      plugKind: "jr-3pin",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.54, 0, 0.24),
    },
    "esc-bec-out": {
      plugKind: "jr-3pin",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.54, 0.08, 0.24),
    },
    "esc-gnd": {
      plugKind: "bare-lead",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.56, -0.08, -0.1),
    },
  },

  "elec-esc-brushless-30a": {
    "bl-esc-bat-in": {
      plugKind: "xt60",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.5, -0.06, -0.22),
    },
    "bl-esc-motor-out": {
      plugKind: "bullet-35",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: pinPitchPos(
        [0.5, -0.06, 0.05],
        ["bl-esc-out-u", "bl-esc-out-v", "bl-esc-out-w"],
        "z",
        0.23
      ),
      pinPitchAxis: "z",
      pinPitchRatio: 0.23,
      pinCount: 3,
    },
    "bl-esc-pwm-in": {
      plugKind: "jr-3pin",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.5, -0.18, 0.36),
    },
    "bl-esc-bec-out": {
      plugKind: "jr-3pin",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.5, -0.12, 0.36),
    },
    "bl-esc-gnd": {
      plugKind: "bare-lead",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.5, -0.06, 0.22),
    },
  },

  // Controllers
  "arduino-uno": {
    "ctrl-power-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.08, 0.45, 0.43),
    },
    "ctrl-logic-vcc": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.02, 0.45, 0.43),
    },
    "ctrl-gnd": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(0.06, 0.45, 0.43),
    },
    "ctrl-gpio-signals": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(0.14, 0.45, -0.43),
    },
    "mcu-vin-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.08, 0.45, 0.43),
    },
  },

  "esp32-devkit": {
    "ctrl-power-in": {
      plugKind: "dupont",
      exitNormal: [0, -1, 0],
      resolveLocalPosition: staticPos(-0.28, -0.35, 0.415),
    },
    "ctrl-logic-vcc": {
      plugKind: "dupont",
      exitNormal: [0, -1, 0],
      resolveLocalPosition: staticPos(-0.2, -0.35, -0.415),
    },
    "ctrl-gnd": {
      plugKind: "dupont",
      exitNormal: [0, -1, 0],
      resolveLocalPosition: staticPos(-0.1, -0.35, 0.415),
    },
    "ctrl-gpio-signals": {
      plugKind: "dupont",
      exitNormal: [0, -1, 0],
      resolveLocalPosition: staticPos(0.15, -0.35, -0.415),
    },
    "mcu-vin-in": {
      plugKind: "dupont",
      exitNormal: [0, -1, 0],
      resolveLocalPosition: staticPos(-0.28, -0.35, 0.415),
    },
  },

  "arduino-nano": {
    "ctrl-power-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.26, 0.4, 0.4233),
    },
    "ctrl-logic-vcc": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.14, 0.4, 0.4233),
    },
    "ctrl-gnd": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.02, 0.4, 0.4233),
    },
    "ctrl-gpio-signals": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(0.16, 0.4, -0.4233),
    },
    "mcu-vin-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.26, 0.4, 0.4233),
    },
  },

  "stm32-nucleo": {
    "ctrl-power-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.14, 0.45, 0.33),
    },
    "ctrl-logic-vcc": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.06, 0.45, 0.33),
    },
    "ctrl-gnd": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(0.04, 0.45, 0.33),
    },
    "ctrl-gpio-signals": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(0.14, 0.45, -0.33),
    },
    "mcu-vin-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.14, 0.45, 0.33),
    },
  },

  // Sensors & Actuators
  "ultrasonic-hc-sr04": {
    "elec-hcsr04-ultrasonic-pwr-in": {
      plugKind: "dupont",
      exitNormal: [0, -1, 0],
      resolveLocalPosition: staticPos(0, -0.415, 0.085),
    },
    "elec-hcsr04-ultrasonic-sig-out": {
      plugKind: "dupont",
      exitNormal: [0, -1, 0],
      resolveLocalPosition: staticPos(0, -0.415, 0),
    },
    "elec-hcsr04-ultrasonic-gnd": {
      plugKind: "dupont",
      exitNormal: [0, -1, 0],
      resolveLocalPosition: staticPos(0, -0.415, -0.085),
    },
  },

  "standard-dc": {
    "motor-drive-input": {
      plugKind: "bare-lead",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.54, 0.16, 0),
    },
    "motor-gnd": {
      plugKind: "bare-lead",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.54, -0.16, 0),
    },
  },

  "elec-servo-actuator": {
    "servo-pwr-in": {
      plugKind: "jr-3pin",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.52, -0.18, 0),
    },
    "servo-pwm-in": {
      plugKind: "jr-3pin",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.52, -0.18, 0.08),
    },
    "servo-gnd": {
      plugKind: "jr-3pin",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.52, -0.18, -0.08),
    },
  },

  // Phase 2 Drone Hardware — exits along local +Y so under Quad-X rotation [0, armRotationY, +PI/2]
  // leads point straight INWARD along the arm toward the ESC / center plate.
  "brushless-2212-outrunner": {
    "bl-motor-drive-input": {
      plugKind: "bullet-35",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [-0.31, 0.62, 0],
        ["pin-bl-phase-u", "pin-bl-phase-v", "pin-bl-phase-w"],
        "z",
        0.22
      ),
      pinPitchAxis: "z",
      pinPitchRatio: 0.22,
      pinCount: 3,
    },
  },

  "brushless-2205-2300kv": {
    "bl-motor-drive-input": {
      plugKind: "bullet-35",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: pinPitchPos(
        [-0.31, 0.62, 0],
        ["pin-bl-phase-u", "pin-bl-phase-v", "pin-bl-phase-w"],
        "z",
        0.22
      ),
      pinPitchAxis: "z",
      pinPitchRatio: 0.22,
      pinCount: 3,
    },
  },

  "fpv-camera-micro": {
    "fpv-cam-pwr-in": { plugKind: "jst-sh", exitNormal: [-1, 0, 0], resolveLocalPosition: staticPos(-0.48, -0.22, -0.2) },
    "fpv-cam-gnd": { plugKind: "jst-sh", exitNormal: [-1, 0, 0], resolveLocalPosition: staticPos(-0.48, -0.22, 0) },
    "fpv-cam-vid-out": { plugKind: "jst-sh", exitNormal: [-1, 0, 0], resolveLocalPosition: staticPos(-0.48, -0.22, 0.2) },
  },

  "vtx-58ghz-smart": {
    "vtx-pwr-in": { plugKind: "solder-pad", exitNormal: [1, 0, 0], resolveLocalPosition: staticPos(0.45, 0.2, -0.3) },
    "vtx-gnd": { plugKind: "solder-pad", exitNormal: [1, 0, 0], resolveLocalPosition: staticPos(0.45, 0.2, -0.1) },
    "vtx-vid-in": { plugKind: "solder-pad", exitNormal: [1, 0, 0], resolveLocalPosition: staticPos(0.45, 0.2, 0.1) },
    "vtx-smartaudio": { plugKind: "solder-pad", exitNormal: [1, 0, 0], resolveLocalPosition: staticPos(0.45, 0.2, 0.3) },
  },

  "buzzer-piezo-5v": {
    "buz-pwr-in": { plugKind: "dupont", exitNormal: [0, -1, 0], resolveLocalPosition: staticPos(-0.2, -0.45, 0) },
    "buz-gnd": { plugKind: "dupont", exitNormal: [0, -1, 0], resolveLocalPosition: staticPos(0.2, -0.45, 0) },
    "buz-sig-in": { plugKind: "dupont", exitNormal: [0, -1, 0], resolveLocalPosition: staticPos(0, -0.45, 0.2) },
  },

  "cap-low-esr-1000uf": {
    "cap-pos": { plugKind: "solder-pad", exitNormal: [-1, 0, 0], resolveLocalPosition: staticPos(-0.62, 0, -0.18) },
    "cap-gnd": { plugKind: "solder-pad", exitNormal: [-1, 0, 0], resolveLocalPosition: staticPos(-0.62, 0, 0.18) },
  },

  "fc-f405-stack": {
    "fc-vbat-in": {
      plugKind: "jst-sh",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.42, 0.18, -0.1),
    },
    "fc-esc-sh": {
      plugKind: "jst-sh",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.42, 0.18, 0.04),
    },
    "fc-gnd": {
      plugKind: "jst-sh",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.42, 0.18, 0.14),
    },
    "fc-bec-5v": {
      plugKind: "solder-pad",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.18, 0.28, -0.34),
    },
    "fc-bec-9v": {
      plugKind: "solder-pad",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.08, 0.28, -0.34),
    },
    "fc-uart-rx": {
      plugKind: "solder-pad",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.14, 0.28, 0.34),
    },
    "fc-gps-i2c": {
      plugKind: "solder-pad",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(0.14, 0.28, 0.34),
    },
  },

  "esc-4in1-35a": {
    "esc4-bat-in": {
      plugKind: "xt60",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.52, 0.12, 0),
    },
    "esc4-gnd": {
      plugKind: "xt60",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: staticPos(-0.52, 0.02, 0.08),
    },
    "esc4-sig-in": {
      plugKind: "jst-sh",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.44, 0.22, 0),
    },
    "esc4-m1-out": {
      plugKind: "bullet-35",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: pinPitchPos([-0.42, 0.2, 0.36], ["esc4-m1-u", "esc4-m1-v", "esc4-m1-w"], "z", 0.08),
      pinPitchAxis: "z",
      pinPitchRatio: 0.08,
      pinCount: 3,
    },
    "esc4-m2-out": {
      plugKind: "bullet-35",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: pinPitchPos([0.42, 0.2, 0.36], ["esc4-m2-u", "esc4-m2-v", "esc4-m2-w"], "z", 0.08),
      pinPitchAxis: "z",
      pinPitchRatio: 0.08,
      pinCount: 3,
    },
    "esc4-m3-out": {
      plugKind: "bullet-35",
      exitNormal: [-1, 0, 0],
      resolveLocalPosition: pinPitchPos([-0.42, 0.2, -0.36], ["esc4-m3-u", "esc4-m3-v", "esc4-m3-w"], "z", 0.08),
      pinPitchAxis: "z",
      pinPitchRatio: 0.08,
      pinCount: 3,
    },
    "esc4-m4-out": {
      plugKind: "bullet-35",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: pinPitchPos([0.42, 0.2, -0.36], ["esc4-m4-u", "esc4-m4-v", "esc4-m4-w"], "z", 0.08),
      pinPitchAxis: "z",
      pinPitchRatio: 0.08,
      pinCount: 3,
    },
  },

  "rc-rx-elrs-24g": {
    "rx-pwr-in": {
      plugKind: "dupont",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.5, 0.1, -0.2),
    },
    "rx-uart-out": {
      plugKind: "dupont",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.5, 0.1, 0.05),
    },
    "rx-gnd": {
      plugKind: "dupont",
      exitNormal: [1, 0, 0],
      resolveLocalPosition: staticPos(0.5, 0.1, 0.25),
    },
  },

  "baro-bmp280": {
    "baro-bmp280-pwr-in": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.28, 0.35, -0.25),
    },
    "baro-bmp280-sig-out": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(0.18, 0.35, -0.25),
    },
    "baro-bmp280-gnd": {
      plugKind: "dupont",
      exitNormal: [0, 1, 0],
      resolveLocalPosition: staticPos(-0.08, 0.35, -0.25),
    },
  },

  "gps-m8n-mast": {
    "gps-pwr-in": {
      plugKind: "jst-sh",
      exitNormal: [0, -1, 0],
      resolveLocalPosition: staticPos(0.1, -0.48, -0.1),
    },
    "gps-uart-i2c": {
      plugKind: "jst-sh",
      exitNormal: [0, -1, 0],
      resolveLocalPosition: staticPos(0.1, -0.48, 0.08),
    },
    "gps-gnd": {
      plugKind: "jst-sh",
      exitNormal: [0, -1, 0],
      resolveLocalPosition: staticPos(-0.1, -0.48, 0),
    },
  },
};

function resolveCanonicalModuleId(part: RobotPart): string | null {
  const mod = hardwareRegistry.resolveForPart(part);
  if (mod && MODULE_CONNECTOR_ANCHORS[mod.id]) {
    return mod.id;
  }
  const candidates = [
    part.electricalCatalogueId,
    part.motorDriverCatalogueId,
    part.powerModuleCatalogueId,
    part.communicationCatalogueId,
    part.batteryCatalogueId,
    part.controllerCatalogueId,
    part.motorCatalogueId,
    part.sensorCatalogueId,
    part.id,
  ];
  for (const id of candidates) {
    if (!id) continue;
    if (MODULE_CONNECTOR_ANCHORS[id]) return id;
    const resolved = hardwareRegistry.get(id);
    if (resolved && MODULE_CONNECTOR_ANCHORS[resolved.id]) {
      return resolved.id;
    }
  }
  return null;
}

function getEffectivePartSize(part: RobotPart): Vec3 {
  const [l, h, w] = getPartBoxExtents(part);
  return [
    Math.max(0.004, l),
    Math.max(0.004, h),
    Math.max(0.004, w),
  ];
}

function toWorldPointAndNormal(
  part: RobotPart,
  localPos: Vec3,
  localNormal: Vec3
): { position: Vec3; exitNormal: Vec3 } {
  const [rx, ry, rz] = part.rotation ?? [0, 0, 0];
  const q = new Quaternion().setFromEuler(new Euler(rx, ry, rz, "XYZ"));
  const worldPos = new Vector3(localPos[0], localPos[1], localPos[2])
    .applyQuaternion(q)
    .add(new Vector3(part.position[0], part.position[1], part.position[2]));
  const worldNorm = new Vector3(localNormal[0], localNormal[1], localNormal[2])
    .applyQuaternion(q)
    .normalize();
  return {
    position: [worldPos.x, worldPos.y, worldPos.z],
    exitNormal: [worldNorm.x, worldNorm.y, worldNorm.z],
  };
}

function resolveFaceEdgeFallback(
  part: RobotPart,
  matePart?: RobotPart
): ResolvedWorldConnectorAnchor {
  const size = getEffectivePartSize(part);
  const [rx, ry, rz] = part.rotation ?? [0, 0, 0];
  const q = new Quaternion().setFromEuler(new Euler(rx, ry, rz, "XYZ"));
  const invQ = q.clone().invert();

  let localDir = new Vector3(0, 1, 0);
  if (matePart) {
    const delta = new Vector3(
      matePart.position[0] - part.position[0],
      matePart.position[1] - part.position[1],
      matePart.position[2] - part.position[2]
    ).applyQuaternion(invQ);
    if (delta.lengthSq() > 1e-8) {
      const ax = Math.abs(delta.x);
      const ay = Math.abs(delta.y);
      const az = Math.abs(delta.z);
      if (ax >= ay && ax >= az) {
        localDir = new Vector3(Math.sign(delta.x) || 1, 0, 0);
      } else if (az >= ax && az >= ay) {
        localDir = new Vector3(0, 0, Math.sign(delta.z) || 1);
      } else {
        localDir = new Vector3(0, Math.sign(delta.y) || 1, 0);
      }
    }
  }

  const localPos: Vec3 = [
    localDir.x * size[0] * 0.5,
    localDir.y * size[1] * 0.5,
    localDir.z * size[2] * 0.5,
  ];
  const { position, exitNormal } = toWorldPointAndNormal(part, localPos, [
    localDir.x,
    localDir.y,
    localDir.z,
  ]);
  return {
    position,
    exitNormal,
    plugKind: "bare-lead",
    matchedModuleId: null,
    usedFallback: true,
  };
}

/**
 * Resolves the world-space 3D anchor position, exit normal, and mating plug kind
 * for a part's electrical interface/pin. Falls back deterministically to the face
 * edge oriented toward `matePart` for unmapped modules or interfaces.
 */
export function resolveWorldConnectorAnchor(
  part: RobotPart,
  interfaceId: string,
  pinId?: string,
  matePart?: RobotPart
): ResolvedWorldConnectorAnchor {
  const moduleId = resolveCanonicalModuleId(part);
  if (!moduleId) {
    return resolveFaceEdgeFallback(part, matePart);
  }
  const anchorMap = MODULE_CONNECTOR_ANCHORS[moduleId];
  let anchor = anchorMap?.[interfaceId];

  // Fallback matching for ground/power aliases when an interface name varies slightly
  if (!anchor && interfaceId.toLowerCase().includes("gnd")) {
    const gndKey = Object.keys(anchorMap).find((k) =>
      k.toLowerCase().includes("gnd")
    );
    if (gndKey) anchor = anchorMap[gndKey];
  }
  if (!anchor) {
    return resolveFaceEdgeFallback(part, matePart);
  }

  const size = getEffectivePartSize(part);
  const localPos = anchor.resolveLocalPosition(size, pinId);
  const { position, exitNormal } = toWorldPointAndNormal(
    part,
    localPos,
    anchor.exitNormal
  );
  return {
    position,
    exitNormal,
    plugKind: anchor.plugKind,
    matchedModuleId: moduleId,
    usedFallback: false,
  };
}
