import {
  computeBrushlessOperatingPoint as computeSharedBrushlessOperatingPoint,
  createBrushlessOutrunnerLogic,
  estimateLockedRotorCurrentA as estimateSharedLockedRotorCurrentA,
  getTorqueConstantNmPerA,
  type BrushlessOperatingPoint,
  type BrushlessOutrunnerParams,
} from "../../../../shared/componentLogicHelpers";

export type { BrushlessOperatingPoint, BrushlessOutrunnerParams };
export { getTorqueConstantNmPerA };

export const A2212_1000KV_PARAMS: BrushlessOutrunnerParams = {
  kvRpmPerV: 1000,
  noLoadCurrentA: 0.7,
  // Combined stator phase-to-phase resistance + bullet connectors + ESC bridge path;
  // yields ~8820 RPM and ~0.108 N*m @ 11.1V / 12.0A continuous.
  effectiveResistanceOhm: 0.19,
  ratedCurrentA: 12.0,
  peakBurstCurrentA: 18.0,
};

export function computeBrushlessOperatingPoint(
  voltageV: number,
  currentA: number,
  params: BrushlessOutrunnerParams = A2212_1000KV_PARAMS
): BrushlessOperatingPoint {
  return computeSharedBrushlessOperatingPoint(voltageV, currentA, params);
}

export function estimateLockedRotorCurrentA(
  voltageV: number,
  params: BrushlessOutrunnerParams = A2212_1000KV_PARAMS
): number {
  return estimateSharedLockedRotorCurrentA(voltageV, params);
}

export const brushless2212OutrunnerLogic =
  createBrushlessOutrunnerLogic(A2212_1000KV_PARAMS);
