import type {
  FoundationConfig,
  ProceduralFoundationConfig,
} from "../../../../../features/robot-builder/types/robot.types";
import {
  buildRoverFoundationAssembly,
  createRoverDefaultProceduralConfig,
} from "../../../../shared/roverFoundationBuilder";
import { hybridFoundationSpecs } from "./Component.specs";

export const createHybridDefaultConfig = (
  overrides?: Partial<ProceduralFoundationConfig>
) => createRoverDefaultProceduralConfig(hybridFoundationSpecs, overrides);

export const buildHybridAssembly = (foundation: FoundationConfig) =>
  buildRoverFoundationAssembly(foundation, hybridFoundationSpecs);
