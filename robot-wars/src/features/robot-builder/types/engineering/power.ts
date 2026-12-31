import type { MountingInterface } from "./interfaces";
import type { FieldProvenanceMap, ProvenanceMeta } from "./provenance";

export type BatteryChemistryType =
  | "lipo"
  | "lifepo4"
  | "li-ion"
  | "nimh"
  | "nicd"
  | "lead-acid";

export type BatteryConnectorType =
  | "xt30"
  | "xt60"
  | "xt90"
  | "deans-t"
  | "ec3"
  | "ec5"
  | "jst-rcy"
  | "screw-terminal"
  | "direct-solder";

/**
 * Electrical discharge and capacity specifications for battery packs.
 */
export type BatteryElectricalSpecs = {
  /** Nominal pack voltage in canonical volts (V) */
  readonly nominalVoltageV?: number;
  /** Maximum safe fully charged voltage in volts (V) */
  readonly fullyChargedVoltageV?: number;
  /** Recommended minimum cutoff / discharge floor voltage in volts (V) */
  readonly cutoffVoltageV?: number;
  /** Stored electrical charge capacity in milliampere-hours (mAh) */
  readonly capacityMah?: number;
  /** Continuous discharge C-rating (discharge Amps = capacityAh * continuousDischargeC) */
  readonly continuousDischargeC?: number;
  /** Burst / peak discharge C-rating (e.g. for 10-second burst discharges) */
  readonly burstDischargeC?: number;
  /** Total internal resistance of the pack in Ohms (Ω) */
  readonly internalResistanceOhm?: number;
  readonly provenance?: ProvenanceMeta;
};

/**
 * Complete engineering specification for a battery power source.
 */
export type BatteryEngineeringSpec = {
  readonly category: "battery";
  readonly chemistry?: BatteryChemistryType;
  /** Number of series cells (e.g. 3 for 3S 11.1V LiPo pack) */
  readonly cellCountS?: number;
  /** Number of parallel cells (defaults to 1 for 1P) */
  readonly parallelCountP?: number;
  readonly electrical?: BatteryElectricalSpecs;
  readonly connector?: {
    readonly type: BatteryConnectorType;
    readonly ratedCurrentA?: number;
  };
  readonly fieldProvenance?: FieldProvenanceMap;
  readonly generalProvenance?: ProvenanceMeta;
};

export type PowerModuleRole =
  | "pdb"
  | "buck"
  | "boost"
  | "linear"
  | "switch"
  | "fuse"
  | "capacitor";

export type PowerModuleElectricalSpecs = {
  readonly inputVoltageRangeV?: {
    readonly minV: number;
    readonly maxV: number;
  };
  readonly outputVoltageRangeV?: {
    readonly minV: number;
    readonly maxV: number;
  };
  readonly nominalOutputVoltageV?: number;
  readonly continuousCurrentA?: number;
  readonly peakCurrentA?: number;
  readonly efficiency?: number;
  readonly channelCount?: number;
  readonly provenance?: ProvenanceMeta;
};

/**
 * Complete engineering specification for a regulator, PDB, power switch, or fuse module.
 */
export type PowerModuleEngineeringSpec = {
  readonly category: "power-module";
  readonly powerRole?: PowerModuleRole;
  readonly electrical?: PowerModuleElectricalSpecs;
  readonly mounting?: MountingInterface;
  readonly fieldProvenance?: FieldProvenanceMap;
  readonly generalProvenance?: ProvenanceMeta;
};
