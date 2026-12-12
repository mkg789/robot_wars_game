import type { MountingInterface } from "./interfaces";
import type { FieldProvenanceMap, ProvenanceMeta } from "./provenance";

export type ControllerCategory =
  | "microcontroller-board"
  | "single-board-computer"
  | "motor-driver-esc"
  | "radio-receiver"
  | "power-distribution-board";

export type CommunicationProtocol =
  | "uart"
  | "spi"
  | "i2c"
  | "can"
  | "pwm"
  | "ppm"
  | "sbus"
  | "usb"
  | "wifi"
  | "bluetooth";

/**
 * Electrical power requirements and rail specifications for a controller board.
 */
export type ControllerElectricalSpecs = {
  /** Operating logic voltage level in volts (V) */
  readonly logicLevelV?: 3.3 | 5.0 | 12.0;
  /** Acceptable input supply voltage range in volts (V) */
  readonly inputVoltageRangeV?: {
    readonly minV: number;
    readonly maxV: number;
  };
  /** Idle operating current draw in Amperes (A) */
  readonly idleCurrentA?: number;
  /** Maximum total current capacity of the onboard regulated logic rail in Amperes (A) */
  readonly maxLogicRailCurrentA?: number;
  readonly provenance?: ProvenanceMeta;
};

/**
 * Hardware I/O pin counts and protocol capabilities.
 */
export type ControllerInterfacesSpecs = {
  readonly digitalIoPins?: number;
  readonly pwmOutputs?: number;
  readonly analogInputs?: number;
  readonly supportedProtocols?: readonly CommunicationProtocol[];
  readonly motorChannels?: number;
  readonly peakMotorCurrentPerChannelA?: number;
};

/**
 * Complete engineering specification for a microcontroller, computer, or controller board.
 */
export type ControllerEngineeringSpec = {
  readonly category: "controller";
  readonly controllerType?: ControllerCategory;
  readonly processorArchitecture?: string;
  readonly clockSpeedHz?: number;
  readonly electrical?: ControllerElectricalSpecs;
  readonly interfaces?: ControllerInterfacesSpecs;
  readonly mounting?: MountingInterface;
  readonly fieldProvenance?: FieldProvenanceMap;
  readonly generalProvenance?: ProvenanceMeta;
};

/**
 * Complete engineering specification for a motor driver, H-bridge, ESC, or servo controller.
 */
export type MotorDriverEngineeringSpec = {
  readonly category: "motor-driver";
  readonly driverTopology?: string;
  readonly channelCount?: number;
  readonly electrical?: {
    readonly maxSupplyVoltageV?: number;
    readonly minSupplyVoltageV?: number;
    readonly logicControlVoltageV?: number;
    readonly continuousCurrentPerChannelA?: number;
    readonly peakCurrentPerChannelA?: number;
    readonly provenance?: ProvenanceMeta;
  };
  readonly supportedProtocols?: readonly CommunicationProtocol[];
  readonly mounting?: MountingInterface;
  readonly fieldProvenance?: FieldProvenanceMap;
  readonly generalProvenance?: ProvenanceMeta;
};

/**
 * Complete engineering specification for a bus adapter, harness, pull-up, or transceiver module.
 */
export type CommunicationModuleEngineeringSpec = {
  readonly category: "communication-module";
  readonly connectivityKind?: string;
  readonly protocol?: string;
  readonly dataRateKbps?: number;
  readonly frequencyBand?: string;
  readonly electrical?: {
    readonly logicVoltageV?: number;
    readonly maxVoltageV?: number;
    readonly maxCurrentA?: number;
    readonly provenance?: ProvenanceMeta;
  };
  readonly mounting?: MountingInterface;
  readonly fieldProvenance?: FieldProvenanceMap;
  readonly generalProvenance?: ProvenanceMeta;
};
