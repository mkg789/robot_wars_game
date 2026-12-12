/**
 * Pure interactive test scenario presets & dynamic prop spawning helpers for Robot Wars.
 *
 * Uses createRectangularArena and createRectangularSurfaceZone from arenaModel.ts
 * while remaining completely decoupled from React, Three.js, DOM, and UI rendering.
 */

import type {
  ArenaConfig,
  RectangularArenaBarrier,
} from "../types/arena.types";
import type {
  ScenarioPropKind,
  TestScenarioPreset,
} from "../types/simulationTelemetry.types";
import {
  createRectangularArena,
  createRectangularSurfaceZone,
  validateArena,
} from "./arenaModel";

export const TEST_SCENARIO_PRESETS: readonly TestScenarioPreset[] = Object.freeze([
  {
    id: "slalom-course",
    name: "Slalom Course",
    description:
      "Staggered precision slalom pylons with high-grip launch pad and wide chicane turns.",
    suggestedWaypoints: [
      { xMeters: -4.4, zMeters: 0.0 },
      { xMeters: -2.4, zMeters: 1.5 },
      { xMeters: 0.0, zMeters: -1.5 },
      { xMeters: 2.4, zMeters: 1.5 },
      { xMeters: 4.4, zMeters: 0.0 },
    ],
    arena: Object.freeze(
      createRectangularArena({
        id: "scenario-slalom-course",
        name: "Slalom Course (14m × 10m)",
        description:
          "Staggered slalom pylons on a high-grip proving strip for agile steering calibration.",
        lengthM: 14.0,
        widthM: 10.0,
        heightM: 4.0,
        wallThicknessM: 0.2,
        wallHeightM: 1.0,
        fallbackSurface: "rubber-high-grip",
        barriers: [
          {
            id: "prop-cone-slalom-1",
            name: "Slalom Cone 1",
            isPerimeter: false,
            geometryType: "rectangle",
            position: { x: -2.6, z: 0.0 },
            sizeX: 0.45,
            sizeZ: 0.45,
            heightM: 0.65,
          },
          {
            id: "prop-cone-slalom-2",
            name: "Slalom Cone 2",
            isPerimeter: false,
            geometryType: "rectangle",
            position: { x: 0.0, z: 0.0 },
            sizeX: 0.45,
            sizeZ: 0.45,
            heightM: 0.65,
          },
          {
            id: "prop-cone-slalom-3",
            name: "Slalom Cone 3",
            isPerimeter: false,
            geometryType: "rectangle",
            position: { x: 2.6, z: 0.0 },
            sizeX: 0.45,
            sizeZ: 0.45,
            heightM: 0.65,
          },
          {
            id: "prop-push-block-slalom-gate",
            name: "Outer Slalom Baffle North",
            isPerimeter: false,
            geometryType: "rectangle",
            position: { x: 0.0, z: 3.1 },
            sizeX: 1.8,
            sizeZ: 0.55,
            heightM: 0.5,
          },
          {
            id: "prop-push-block-slalom-gate-s",
            name: "Outer Slalom Baffle South",
            isPerimeter: false,
            geometryType: "rectangle",
            position: { x: 0.0, z: -3.1 },
            sizeX: 1.8,
            sizeZ: 0.55,
            heightM: 0.5,
          },
        ],
        surfaceZones: [
          createRectangularSurfaceZone({
            id: "zone-slalom-launch-pad",
            name: "Start / Finish Grip Strip",
            center: { x: -5.0, z: 0.0 },
            sizeX: 2.2,
            sizeZ: 3.0,
            surface: "rubber-high-grip",
            priority: 1,
          }),
          createRectangularSurfaceZone({
            id: "zone-slalom-apex-slick",
            name: "Mid-Turn Low-Grip Patch",
            center: { x: 1.3, z: 1.4 },
            sizeX: 2.0,
            sizeZ: 1.8,
            surface: "low-grip",
            priority: 2,
          }),
        ],
      })
    ),
  },
  {
    id: "wall-follow-stress-test",
    name: "Wall-Follow Stress Test",
    description:
      "Perimeter corridor walls, offset fins, and corner low-grip spill for ultrasonic/IR wall tracking.",
    suggestedWaypoints: [
      { xMeters: -3.8, zMeters: -3.6 },
      { xMeters: 3.8, zMeters: -3.6 },
      { xMeters: 3.8, zMeters: 3.6 },
      { xMeters: -3.8, zMeters: 3.6 },
    ],
    arena: Object.freeze(
      createRectangularArena({
        id: "scenario-wall-follow-stress",
        name: "Wall-Follow Stress Test (12m × 12m)",
        description:
          "Inner divider corridor, offset baffles, and corner slick zone for sensor robustness testing.",
        lengthM: 12.0,
        widthM: 12.0,
        heightM: 4.0,
        wallThicknessM: 0.2,
        wallHeightM: 1.2,
        fallbackSurface: "concrete",
        barriers: [
          {
            id: "barrier-corridor-core-x",
            name: "Central Divider Rib",
            isPerimeter: false,
            geometryType: "rectangle",
            position: { x: 0.0, z: 0.0 },
            sizeX: 4.8,
            sizeZ: 0.55,
            heightM: 0.85,
          },
          {
            id: "barrier-corridor-fin-north",
            name: "North Deflector Fin",
            isPerimeter: false,
            geometryType: "rectangle",
            position: { x: 2.2, z: 2.1 },
            sizeX: 0.55,
            sizeZ: 2.0,
            heightM: 0.85,
          },
          {
            id: "prop-push-block-chicane",
            name: "Chicane Block",
            isPerimeter: false,
            geometryType: "rectangle",
            position: { x: -2.2, z: -2.2 },
            sizeX: 1.1,
            sizeZ: 1.1,
            heightM: 0.7,
          },
          {
            id: "prop-cone-corner-marker",
            name: "Turn Apex Cone",
            isPerimeter: false,
            geometryType: "rectangle",
            position: { x: 3.4, z: -2.6 },
            sizeX: 0.45,
            sizeZ: 0.45,
            heightM: 0.65,
          },
        ],
        surfaceZones: [
          createRectangularSurfaceZone({
            id: "zone-wallfollow-low-grip",
            name: "Corner Spill Zone",
            center: { x: 3.6, z: 3.4 },
            sizeX: 2.8,
            sizeZ: 2.8,
            surface: "low-grip",
            priority: 2,
          }),
        ],
      })
    ),
  },
  {
    id: "combat-box-1v1",
    name: "1v1 Combat Box",
    description:
      "Regulation armored combat box with central drive-over wedge ramp contour, deflector rails, and hazard corners.",
    suggestedWaypoints: [
      { xMeters: -3.2, zMeters: 0.0 },
      { xMeters: 0.0, zMeters: 2.2 },
      { xMeters: 3.2, zMeters: 0.0 },
      { xMeters: 0.0, zMeters: -2.2 },
    ],
    arena: Object.freeze(
      createRectangularArena({
        id: "scenario-combat-box-1v1",
        name: "1v1 Combat Box (10m × 10m)",
        description:
          "Compact high-impact steel arena with central wedge structure, push blocks, and corner hazard plates.",
        lengthM: 10.0,
        widthM: 10.0,
        heightM: 4.0,
        wallThicknessM: 0.25,
        wallHeightM: 1.35,
        fallbackSurface: "steel",
        barriers: [
          {
            id: "prop-ramp-combat-center",
            name: "Central Armored Wedge",
            isPerimeter: false,
            geometryType: "rectangle",
            position: { x: 0.0, z: 2.0 },
            sizeX: 1.6,
            sizeZ: 1.1,
            heightM: 0.42,
            rotationRadians: 0.25,
          },
          {
            id: "prop-push-block-combat-east",
            name: "Push Block Alpha",
            isPerimeter: false,
            geometryType: "rectangle",
            position: { x: 1.9, z: -1.8 },
            sizeX: 0.9,
            sizeZ: 0.9,
            heightM: 0.6,
          },
          {
            id: "prop-push-block-combat-west",
            name: "Push Block Bravo",
            isPerimeter: false,
            geometryType: "rectangle",
            position: { x: -2.0, z: 1.9 },
            sizeX: 0.9,
            sizeZ: 0.9,
            heightM: 0.6,
          },
        ],
        surfaceZones: [
          createRectangularSurfaceZone({
            id: "zone-combat-hazard-ne",
            name: "NE Slick Pit Zone",
            center: { x: 3.4, z: 3.4 },
            sizeX: 2.2,
            sizeZ: 2.2,
            surface: "low-grip",
            priority: 2,
          }),
          createRectangularSurfaceZone({
            id: "zone-combat-hazard-sw",
            name: "SW Slick Pit Zone",
            center: { x: -3.4, z: -3.4 },
            sizeX: 2.2,
            sizeZ: 2.2,
            surface: "low-grip",
            priority: 2,
          }),
        ],
      })
    ),
  },
]);

export interface SpawnScenarioPropOptions {
  readonly position?: { readonly x: number; readonly z: number };
  readonly indexHint?: number;
}

function clampCoord(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function resolveDefaultPropPosition(
  arena: ArenaConfig,
  propKind: ScenarioPropKind,
  indexHint: number
): { readonly x: number; readonly z: number } {
  const cx = (arena.bounds.minX + arena.bounds.maxX) / 2;
  const cz = (arena.bounds.minZ + arena.bounds.maxZ) / 2;
  const spanX = arena.bounds.maxX - arena.bounds.minX;
  const spanZ = arena.bounds.maxZ - arena.bounds.minZ;
  const marginX = Math.max(1.0, spanX * 0.25);
  const marginZ = Math.max(1.0, spanZ * 0.25);

  const angle = (indexHint * 1.37 + (propKind === "cone" ? 0.3 : propKind === "push-block" ? 1.1 : propKind === "ramp" ? 2.1 : 2.9)) % (Math.PI * 2);
  const ringScale = 0.65 + (indexHint % 3) * 0.16;
  const rawX = cx + Math.cos(angle) * marginX * ringScale;
  const rawZ = cz + Math.sin(angle) * marginZ * ringScale;

  // Keep origin zone clear so robot spawn remains safe
  const safeX = Math.abs(rawX - cx) < 1.15 && Math.abs(rawZ - cz) < 1.15
    ? cx + (rawX >= cx ? 1.6 : -1.6)
    : rawX;

  return {
    x: Number(clampCoord(safeX, arena.bounds.minX + 1.0, arena.bounds.maxX - 1.0).toFixed(2)),
    z: Number(clampCoord(rawZ, arena.bounds.minZ + 1.0, arena.bounds.maxZ - 1.0).toFixed(2)),
  };
}

/**
 * Purely returns a new validated ArenaConfig with a cone, push-block, ramp, or low-grip zone added.
 */
export function spawnScenarioPropIntoArena(
  arena: ArenaConfig,
  propKind: ScenarioPropKind,
  options: SpawnScenarioPropOptions = {}
): ArenaConfig {
  const existingCount = arena.barriers.length + arena.surfaceZones.length;
  const indexHint = options.indexHint ?? existingCount + 1;
  const pos =
    options.position ?? resolveDefaultPropPosition(arena, propKind, indexHint);
  const clampedPos = {
    x: clampCoord(pos.x, arena.bounds.minX + 0.85, arena.bounds.maxX - 0.85),
    z: clampCoord(pos.z, arena.bounds.minZ + 0.85, arena.bounds.maxZ - 0.85),
  };

  const uniqueToken = `${indexHint}-${Date.now().toString(36).slice(-4)}`;

  if (propKind === "low-grip-zone") {
    const nextPriority =
      arena.surfaceZones.reduce(
        (maxP, z) => Math.max(maxP, z.priority ?? 0),
        1
      ) + 1;
    const zone = createRectangularSurfaceZone({
      id: `zone-prop-low-grip-${uniqueToken}`,
      name: `Low-Grip Zone #${indexHint}`,
      description: "Spawned low-friction test surface patch.",
      center: clampedPos,
      sizeX: 2.0,
      sizeZ: 2.0,
      surface: "low-grip",
      priority: nextPriority,
    });
    const nextArena: ArenaConfig = {
      ...arena,
      surfaceZones: [...arena.surfaceZones, zone],
    };
    const check = validateArena(nextArena);
    if (!check.isValid) {
      throw new Error(`Invalid arena after spawning low-grip zone: ${check.errors.join("; ")}`);
    }
    return nextArena;
  }

  const barrierSpecs: Record<
    Exclude<ScenarioPropKind, "low-grip-zone">,
    Omit<RectangularArenaBarrier, "id" | "position" | "geometryType" | "isPerimeter">
  > = {
    cone: {
      name: `Safety Cone #${indexHint}`,
      description: "Spawned slalom pylon obstacle.",
      sizeX: 0.45,
      sizeZ: 0.45,
      heightM: 0.65,
      rotationRadians: 0,
    },
    "push-block": {
      name: `Push Block #${indexHint}`,
      description: "Spawned heavy push-block obstacle.",
      sizeX: 0.9,
      sizeZ: 0.9,
      heightM: 0.58,
      rotationRadians: 0,
    },
    ramp: {
      name: `Wedge Ramp #${indexHint}`,
      description: "Spawned wedge ramp structure.",
      sizeX: 1.5,
      sizeZ: 1.0,
      heightM: 0.4,
      rotationRadians: 0.25,
    },
  };

  const spec = barrierSpecs[propKind];
  const barrier: RectangularArenaBarrier = {
    id: `prop-${propKind}-${uniqueToken}`,
    geometryType: "rectangle",
    isPerimeter: false,
    position: clampedPos,
    ...spec,
  };

  const nextArena: ArenaConfig = {
    ...arena,
    barriers: [...arena.barriers, barrier],
  };
  const check = validateArena(nextArena);
  if (!check.isValid) {
    throw new Error(`Invalid arena after spawning ${propKind}: ${check.errors.join("; ")}`);
  }
  return nextArena;
}

/**
 * Purely strips dynamically spawned props (`prop-*` barriers & `zone-prop-*` zones) from an ArenaConfig.
 */
export function clearSpawnedScenarioProps(arena: ArenaConfig): ArenaConfig {
  return {
    ...arena,
    barriers: arena.barriers.filter((b) => !b.id.startsWith("prop-")),
    surfaceZones: arena.surfaceZones.filter((z) => !z.id.startsWith("zone-prop-")),
  };
}
