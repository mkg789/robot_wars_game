import {
  computeBrushlessOperatingPoint,
  createBrushlessOutrunnerLogic,
  type BrushlessOutrunnerParams,
} from "../../../../shared/componentLogicHelpers";

export const RS2205_2300KV_PARAMS: BrushlessOutrunnerParams = {
  kvRpmPerV: 2300,
  noLoadCurrentA: 1.0,
  effectiveResistanceOhm: 0.085,
  // 4x 14 A = 56 A continuous (safely under 60 A XT60 continuous guideline on 3S/4S 5045).
  ratedCurrentA: 14.0,
  peakBurstCurrentA: 26.0,
};

export { computeBrushlessOperatingPoint };

export const brushless22052300kvLogic = createBrushlessOutrunnerLogic(
  RS2205_2300KV_PARAMS
);
