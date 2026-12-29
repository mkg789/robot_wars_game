import type {
  FoundationConfig,
  ProceduralFoundationConfig,
} from "../../../../../features/robot-builder/types/robot.types";
import {
  buildRoverFoundationAssembly,
  createRoverDefaultProceduralConfig,
} from "../../../../shared/roverFoundationBuilder";
import { patternedFrameSpecs } from "./Component.specs";

export const createPatternedFrameDefaultConfig = (
  overrides?: Partial<ProceduralFoundationConfig>
) => createRoverDefaultProceduralConfig(patternedFrameSpecs, overrides);

export const buildPatternedFrameAssembly = (foundation: FoundationConfig) =>
  buildRoverFoundationAssembly(foundation, patternedFrameSpecs);
