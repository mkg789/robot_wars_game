import type {
  FoundationConfig,
  ProceduralFoundationConfig,
} from "../../../../../features/robot-builder/types/robot.types";
import {
  buildRoverFoundationAssembly,
  createRoverDefaultProceduralConfig,
} from "../../../../shared/roverFoundationBuilder";
import { tSlotFrameSpecs } from "./Component.specs";

export const createTSlotFrameDefaultConfig = (
  overrides?: Partial<ProceduralFoundationConfig>
) => createRoverDefaultProceduralConfig(tSlotFrameSpecs, overrides);

export const buildTSlotFrameAssembly = (foundation: FoundationConfig) =>
  buildRoverFoundationAssembly(foundation, tSlotFrameSpecs);
