import type { FoundationModuleContract } from "../../../../contracts/foundation.contracts";
import { QuadXFoundationGraphics } from "./Component.graphics";
import {
  buildQuadXFoundationAssembly,
  createQuadXDefaultConfig,
  getQuadXMountInterfaces,
} from "./Component.logic";
import { quadXFoundationSpecs } from "./Component.specs";

export const QuadXFoundationModule: FoundationModuleContract = {
  id: quadXFoundationSpecs.id,
  archetype: quadXFoundationSpecs.archetype,
  metadata: quadXFoundationSpecs,
  createDefaultConfig: createQuadXDefaultConfig,
  buildAssembly: buildQuadXFoundationAssembly,
  getMountInterfaces: getQuadXMountInterfaces,
  Graphics: QuadXFoundationGraphics,
  rendersUnifiedFrame: true,
};
