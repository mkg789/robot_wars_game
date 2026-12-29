import type {
  FoundationConfig,
  ProceduralFoundationConfig,
} from "../../../../../features/robot-builder/types/robot.types";
import {
  buildRoverFoundationAssembly,
  createRoverDefaultProceduralConfig,
} from "../../../../shared/roverFoundationBuilder";
import { perimeterFrameSpecs } from "./Component.specs";

export const createPerimeterFrameDefaultConfig = (
  overrides?: Partial<ProceduralFoundationConfig>
) => createRoverDefaultProceduralConfig(perimeterFrameSpecs, overrides);

export const buildPerimeterFrameAssembly = (foundation: FoundationConfig) =>
  buildRoverFoundationAssembly(foundation, perimeterFrameSpecs);
