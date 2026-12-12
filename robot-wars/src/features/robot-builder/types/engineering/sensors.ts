import type { MountingInterface } from "./interfaces";
import type { FieldProvenanceMap, ProvenanceMeta } from "./provenance";

/**
 * Complete engineering specification for a sensing module.
 */
export type SensorEngineeringSpec = {
  readonly category: "sensor";
  readonly sensorType?: string;
  readonly interfaceProtocol?: string;
  readonly simulationKind?: string;
  readonly rangeOrSpec?: string;
  readonly minRangeMeters?: number;
  readonly maxRangeMeters?: number;
  readonly thresholdMeters?: number;
  readonly ticksPerRevolution?: number;
  readonly electrical?: {
    readonly nominalVoltageV?: number;
    readonly minVoltageV?: number;
    readonly maxVoltageV?: number;
    readonly continuousCurrentA?: number;
    readonly provenance?: ProvenanceMeta;
  };
  readonly mounting?: MountingInterface;
  readonly fieldProvenance?: FieldProvenanceMap;
  readonly generalProvenance?: ProvenanceMeta;
};
