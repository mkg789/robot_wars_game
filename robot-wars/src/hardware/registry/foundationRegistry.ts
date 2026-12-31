import type {
  ProceduralFoundationArchitectureId,
  RobotArchetype,
} from "../../features/robot-builder/types/robot.types";
import type {
  FoundationModuleContract,
  ProceduralArchitectureSpec,
} from "../contracts/foundation.contracts";
import { QuadXFoundationModule } from "../components/foundations/multirotor/quad-x";
import { FlatPlateFoundationModule } from "../components/foundations/rover/flat-plate";
import { HybridFoundationModule } from "../components/foundations/rover/hybrid";
import { PatternedFrameFoundationModule } from "../components/foundations/rover/patterned-frame";
import { PerimeterFrameFoundationModule } from "../components/foundations/rover/perimeter-frame";
import { SheetMetalTrayFoundationModule } from "../components/foundations/rover/sheet-metal-tray";
import { TSlotFrameFoundationModule } from "../components/foundations/rover/t-slot-frame";

/**
 * Dedicated registry for procedural foundation architectures (6 rover + 1 multirotor).
 * Intentionally kept separate from `builtInComponents.ts` / `hardwareRegistry.ts`
 * so the add-on hardware catalogue stays strictly at 79 modules.
 *
 * Note on `"flat-plate"`: the rover foundation ID `"flat-plate"` intentionally
 * lives in this separate namespace from `structural-components/plates/flat-plate`
 * to preserve backwards compatibility with saved projects and existing tests
 * (see `foundationRegistry.test.ts`). Always look up foundations via
 * `getFoundationModule` and add-on plates via `hardwareRegistry`.
 *
 * Order matches historical `PROCEDURAL_ARCHITECTURES` order:
 * perimeter-frame, t-slot-frame, patterned-frame, flat-plate, sheet-metal-tray, hybrid, quad-x.
 */
const FOUNDATION_MODULES: readonly FoundationModuleContract[] = [
  PerimeterFrameFoundationModule,
  TSlotFrameFoundationModule,
  PatternedFrameFoundationModule,
  FlatPlateFoundationModule,
  SheetMetalTrayFoundationModule,
  HybridFoundationModule,
  QuadXFoundationModule,
];

const FOUNDATION_MODULE_BY_ID: ReadonlyMap<
  ProceduralFoundationArchitectureId,
  FoundationModuleContract
> = new Map(FOUNDATION_MODULES.map((mod) => [mod.id, mod]));

export function getFoundationModule(
  id: ProceduralFoundationArchitectureId
): FoundationModuleContract | undefined {
  return FOUNDATION_MODULE_BY_ID.get(id);
}

export function listFoundationModules(): readonly FoundationModuleContract[] {
  return FOUNDATION_MODULES;
}

export function listFoundationModulesByArchetype(
  archetype: RobotArchetype
): readonly FoundationModuleContract[] {
  return FOUNDATION_MODULES.filter((mod) => mod.archetype === archetype);
}

export function getProceduralArchitectureSpecs(): readonly ProceduralArchitectureSpec[] {
  return FOUNDATION_MODULES.map((mod) => mod.metadata);
}
