import type {
  HubInterface,
  MountingInterface,
  ShaftInterface,
} from "./interfaces";
import type { FieldProvenanceMap, ProvenanceMeta } from "./provenance";

export type MotorTechnology =
  | "brushed-dc"
  | "brushless-dc-sensored"
  | "brushless-dc-sensorless"
  | "stepper"
  | "coreless"
  | "servo"
  | "solenoid";

/**
 * Electrical operating parameters for electric motors and actuators.
 * Stall, continuous, and no-load values are explicitly partitioned.
 */
export type MotorElectricalSpecs = {
  /** Nominal design voltage in canonical volts (V) */
  readonly nominalVoltageV?: number;
  /** Minimum operating voltage in volts (V) */
  readonly minVoltageV?: number;
  /** Maximum safe operating voltage in volts (V) */
  readonly maxVoltageV?: number;
  /** Current draw at no-load / free-running in Amperes (A) */
  readonly noLoadCurrentA?: number;
  /** Continuous rated operating current under nominal load in Amperes (A) */
  readonly ratedCurrentA?: number;
  /** Stall current / peak starting current at nominal voltage in Amperes (A) */
  readonly stallCurrentA?: number;
  /** Terminal phase-to-phase winding resistance in Ohms (Ω) */
  readonly terminalResistanceOhm?: number;
  readonly provenance?: ProvenanceMeta;
};

/**
 * Mechanical and rotational output parameters for electric motors, gearmotors,
 * servos, and linear actuators.
 */
export type MotorMechanicalSpecs = {
  /** Stall torque at the output shaft at nominal voltage in Newton-meters (N·m) */
  readonly stallTorqueNm?: number;
  /** Continuous rated operating torque at output shaft in Newton-meters (N·m) */
  readonly ratedTorqueNm?: number;
  /** No-load angular velocity at output shaft in revolutions per minute (RPM) */
  readonly noLoadSpeedRpm?: number;
  /** Rated operating speed under nominal load in revolutions per minute (RPM) */
  readonly ratedSpeedRpm?: number;
  /** Gearhead reduction ratio, output = motor / ratio (e.g. 20 for 20:1). Defaults to 1 for direct drive */
  readonly gearRatio?: number;
  /** Gearbox transmission efficiency (0.0 to 1.0, e.g. 0.85 for 85%) */
  readonly gearboxEfficiency?: number;
  /** Linear actuation stroke travel in canonical meters (for solenoids / linear actuators) */
  readonly linearStrokeM?: number;
  readonly provenance?: ProvenanceMeta;
};

/**
 * Complete engineering specification for a motor or auxiliary actuator component.
 */
export type MotorEngineeringSpec = {
  readonly category: "motor";
  readonly technology?: MotorTechnology;
  /** True for drivetrain traction motors; false for auxiliary servos, solenoids, or mechanism motors */
  readonly isDrivetrainMotor?: boolean;
  /** Linear actuation stroke travel in canonical meters when applicable */
  readonly linearStrokeM?: number;
  readonly electrical?: MotorElectricalSpecs;
  readonly mechanical?: MotorMechanicalSpecs;
  readonly shaft?: ShaftInterface;
  readonly mounting?: MountingInterface;
  readonly fieldProvenance?: FieldProvenanceMap;
  readonly generalProvenance?: ProvenanceMeta;
};

export type WheelTreadType =
  | "rubber"
  | "foam"
  | "polyurethane"
  | "pneumatic"
  | "omni-directional"
  | "mecanum"
  | "tread-belt"
  | "hard-plastic";

/**
 * Friction and contact characteristics of a wheel tire or tread.
 */
export type WheelTractionSpecs = {
  /** Static coefficient of friction against standard arena surface (e.g. steel/wood) */
  readonly staticFrictionCoeff?: number;
  /** Dynamic / kinetic coefficient of friction under slip conditions */
  readonly dynamicFrictionCoeff?: number;
  /** Maximum rated radial load in kilograms (kg) before de-beading or structural yield */
  readonly maxRadialLoadKg?: number;
  /** Tire durometer hardness rating, e.g. '40A', '60A' */
  readonly durometer?: string;
  readonly provenance?: ProvenanceMeta;
};

/**
 * Complete engineering specification for a wheel component.
 */
export type WheelEngineeringSpec = {
  readonly category: "wheel";
  readonly treadType?: WheelTreadType;
  /** Mechanical hub interface for coupling to motor/axle shaft */
  readonly hub?: HubInterface;
  readonly traction?: WheelTractionSpecs;
  readonly fieldProvenance?: FieldProvenanceMap;
  readonly generalProvenance?: ProvenanceMeta;
};
