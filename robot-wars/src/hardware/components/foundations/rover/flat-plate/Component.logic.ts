import type {
  FoundationConfig,
  ProceduralFoundationConfig,
} from "../../../../../features/robot-builder/types/robot.types";
import {
  buildRoverFoundationAssembly,
  createRoverDefaultProceduralConfig,
} from "../../../../shared/roverFoundationBuilder";
import { flatPlateSpecs } from "./Component.specs";

export const createFlatPlateDefaultConfig = (
  overrides?: Partial<ProceduralFoundationConfig>
) => createRoverDefaultProceduralConfig(flatPlateSpecs, overrides);

export const buildFlatPlateAssembly = (foundation: FoundationConfig) =>
  buildRoverFoundationAssembly(foundation, flatPlateSpecs);
