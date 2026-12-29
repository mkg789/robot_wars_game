import type {
  FoundationConfig,
  ProceduralFoundationConfig,
} from "../../../../../features/robot-builder/types/robot.types";
import {
  buildRoverFoundationAssembly,
  createRoverDefaultProceduralConfig,
} from "../../../../shared/roverFoundationBuilder";
import { sheetMetalTraySpecs } from "./Component.specs";

export const createSheetMetalTrayDefaultConfig = (
  overrides?: Partial<ProceduralFoundationConfig>
) => createRoverDefaultProceduralConfig(sheetMetalTraySpecs, overrides);

export const buildSheetMetalTrayAssembly = (foundation: FoundationConfig) =>
  buildRoverFoundationAssembly(foundation, sheetMetalTraySpecs);
