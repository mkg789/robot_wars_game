import { beforeEach, describe, expect, it } from "vitest";
import { useRobotStore } from "../../../store/robotStore";
import { batteryCatalogue } from "../data/batteryCatalogue";
import { controllerCatalogue } from "../data/controllerCatalogue";
import {
  DEFAULT_TOP_PLATE_THICKNESS_M,
  TOP_PLATE_STANDOFF_GAP_M,
  getFoundationTopSurfaceWorldY,
  resolveTopPlateThicknessM,
} from "./geometryAdapters";
import {
  createBatteryPart,
  createControllerPart,
} from "../../../store/assemblyStoreHelpers";
import { validateRobotAssembly } from "./assemblyValidation";
import { resolveChassisMountingSurfaces } from "./componentPlacement3D";
import { resolvePartMountingInterfaces } from "./mountingInterfaces";
import { parseAndValidateRobotProject } from "../../persistence/logic/projectSerialization";
import {
  CURRENT_PROJECT_SCHEMA_VERSION,
  PROJECT_FORMAT_ID,
} from "../../persistence/types/project.types";
import { importProjectIntoStore } from "../../../store/projectStoreAdapter";

describe("F1: Foundation Data Preservation & Assembly Graph Integrity", () => {
  beforeEach(() => {
    useRobotStore.getState().startNewBuild();
    useRobotStore.getState().confirmFoundation();
  });

  it("1 & 2. preserves every Battery and Controller instance and their custom transforms across foundation resize", () => {
    const store = useRobotStore.getState();
    store.installBattery("standard-lipo");
    store.installController("arduino-uno");

    const bat1 = useRobotStore.getState().parts.find((p) => p.type === "Battery")!;
    const ctrl1 = useRobotStore.getState().parts.find((p) => p.type === "Controller")!;

    // Move battery 1 to a custom transform & install a second battery + controller in the assembly
    const bat1CustomPos: [number, number, number] = [0.42, bat1.position[1], -0.35];
    const bat1CustomRot: [number, number, number] = [0, Math.PI / 4, 0];
    store.updatePartTransform(bat1.id, bat1CustomPos, bat1CustomRot);

    const fBefore = useRobotStore.getState().foundation!;
    const bat2Id = "battery-aux-2";
    const bat2ConnId = "conn-battery-aux-2";
    const bat2Def = batteryCatalogue[1] ?? batteryCatalogue[0];
    const bat2CustomPos: [number, number, number] = [-0.48, bat1.position[1], 0.31];
    const bat2CustomRot: [number, number, number] = [0, -Math.PI / 6, 0];
    const bat2Part = {
      ...createBatteryPart(bat2Def, bat2Id, fBefore, bat2ConnId),
      position: bat2CustomPos,
      rotation: bat2CustomRot,
    };

    const ctrl2Id = "controller-aux-2";
    const ctrl2ConnId = "conn-controller-aux-2";
    const ctrl2Def = controllerCatalogue.find((c) => c.id === "esp32-devkit")!;
    const ctrl2CustomPos: [number, number, number] = [0.25, ctrl1.position[1], -0.28];
    const ctrl2CustomRot: [number, number, number] = [0, Math.PI / 3, 0];
    const ctrl2Part = {
      ...createControllerPart(ctrl2Def, ctrl2Id, fBefore, ctrl2ConnId),
      position: ctrl2CustomPos,
      rotation: ctrl2CustomRot,
    };

    useRobotStore.setState((s) => ({
      parts: [...s.parts, bat2Part, ctrl2Part],
      connections: [
        ...s.connections,
        {
          id: bat2ConnId,
          sourceId: "foundation-chassis",
          targetId: bat2Id,
          parentId: "foundation-chassis",
          childId: bat2Id,
          parentMountPointId: "foundation-top-center",
          childMountPointId: "component-base",
          relativePosition: [
            bat2CustomPos[0],
            bat2CustomPos[1] - fBefore.height * 0.5,
            bat2CustomPos[2],
          ],
          relativeRotation: bat2CustomRot,
          type: "Mechanical",
        },
        {
          id: ctrl2ConnId,
          sourceId: "foundation-chassis",
          targetId: ctrl2Id,
          parentId: "foundation-chassis",
          childId: ctrl2Id,
          parentMountPointId: "foundation-top-center",
          childMountPointId: "component-base",
          relativePosition: [
            ctrl2CustomPos[0],
            ctrl2CustomPos[1] - fBefore.height * 0.5,
            ctrl2CustomPos[2],
          ],
          relativeRotation: ctrl2CustomRot,
          type: "Mechanical",
        },
      ],
    }));

    // Resize chassis length & width + toggle front cover
    useRobotStore.getState().updateFoundationDimensions({ length: 2.8, width: 1.9 });
    useRobotStore.getState().setFoundationOptions({ includeFrontCover: true });

    const after = useRobotStore.getState();
    expect(after.parts.filter((p) => p.type === "Battery")).toHaveLength(2);
    expect(after.parts.filter((p) => p.type === "Controller")).toHaveLength(2);

    const nextBat1 = after.parts.find((p) => p.id === bat1.id)!;
    const nextBat2 = after.parts.find((p) => p.id === bat2Id)!;
    const nextCtrl1 = after.parts.find((p) => p.id === ctrl1.id)!;
    const nextCtrl2 = after.parts.find((p) => p.id === ctrl2Id)!;

    expect(nextBat1.position).toEqual(bat1CustomPos);
    expect(nextBat1.rotation[1]).toBeCloseTo(bat1CustomRot[1], 5);
    expect(nextBat2.position[0]).toBeCloseTo(bat2CustomPos[0], 5);
    expect(nextBat2.position[1]).toBeCloseTo(bat2CustomPos[1], 5);
    expect(nextBat2.position[2]).toBeCloseTo(bat2CustomPos[2], 5);
    expect(nextBat2.rotation[1]).toBeCloseTo(-Math.PI / 6, 5);
    expect(nextCtrl2.position[0]).toBeCloseTo(ctrl2CustomPos[0], 5);
    expect(nextCtrl2.position[1]).toBeCloseTo(ctrl2CustomPos[1], 5);
    expect(nextCtrl2.position[2]).toBeCloseTo(ctrl2CustomPos[2], 5);
    expect(nextCtrl2.rotation[1]).toBeCloseTo(Math.PI / 3, 5);

    // Unmoved parametric controller adapts cleanly to new width while remaining mounted
    const ctrlDef = controllerCatalogue.find((c) => c.id === "arduino-uno")!;
    expect(nextCtrl1.position[2]).toBeCloseTo(
      Math.min(0.25, after.foundation!.width * 0.2),
      4
    );
    expect(nextCtrl1.position[1]).toBeCloseTo(
      getFoundationTopSurfaceWorldY(after.foundation!) + ctrlDef.dimensions.height * 0.5,
      4
    );
  });

  it("3. preserves components attached to foundation-top-plate and foundation-front-cover (and detaches safely without deleting when disabled)", () => {
    const store = useRobotStore.getState();
    store.setFoundationOptions({ includeTopPlate: true, includeFrontCover: true });
    store.confirmFoundation();

    store.installBattery("standard-lipo");
    const battery = useRobotStore.getState().parts.find((p) => p.type === "Battery")!;
    expect(store.attachPart(battery.id, "foundation-top-plate", "mount-top", "component-base")).toBe(true);
    const customBatPos: [number, number, number] = [
      0.32,
      useRobotStore.getState().parts.find((p) => p.id === battery.id)!.position[1],
      -0.22,
    ];
    store.updatePartTransform(battery.id, customBatPos, [0, 0.25, 0]);

    const bumperBracketId = store.addStructuralPart("l-bracket", {
      parentId: "foundation-front-cover",
    })!;
    expect(bumperBracketId).toBeTruthy();

    // Resizing chassis while keeping top plate & front cover retains non-root parent connections & transforms
    store.updateFoundationDimensions({ length: 2.5, width: 1.7, height: 0.45 });
    const afterResize = useRobotStore.getState();

    const resizedBat = afterResize.parts.find((p) => p.id === battery.id)!;
    const resizedBracket = afterResize.parts.find((p) => p.id === bumperBracketId)!;
    expect(resizedBat).toBeDefined();
    expect(resizedBracket).toBeDefined();
    expect(
      afterResize.connections.find((c) => c.childId === battery.id)?.parentId
    ).toBe("foundation-top-plate");
    expect(
      afterResize.connections.find((c) => c.childId === bumperBracketId)?.parentId
    ).toBe("foundation-front-cover");
    // Top plate moved +0.10m upward with height change (0.35 -> 0.45); child rode with it cleanly!
    expect(resizedBat.position[0]).toBeCloseTo(0.32, 4);
    expect(resizedBat.position[1]).toBeCloseTo(customBatPos[1] + 0.1, 4);
    expect(resizedBat.position[2]).toBeCloseTo(-0.22, 4);
    expect(resizedBat.rotation[1]).toBeCloseTo(0.25, 5);

    // Disabling top plate & front cover detaches children cleanly WITHOUT deleting them
    store.setFoundationOptions({ includeTopPlate: false, includeFrontCover: false });
    const afterDisable = useRobotStore.getState();
    const detachedBat = afterDisable.parts.find((p) => p.id === battery.id);
    const detachedBracket = afterDisable.parts.find((p) => p.id === bumperBracketId);
    expect(detachedBat).toBeDefined();
    expect(detachedBracket).toBeDefined();
    expect(detachedBat?.parentAttachmentId).toBeUndefined();
    expect(detachedBracket?.parentAttachmentId).toBeUndefined();
    expect(detachedBat?.position[0]).toBeCloseTo(0.32, 4);
  });

  it("4. preserves components attached to procedural members across rebuilds", () => {
    const store = useRobotStore.getState();
    store.resetProceduralFoundation("t-slot-frame");
    store.configureProceduralFoundation({ crossmemberCount: 3 });
    store.confirmFoundation();

    const cross1 = useRobotStore
      .getState()
      .parts.find((p) => p.id === "foundation-member-cross-1")!;
    const cross3 = useRobotStore
      .getState()
      .parts.find((p) => p.id === "foundation-member-cross-3")!;
    expect(cross1).toBeDefined();
    expect(cross3).toBeDefined();

    const plateOnCross1 = store.addStructuralPart("flat-plate", {
      parentId: cross1.id,
    })!;
    const plateOnCross3 = store.addStructuralPart("flat-plate", {
      parentId: cross3.id,
    })!;

    // Reduce crossmembers from 3 to 1 (cross-1 stays, cross-3 is removed)
    store.configureProceduralFoundation({ crossmemberCount: 1 });
    const after = useRobotStore.getState();

    const survivingAttached = after.parts.find((p) => p.id === plateOnCross1);
    const detachedFromRemovedMember = after.parts.find((p) => p.id === plateOnCross3);
    expect(survivingAttached).toBeDefined();
    expect(detachedFromRemovedMember).toBeDefined();
    expect(
      after.connections.find((c) => c.childId === plateOnCross1)?.parentId
    ).toBe(cross1.id);
    expect(detachedFromRemovedMember?.parentAttachmentId).toBeUndefined();
  });

  it("5. preserves structural bracket custom positions and rotations across foundation resize", () => {
    const store = useRobotStore.getState();
    const bracketId = store.addStructuralPart("l-bracket", {
      parentId: "foundation-chassis",
      parentInterfaceId: "foundation-top-center",
    })!;

    const bracket = useRobotStore.getState().parts.find((p) => p.id === bracketId)!;
    const customPos: [number, number, number] = [0.64, bracket.position[1], 0.48];
    const customRot: [number, number, number] = [0, Math.PI / 5, 0];
    store.updatePartTransform(bracketId, customPos, customRot);

    // Resize chassis length & width — bracket must NOT snap back to foundation-top-center!
    store.updateFoundationDimensions({ length: 2.9, width: 2.1 });
    const after = useRobotStore.getState();
    const updatedBracket = after.parts.find((p) => p.id === bracketId)!;

    expect(updatedBracket.position[0]).toBeCloseTo(customPos[0], 5);
    expect(updatedBracket.position[1]).toBeCloseTo(customPos[1], 5);
    expect(updatedBracket.position[2]).toBeCloseTo(customPos[2], 5);
    expect(updatedBracket.rotation[1]).toBeCloseTo(customRot[1], 5);
  });

  it("6 & 7. gives top plate and front cover valid non-cyclic RobotConnections and configurable independent thickness", () => {
    const store = useRobotStore.getState();
    store.setFoundationOptions({ includeTopPlate: true, includeFrontCover: true });
    store.confirmFoundation();

    let state = useRobotStore.getState();
    const topPlate = state.parts.find((p) => p.id === "foundation-top-plate")!;
    const frontCover = state.parts.find((p) => p.id === "foundation-front-cover")!;

    expect(topPlate.size[1]).toBeCloseTo(DEFAULT_TOP_PLATE_THICKNESS_M, 5);
    expect(topPlate.geometry?.shape === "box" ? topPlate.geometry.height : 0).toBeCloseTo(
      DEFAULT_TOP_PLATE_THICKNESS_M,
      5
    );

    const topConn = state.connections.find((c) => c.childId === "foundation-top-plate")!;
    const coverConn = state.connections.find((c) => c.childId === "foundation-front-cover")!;
    expect(topConn).toBeDefined();
    expect(coverConn).toBeDefined();
    expect(topConn.parentId).toBe("foundation-chassis");
    expect(coverConn.parentId).toBe("foundation-chassis");
    expect(topPlate.parentAttachmentId).toBe(topConn.id);
    expect(frontCover.parentAttachmentId).toBe(coverConn.id);

    // Thickness stays independent from chassis height, and mounting surfaces + collision geometry agree
    store.updateFoundationDimensions({ height: 0.55 });
    store.setFoundationOptions({ topPlateThickness: 0.015 });
    store.confirmFoundation();

    state = useRobotStore.getState();
    const updatedTopPlate = state.parts.find((p) => p.id === "foundation-top-plate")!;
    expect(resolveTopPlateThicknessM(state.foundation)).toBeCloseTo(0.015, 5);
    expect(updatedTopPlate.size[1]).toBeCloseTo(0.015, 5);
    expect(updatedTopPlate.position[1]).toBeCloseTo(
      0.55 + TOP_PLATE_STANDOFF_GAP_M + 0.015 * 0.5,
      5
    );

    const surfaces = resolveChassisMountingSurfaces(
      state.foundation,
      state.parts.find((p) => p.id === "foundation-chassis")
    );
    const topSurface = surfaces.find((s) => s.id === "surface-top")!;
    expect(topSurface.center[1]).toBeCloseTo(
      updatedTopPlate.position[1] + updatedTopPlate.size[1] * 0.5,
      5
    );
    const chassisTopIface = resolvePartMountingInterfaces(
      state.parts.find((p) => p.id === "foundation-chassis")!,
      state.foundation
    ).find((i) => i.id === "foundation-top-center")!;
    expect(chassisTopIface.position[1]).toBeCloseTo(
      0.55 * 0.5 + TOP_PLATE_STANDOFF_GAP_M + 0.015,
      5
    );

    // Toggle options repeatedly & verify no duplicate/cyclic connections or unattached errors
    store.setFoundationOptions({ includeTopPlate: false });
    store.setFoundationOptions({ includeTopPlate: true, includeFrontCover: true });
    store.selectFoundationModel("long-frame");
    store.confirmFoundation();

    const finalState = useRobotStore.getState();
    const childIds = finalState.connections.map((c) => c.childId ?? c.targetId);
    expect(new Set(childIds).size).toBe(childIds.length);
    const report = validateRobotAssembly({
      parts: finalState.parts,
      connections: finalState.connections,
      foundation: finalState.foundation,
    });
    expect(
      report.diagnostics.filter((d) => d.code === "unattached-part")
    ).toHaveLength(0);
    expect(report.errors).toHaveLength(0);
  });

  it("8. preserves selectedId across foundation rebuilds and falls back to foundation-chassis only if deleted", () => {
    const store = useRobotStore.getState();
    store.installBattery("standard-lipo");
    const battery = useRobotStore.getState().parts.find((p) => p.type === "Battery")!;

    store.setSelectedId(battery.id);
    store.updateFoundationDimensions({ length: 2.35 });
    expect(useRobotStore.getState().selectedId).toBe(battery.id);

    // Selecting top plate & keeping it preserves selection
    store.setSelectedId("foundation-top-plate");
    store.updateFoundationDimensions({ width: 1.75 });
    expect(useRobotStore.getState().selectedId).toBe("foundation-top-plate");

    // Removing the currently selected foundation-top-plate falls back cleanly to foundation-chassis
    store.setFoundationOptions({ includeTopPlate: false });
    expect(useRobotStore.getState().selectedId).toBe("foundation-chassis");
  });

  it("9. loads legacy saved foundation projects (without topPlateThickness or top-plate/front-cover connections) cleanly", () => {
    const batDef = batteryCatalogue[0];
    const legacyTopCenterY = 0.35 + 0.09; // legacy 0.35m height + 0.09m offset (0.12m plate)
    const legacyBatteryCenterY = 0.35 + 0.15 + batDef.dimensions.height * 0.5;

    const legacyPayload = {
      format: PROJECT_FORMAT_ID,
      schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION,
      metadata: {
        name: "Legacy Saved Bot",
        createdAtIso: "2026-01-01T00:00:00.000Z",
        updatedAtIso: "2026-01-01T00:00:00.000Z",
        appName: "Robot Wars",
      },
      build: {
        stage: "battery",
        foundationId: "foundation-chassis",
        foundation: {
          modelId: "standard-rectangular",
          length: 2.0,
          width: 1.5,
          height: 0.35,
          includeTopPlate: true,
          includeFrontCover: true,
          confirmed: true,
        },
        parts: [
          {
            id: "foundation-chassis",
            name: "Standard Rectangular",
            type: "Structural Block",
            position: [0, 0.175, 0],
            rotation: [0, 0, 0],
            size: [2.0, 0.35, 1.5],
            color: "#475569",
            mass: 3.15,
            massKg: 3.15,
            geometry: { shape: "box", length: 2.0, height: 0.35, width: 1.5 },
          },
          {
            id: "foundation-top-plate",
            name: "Top Structural Plate",
            type: "Armor Plate",
            position: [0, legacyTopCenterY, 0],
            rotation: [0, 0, 0],
            size: [1.64, 0.12, 1.17],
            color: "#64748b",
            mass: 0.54,
            massKg: 0.54,
            geometry: { shape: "box", length: 1.64, height: 0.12, width: 1.17 },
          },
          {
            id: "foundation-front-cover",
            name: "Front Protective Cover",
            type: "Front Bumper",
            position: [1.06, 0.175, 0],
            rotation: [0, 0, 0],
            size: [0.12, 0.1925, 1.35],
            color: "#f59e0b",
            mass: 0.063,
            massKg: 0.063,
            geometry: { shape: "box", length: 0.12, height: 0.1925, width: 1.35 },
          },
          {
            id: "bat-legacy",
            name: batDef.name,
            type: "Battery",
            batteryCatalogueId: batDef.id,
            position: [0, legacyBatteryCenterY, 0],
            rotation: [0, 0, 0],
            size: [
              batDef.dimensions.length,
              batDef.dimensions.height,
              batDef.dimensions.width,
            ],
            color: batDef.color,
            mass: batDef.weight,
            massKg: batDef.massKg,
            parentAttachmentId: "conn-bat-legacy",
            geometry: structuredClone(batDef.geometry),
          },
        ],
        connections: [
          {
            id: "conn-bat-legacy",
            sourceId: "foundation-chassis",
            targetId: "bat-legacy",
            parentId: "foundation-chassis",
            childId: "bat-legacy",
            parentMountPointId: "foundation-chassis",
            childMountPointId: "battery-mount:bat-legacy",
            relativePosition: [0, legacyBatteryCenterY - 0.175, 0],
            relativeRotation: [0, 0, 0],
            type: "Mechanical",
          },
        ],
        drivetrain: {
          type: "differential-2",
          left: [null],
          right: [null],
          mappingCustomized: false,
        },
        hiddenPartIds: [],
        selectedId: "foundation-chassis",
      },
      electrical: { connections: [] },
      simulation: { selectedArenaId: "open-arena" },
      assets: [],
    };

    const parsed = parseAndValidateRobotProject(JSON.stringify(legacyPayload));
    expect(parsed.success).toBe(true);
    expect(parsed.project).not.toBeNull();
    if (!parsed.project) return;

    importProjectIntoStore(parsed.project);
    const loaded = useRobotStore.getState();

    // Legacy 0.12m thickness and positions are preserved, AND valid connections are synthesized
    expect(loaded.foundation?.topPlateThickness).toBeCloseTo(0.12, 5);
    const loadedTop = loaded.parts.find((p) => p.id === "foundation-top-plate")!;
    const loadedCover = loaded.parts.find((p) => p.id === "foundation-front-cover")!;
    const loadedBat = loaded.parts.find((p) => p.id === "bat-legacy")!;
    expect(loadedTop.position[1]).toBeCloseTo(legacyTopCenterY, 5);
    expect(loadedCover.position[0]).toBeCloseTo(1.06, 5);
    expect(loadedBat.position[1]).toBeCloseTo(legacyBatteryCenterY, 5);
    expect(
      loaded.connections.some(
        (c) => c.parentId === "foundation-chassis" && c.childId === "foundation-top-plate"
      )
    ).toBe(true);
    expect(
      loaded.connections.some(
        (c) => c.parentId === "foundation-chassis" && c.childId === "foundation-front-cover"
      )
    ).toBe(true);

    const report = validateRobotAssembly({
      parts: loaded.parts,
      connections: loaded.connections,
      foundation: loaded.foundation,
    });
    expect(
      report.diagnostics.filter((d) => d.code === "unattached-part")
    ).toHaveLength(0);
    expect(report.errors).toHaveLength(0);
  });
});
