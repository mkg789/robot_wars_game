import { beforeEach, describe, expect, it } from "vitest";
import { useRobotStore } from "../../../store/robotStore";
import { parseAndValidateRobotProject } from "../../persistence/logic/projectSerialization";
import {
  CURRENT_PROJECT_SCHEMA_VERSION,
  PROJECT_FORMAT_ID,
} from "../../persistence/types/project.types";
import { importProjectIntoStore } from "../../../store/projectStoreAdapter";
import { validateRobotAssembly } from "./assemblyValidation";
import {
  DEFAULT_FOUNDATION_RIDE_HEIGHT_M,
  getFoundationTopSurfaceWorldY,
  resolveFoundationRideHeightM,
} from "./geometryAdapters";
import {
  resolveComponentMass,
  resolveFoundationTotalMassKg,
} from "./massResolvers";
import {
  PROCEDURAL_ARCHITECTURES,
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
} from "./proceduralFoundation";
import { compileRobotInertiaProfile } from "./robotInertia";
import {
  analyzeRobotGroundClearance,
  calculateCenterOfMass,
  compileRobotStabilityProfile,
} from "./robotStability";
import { calculateStructuralSectionProperties } from "./structuralMaterialsProfiles";
import type { RobotPart } from "../types/robot.types";

describe("F2: Foundation Structural Engineering & Physical Accuracy", () => {
  beforeEach(() => {
    useRobotStore.getState().startNewBuild();
    useRobotStore.getState().confirmFoundation();
  });

  it("1. computes hollow square tube cross-section, volume, and mass using exact (Outer - Inner) geometry", () => {
    // 1.0 m long, 0.08 m x 0.08 m hollow square aluminum tube, wall 0.004 m
    // Outer = 0.0064 m², Inner = (0.072)² = 0.005184 m², Area = 0.001216 m²
    // Volume = 0.001216 m³, Mass = 0.001216 * 2700 = 3.2832 kg
    const section = calculateStructuralSectionProperties({
      size: [1.0, 0.08, 0.08],
      extrusionAxis: "x",
      materialId: "aluminum-6061",
      profile: "hollow-square-tube",
      wallThicknessM: 0.004,
    });

    expect(section.canonicalProfile).toBe("hollow-square-tube");
    expect(section.outerAreaM2).toBeCloseTo(0.0064, 6);
    expect(section.innerVoidAreaM2).toBeCloseTo(0.005184, 6);
    expect(section.crossSectionAreaM2).toBeCloseTo(0.001216, 6);
    expect(section.volumeM3).toBeCloseTo(0.001216, 6);
    expect(section.densityKgM3).toBe(2700);
    expect(section.massKg).toBeCloseTo(3.2832, 4);
  });

  it("2. distinguishes solid rectangular bar vs hollow tube, C-channel, and T-slot mass & inertia", () => {
    const common = {
      size: [1.2, 0.08, 0.06] as const,
      extrusionAxis: "x" as const,
      materialId: "aluminum-6061" as const,
      wallThicknessM: 0.005,
    };

    const solid = calculateStructuralSectionProperties({
      ...common,
      profile: "solid-rectangular-bar",
    });
    const hollowRect = calculateStructuralSectionProperties({
      ...common,
      profile: "hollow-rectangular-tube",
    });
    const cChannel = calculateStructuralSectionProperties({
      ...common,
      profile: "c-channel",
    });
    const tSlot = calculateStructuralSectionProperties({
      ...common,
      profile: "t-slot",
    });

    // Solid bar has full cross-section 0.08 * 0.06 = 0.0048 m²
    expect(solid.crossSectionAreaM2).toBeCloseTo(0.0048, 6);
    expect(hollowRect.crossSectionAreaM2).toBeLessThan(solid.crossSectionAreaM2);
    expect(hollowRect.massKg).toBeLessThan(solid.massKg);
    expect(cChannel.massKg).toBeLessThan(solid.massKg);
    expect(tSlot.massKg).toBeLessThan(solid.massKg);

    // Thinner wall reduces hollow tube mass proportionally
    const thinHollow = calculateStructuralSectionProperties({
      ...common,
      profile: "hollow-rectangular-tube",
      wallThicknessM: 0.0025,
    });
    expect(thinHollow.massKg).toBeLessThan(hollowRect.massKg);

    // Solid bar inertia exceeds hollow tube inertia at equal outer dims
    expect(solid.localInertiaKgM2[1]).toBeGreaterThan(hollowRect.localInertiaKgM2[1]);
  });

  it("3. computes realistic mass differences across Aluminum (2700), Steel (7850), and HDPE (955)", () => {
    const store = useRobotStore.getState();

    store.configureProceduralFoundation({ materialId: "hdpe" });
    const hdpeMass = resolveFoundationTotalMassKg(useRobotStore.getState().parts);

    store.configureProceduralFoundation({ materialId: "aluminum-6061" });
    const aluMass = resolveFoundationTotalMassKg(useRobotStore.getState().parts);

    store.configureProceduralFoundation({ materialId: "steel-mild" });
    const steelMass = resolveFoundationTotalMassKg(useRobotStore.getState().parts);

    expect(hdpeMass).toBeGreaterThan(0);
    expect(aluMass / hdpeMass).toBeCloseTo(2700 / 955, 2);
    expect(steelMass / aluMass).toBeCloseTo(7850 / 2700, 2);
  });

  it("4. computes plate & structural member mass accurately for top plate, base plate, front cover, and brackets", () => {
    const store = useRobotStore.getState();
    store.configureProceduralFoundation({
      architecture: "hybrid",
      materialId: "aluminum-6061",
      length: 1.5,
      width: 1.2,
      thickness: 0.02,
      includeCornerBrackets: true,
      includeReinforcementRibs: true,
    });
    store.setFoundationOptions({ includeFrontCover: true });

    const hybridParts = useRobotStore.getState().parts;
    const basePlate = hybridParts.find((p) => p.id === "foundation-member-base-plate")!;
    const frontCover = hybridParts.find((p) => p.id === "foundation-front-cover")!;
    const bracket = hybridParts.find((p) => p.id === "foundation-member-bracket-fl")!;

    expect(basePlate.structuralSection?.canonicalProfile).toBe("flat-plate");
    expect(basePlate.massKg).toBeGreaterThan(10); // ~1.41 * 1.128 * 0.02 * 2700
    expect(frontCover.massKg).toBeGreaterThan(0);
    expect(bracket.massKg).toBeGreaterThan(0);

    // Also verify perimeter-frame top plate receives computed aluminum flat-plate mass
    store.configureProceduralFoundation({
      architecture: "perimeter-frame",
      materialId: "aluminum-6061",
    });
    store.setFoundationOptions({ includeTopPlate: true, includeFrontCover: true });
    const frameParts = useRobotStore.getState().parts;
    const topPlate = frameParts.find((p) => p.id === "foundation-top-plate")!;
    expect(topPlate.massKg).toBeGreaterThan(0);

    // Every physical member resolves cleanly via canonical mass resolver
    for (const part of frameParts.filter((p) => p.id !== "foundation-chassis")) {
      expect(resolveComponentMass(part).isValid).toBe(true);
      expect(resolveComponentMass(part).massKg).toBeGreaterThan(0);
    }
  });

  it("5. eliminates double-counting on procedural root datum anchor for total mass and inertia", () => {
    const state = useRobotStore.getState();
    const root = state.parts.find((p) => p.id === "foundation-chassis")!;
    expect(root.isDatumAnchor).toBe(true);
    expect(root.massKg).toBe(0);
    expect(resolveComponentMass(root)).toMatchObject({
      massKg: 0,
      source: "datum-anchor",
      isValid: true,
    });

    const nonRootFoundationMass = state.parts
      .filter(
        (p) =>
          p.id !== "foundation-chassis" &&
          (Boolean(p.foundationMemberRole) ||
            p.id === "foundation-top-plate" ||
            p.id === "foundation-front-cover")
      )
      .reduce((sum, p) => sum + resolveComponentMass(p).massKg, 0);

    expect(resolveFoundationTotalMassKg(state.parts)).toBeCloseTo(
      nonRootFoundationMass,
      4
    );

    const stability = compileRobotStabilityProfile(
      state.parts,
      state.connections,
      state.drivetrain,
      state.foundation
    );
    expect(stability.centerOfMass.totalMassKg).toBeCloseTo(
      nonRootFoundationMass,
      4
    );

    const inertia = compileRobotInertiaProfile(state.parts);
    expect(inertia.totalMassKg).toBeCloseTo(nonRootFoundationMass, 4);
    expect(
      inertia.componentInertias.some((c) => c.partId === "foundation-chassis")
    ).toBe(false);
  });

  it("6. recalculates combined Center of Mass cleanly when structural member positions, thickness, or materials change", () => {
    const store = useRobotStore.getState();
    store.configureProceduralFoundation({
      architecture: "perimeter-frame",
      materialId: "aluminum-6061",
      includeFrontRail: true,
      includeRearRail: false,
      crossmemberCount: 2,
    });

    const beforeCom = calculateCenterOfMass(useRobotStore.getState().parts);
    // Front rail on +X without rear rail shifts structural CoM forward (+X)
    expect(beforeCom.x).toBeGreaterThan(0.01);

    // Adding a heavy front structural member shifts CoM further forward (+X)
    const heavyBlock: RobotPart = {
      id: "custom-front-member",
      name: "Front Armor Bar",
      type: "Structural Block",
      position: [0.1, 0.04, 0],
      rotation: [0, 0, 0],
      size: [0.05, 0.05, 0.2],
      color: "#64748b",
      mass: 8,
      massKg: 8,
    };
    const afterCom = calculateCenterOfMass([
      ...useRobotStore.getState().parts,
      heavyBlock,
    ]);
    expect(afterCom.x).toBeGreaterThan(beforeCom.x);
  });

  it("7. computes wheel-ground contact vs floor-origin ground clearance accurately across wheel sizes", () => {
    const store = useRobotStore.getState();
    // Floor-origin datum when no wheels installed: clearance matches configured rideHeightM (0.04 m)
    const noWheelClearance = analyzeRobotGroundClearance(
      useRobotStore.getState().parts,
      useRobotStore.getState().foundation
    );
    expect(noWheelClearance.hasWheelGroundContact).toBe(false);
    expect(noWheelClearance.groundReference).toBe("floor-origin");
    expect(noWheelClearance.chassisGroundClearanceM).toBeCloseTo(
      DEFAULT_FOUNDATION_RIDE_HEIGHT_M,
      3
    );

    // Install motor + small wheel (160mm) vs larger wheel (280mm) and verify clearance tracks wheel contact plane
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();
    const motorId = useRobotStore
      .getState()
      .parts.find((p) => p.type === "Motor")!.id;
    store.selectWheelCatalogueItem("small-omni");
    store.assignWheel(motorId);
    const smallWheelState = useRobotStore.getState();
    const smallWheelClearance = analyzeRobotGroundClearance(
      smallWheelState.parts,
      smallWheelState.foundation
    );
    expect(smallWheelClearance.hasWheelGroundContact).toBe(true);
    expect(smallWheelClearance.groundReference).toBe("wheel-contact");
    expect(smallWheelClearance.wheelGroundContactY).not.toBeNull();

    // Swap to large 280mm heavy-duty wheel -> wheel reaches lower, increasing clearance below chassis
    store.selectWheelCatalogueItem("heavy-duty");
    store.assignWheel(motorId);
    const bigWheelState = useRobotStore.getState();
    const bigWheelClearance = analyzeRobotGroundClearance(
      bigWheelState.parts,
      bigWheelState.foundation
    );
    expect(bigWheelClearance.chassisGroundClearanceM!).toBeGreaterThan(
      smallWheelClearance.chassisGroundClearanceM!
    );
  });

  it("8. detects chassis-ground penetration clearly in ground clearance analysis and assembly validation", () => {
    const store = useRobotStore.getState();
    store.setFoundationOptions({ rideHeightM: 0 });
    const baseParts = useRobotStore.getState().parts;
    const loweredParts = baseParts.map((p) =>
      p.id === "foundation-member-left-rail"
        ? {
            ...p,
            position: [p.position[0], -0.06, p.position[2]] as [
              number,
              number,
              number,
            ],
          }
        : p
    );

    const clearance = analyzeRobotGroundClearance(
      loweredParts,
      useRobotStore.getState().foundation
    );
    expect(clearance.isPenetratingGround).toBe(true);
    expect(clearance.groundPenetrationM).toBeGreaterThan(0.05);
    expect(clearance.status).toBe("penetrating");

    const report = validateRobotAssembly({
      parts: loweredParts,
      connections: useRobotStore.getState().connections,
      foundation: useRobotStore.getState().foundation,
    });
    expect(
      report.warnings.some((d) => d.code === "below-ground")
    ).toBe(true);
  });

  it("9. updates ground clearance and top deck world height cleanly when rideHeightM or foundation thickness changes", () => {
    const store = useRobotStore.getState();
    const initialFoundation = useRobotStore.getState().foundation!;
    const initialTopY = getFoundationTopSurfaceWorldY(initialFoundation);

    store.setFoundationOptions({ rideHeightM: 0.095 });
    const raisedState = useRobotStore.getState();
    expect(resolveFoundationRideHeightM(raisedState.foundation)).toBeCloseTo(
      0.095,
      4
    );
    expect(getFoundationTopSurfaceWorldY(raisedState.foundation!)).toBeCloseTo(
      initialTopY + (0.095 - DEFAULT_FOUNDATION_RIDE_HEIGHT_M),
      4
    );
    const clearance = analyzeRobotGroundClearance(
      raisedState.parts,
      raisedState.foundation
    );
    expect(clearance.chassisGroundClearanceM).toBeCloseTo(0.095, 3);
  });

  it("10. generates valid mechanical assemblies (0 validation errors) across all 6 procedural foundation architectures", () => {
    const store = useRobotStore.getState();
    for (const arch of PROCEDURAL_ARCHITECTURES) {
      store.configureProceduralFoundation({
        architecture: arch.id,
        includeCornerBrackets: true,
        includeReinforcementRibs: true,
        includeJoiningPlates: true,
      });
      store.setFoundationOptions({
        includeTopPlate:
          arch.id !== "flat-plate" &&
          arch.id !== "sheet-metal-tray" &&
          arch.id !== "hybrid",
        includeFrontCover: true,
      });
      const state = useRobotStore.getState();
      expect(state.foundation?.procedural?.architecture).toBe(arch.id);

      const report = validateRobotAssembly({
        parts: state.parts,
        connections: state.connections,
        foundation: state.foundation,
      });
      expect(report.errors).toEqual([]);
    }
  });

  it("11. loads legacy saved project without materialId, wallThicknessM, or rideHeightM safely without resetting user geometry", () => {
    const baseCfg = createDefaultProceduralFoundationConfig("perimeter-frame", {
      length: 1.85,
      width: 1.35,
      height: 0.3,
    });
    const foundationInput = {
      modelId: "standard-rectangular" as const,
      length: 1.85,
      width: 1.35,
      height: 0.3,
      includeTopPlate: false,
      includeFrontCover: false,
      confirmed: true,
      procedural: baseCfg,
    };
    const generated = generateProceduralFoundationAssembly(foundationInput);
    const customRail = generated.memberParts.find(
      (p) => p.id === "foundation-member-left-rail"
    )!;
    const tweakedParts: RobotPart[] = [
      generated.rootPart,
      ...generated.memberParts,
    ].map((p) =>
      p.id === "foundation-member-left-rail"
        ? {
            ...p,
            position: [0.05, p.position[1], p.position[2]] as [
              number,
              number,
              number,
            ],
          }
        : p
    );

    const tweakedConnections = generated.memberConnections.map((c) =>
      c.childId === "foundation-member-left-rail"
        ? {
            ...c,
            relativePosition: [0.05, c.relativePosition[1], c.relativePosition[2]] as [
              number,
              number,
              number,
            ],
          }
        : c
    );

    // Strip F2 fields to emulate a legacy saved file
    const legacyProcedural = { ...baseCfg } as Record<string, unknown>;
    delete legacyProcedural.materialId;
    delete legacyProcedural.wallThicknessM;

    const payload = {
      format: PROJECT_FORMAT_ID,
      schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION,
      metadata: {
        name: "Legacy F1 Save",
        createdAtIso: "2026-01-01T00:00:00.000Z",
        updatedAtIso: "2026-01-01T00:00:00.000Z",
        appName: "Robot Wars",
      },
      build: {
        stage: "foundation" as const,
        foundationId: "foundation-chassis",
        foundation: {
          modelId: "standard-rectangular" as const,
          length: 1.85,
          width: 1.35,
          height: 0.3,
          includeTopPlate: false,
          includeFrontCover: false,
          confirmed: true,
          procedural: legacyProcedural,
        },
        parts: tweakedParts,
        connections: tweakedConnections,
        drivetrain: {
          type: "differential-2" as const,
          left: [null],
          right: [null],
          mappingCustomized: false,
        },
        hiddenPartIds: [],
        selectedId: customRail.id,
      },
      electrical: { connections: [] },
      simulation: { selectedArenaId: "open-arena" },
      assets: [],
    };

    const parsed = parseAndValidateRobotProject(JSON.stringify(payload));
    expect(parsed.success).toBe(true);
    expect(parsed.project).not.toBeNull();
    if (!parsed.project) return;

    importProjectIntoStore(parsed.project);
    const loadedState = useRobotStore.getState();
    expect(loadedState.foundation?.length).toBeCloseTo(1.85, 4);
    expect(loadedState.foundation?.width).toBeCloseTo(1.35, 4);
    expect(
      resolveFoundationRideHeightM(loadedState.foundation)
    ).toBeCloseTo(DEFAULT_FOUNDATION_RIDE_HEIGHT_M, 4);
    expect(loadedState.foundation?.procedural?.materialId).toBe(
      "aluminum-6061"
    );
    expect(loadedState.foundation?.procedural?.wallThicknessM).toBeGreaterThan(
      0
    );
    expect(
      loadedState.parts.find((p) => p.id === customRail.id)?.position[0]
    ).toBeCloseTo(0.05, 5);
  });

  it("12. enforces precision collision tolerance instead of blanket structural exemptions while permitting clean seams", () => {
    const store = useRobotStore.getState();
    store.configureProceduralFoundation({
      railWidth: 0.05,
      railHeight: 0.05,
    });
    const state = useRobotStore.getState();
    // Clean default procedural assembly has zero structural interference warnings
    const cleanReport = validateRobotAssembly({
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
    });
    expect(
      cleanReport.warnings.some((d) => d.code === "component-overlap")
    ).toBe(false);

    // Move right rail deep into crossmembers / left rail by > 4 cm -> MUST trigger interference warning (not blanket-exempt!)
    const leftRail = state.parts.find(
      (p) => p.id === "foundation-member-left-rail"
    )!;
    const overlappingParts = state.parts.map((p) =>
      p.id === "foundation-member-right-rail"
        ? {
            ...p,
            position: [...leftRail.position] as [number, number, number],
          }
        : p
    );
    const overlapReport = validateRobotAssembly({
      parts: overlappingParts,
      connections: state.connections,
      foundation: state.foundation,
    });
    expect(
      overlapReport.warnings.some((d) => d.code === "component-overlap")
    ).toBe(true);
  });

  it("13. preserves F1 battery, controller, top-plate, front-cover, and bracket connections across F2 material/profile/rideHeight changes", () => {
    const store = useRobotStore.getState();
    store.setFoundationOptions({ includeTopPlate: true, includeFrontCover: true });
    store.confirmFoundation();
    store.installBattery("standard-lipo");
    store.installController("arduino-uno");
    const bracketId = store.addStructuralPart("l-bracket", {
      parentId: "foundation-top-plate",
      parentInterfaceId: "plate-top",
    });

    const bat = useRobotStore.getState().parts.find((p) => p.type === "Battery")!;
    const customBatPos: [number, number, number] = [0.22, bat.position[1], -0.25];
    store.updatePartTransform(bat.id, customBatPos, [0, 0.35, 0]);

    // Apply multiple F2 engineering mutations
    store.configureProceduralFoundation({
      materialId: "steel-mild",
      railProfile: "c-channel",
      wallThicknessM: 0.006,
    });
    store.setFoundationOptions({ rideHeightM: 0.075 });

    const after = useRobotStore.getState();
    expect(after.parts.find((p) => p.id === "foundation-top-plate")).toBeDefined();
    expect(after.parts.find((p) => p.id === "foundation-front-cover")).toBeDefined();
    expect(after.parts.find((p) => p.id === bracketId)).toBeDefined();
    const afterBat = after.parts.find((p) => p.id === bat.id)!;
    // Custom horizontal XZ preserved cleanly
    expect(afterBat.position[0]).toBeCloseTo(0.22, 3);
    expect(afterBat.position[2]).toBeCloseTo(-0.25, 3);
    expect(afterBat.rotation[1]).toBeCloseTo(0.35, 3);
    expect(
      after.connections.some((c) => c.id === "conn-foundation-top-plate")
    ).toBe(true);
    expect(
      after.connections.some((c) => c.id === "conn-foundation-front-cover")
    ).toBe(true);
  });
});
