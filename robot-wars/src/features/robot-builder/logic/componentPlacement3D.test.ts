import { beforeEach, describe, expect, it } from "vitest";
import { Euler, Vector3 } from "three";

import { useRobotStore } from "../../../store/robotStore";
import {
  applyRingRotationDelta,
  beginComponentDragSession,
  canCommitComponentPlacement,
  computeRotatedBoxHalfExtents,
  evaluateLiveComponentPlacement,
  getEffectiveContactHalfExtents,
  isScalableComponent,
  projectCursorToComponentPosition,
  resolveChassisMountingSurfaces,
  resolveComponentPlacementProfile,
  resolveComponentSnapTargets,
  resolveImportedFoundationSeatedPosition,
  resolveResetPartTransform,
} from "./componentPlacement3D";
import {
  getPresetCameraFocusFrame,
  shouldAllowPartGizmo,
} from "./viewportFocus";
import { validateRobotAssembly } from "./assemblyValidation";
import {
  DEFAULT_TOP_PLATE_THICKNESS_M,
  TOP_PLATE_STANDOFF_GAP_M,
  getFoundationGeometryDescriptor,
  getFoundationTopSurfaceWorldY,
  getPartBoxExtents,
} from "./geometryAdapters";

describe("Reusable 3D Component Placement & Camera Presets", () => {
  beforeEach(() => {
    useRobotStore.getState().startNewBuild();
    useRobotStore.getState().updateFoundationDimensions({
      length: 2.0,
      width: 1.5,
      height: 0.35,
    });
    useRobotStore.getState().confirmFoundation();
  });

  it("classifies fixed chassis & shaft-locked wheels as protected and all other components as movable", () => {
    const store = useRobotStore.getState();
    store.installBattery("standard-lipo");
    store.installController("arduino-uno");
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();

    const motor = useRobotStore.getState().parts.find((p) => p.type === "Motor")!;
    useRobotStore.getState().selectWheelCatalogueItem("standard-rubber");
    useRobotStore.getState().assignWheel(motor.id);

    const state = useRobotStore.getState();
    const chassis = state.parts.find((p) => p.id === "foundation-chassis")!;
    const topPlate = state.parts.find((p) => p.id === "foundation-top-plate")!;
    const battery = state.parts.find((p) => p.type === "Battery")!;
    const controller = state.parts.find((p) => p.type === "Controller")!;
    const attachedWheel = state.parts.find((p) => p.type === "Wheel")!;

    expect(resolveComponentPlacementProfile(chassis, state.connections).isMovable).toBe(false);
    expect(resolveComponentPlacementProfile(topPlate, state.connections).isMovable).toBe(false);
    expect(resolveComponentPlacementProfile(attachedWheel, state.connections).isMovable).toBe(false);

    expect(resolveComponentPlacementProfile(motor, state.connections).isMovable).toBe(true);
    expect(resolveComponentPlacementProfile(battery, state.connections).isMovable).toBe(true);
    expect(resolveComponentPlacementProfile(controller, state.connections).isMovable).toBe(true);

    // Unattached standalone wheel is movable
    expect(
      resolveComponentPlacementProfile(
        { ...attachedWheel, id: "standalone-wheel" },
        state.connections
      ).isMovable
    ).toBe(true);
  });

  it("activates Free Drag mode automatically when adding battery, controller, or structural parts", () => {
    const store = useRobotStore.getState();
    store.setTransformMode("select");
    store.installBattery("standard-lipo");
    expect(useRobotStore.getState().transformMode).toBe("translate");
    expect(useRobotStore.getState().moveAxis).toBe("free");

    store.setTransformMode("select");
    store.installController("arduino-uno");
    expect(useRobotStore.getState().transformMode).toBe("translate");

    store.setTransformMode("select");
    store.addStructuralPart("l-bracket");
    expect(useRobotStore.getState().transformMode).toBe("translate");
    expect(useRobotStore.getState().moveAxis).toBe("free");
  });

  it("projects non-motor components onto top mounting plate and supports deck mounting-hole snap targets", () => {
    const store = useRobotStore.getState();
    store.installBattery("standard-lipo");
    const state = useRobotStore.getState();
    const battery = state.parts.find((p) => p.type === "Battery")!;
    const chassis = state.parts.find((p) => p.id === "foundation-chassis")!;

    const snapTargets = resolveComponentSnapTargets(battery, state.foundation, chassis);
    expect(snapTargets.some((t) => t.kind === "hole")).toBe(true);
    expect(snapTargets.some((t) => t.kind === "interface")).toBe(true);

    const origin: [number, number, number] = [0.22, 3.0, -0.11];
    const dir = new Vector3(0.22, 0, -0.11).sub(new Vector3(...origin)).normalize();
    const session = beginComponentDragSession({
      part: battery,
      rayOrigin: origin,
      rayDirection: [dir.x, dir.y, dir.z],
      cameraDirection: [0, -1, 0],
      moveAxis: "free",
      foundation: state.foundation,
      chassisPart: chassis,
    });
    const projected = projectCursorToComponentPosition({
      session,
      part: battery,
      rayOrigin: origin,
      rayDirection: [dir.x, dir.y, dir.z],
      cameraDirection: [0, -1, 0],
      foundation: state.foundation,
      chassisPart: chassis,
      snapEnabled: false,
    });

    expect(projected.activeSurfaceId).toBe("surface-top");
    expect(projected.position[0]).toBeCloseTo(0.22, 3);
    expect(projected.position[2]).toBeCloseTo(-0.11, 3);
  });

  it("distinguishes advisory restricted-surface warnings (commit allowed) from hard physical collisions (commit blocked)", () => {
    const store = useRobotStore.getState();
    store.installBattery("standard-lipo");
    store.installController("arduino-uno");

    const state = useRobotStore.getState();
    const battery = state.parts.find((p) => p.type === "Battery")!;
    const controller = state.parts.find((p) => p.type === "Controller")!;
    const chassis = state.parts.find((p) => p.id === "foundation-chassis")!;
    const topSurface = resolveChassisMountingSurfaces(state.foundation, chassis).find(
      (s) => s.id === "surface-top"
    )!;

    // 1. Valid placement away from controller on top plate
    const validEval = evaluateLiveComponentPlacement({
      part: {
        ...battery,
        position: [-0.35, topSurface.center[1] + battery.size[1] * 0.5 + 0.02, 0.25],
      },
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
      activeSurfaceId: "surface-top",
    });
    expect(validEval.status).toBe("valid");
    expect(canCommitComponentPlacement(validEval)).toBe(true);

    // 2. Placing electronics on exterior side surface -> warning (allowed to explore and commit)
    const warnEval = evaluateLiveComponentPlacement({
      part: {
        ...battery,
        position: [0.1, topSurface.center[1] + battery.size[1] * 0.5 + 0.02, 1.05],
      },
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
      activeSurfaceId: "surface-left",
    });
    expect(warnEval.status).toBe("warning");
    expect(warnEval.hardBlocked).toBe(false);
    expect(canCommitComponentPlacement(warnEval)).toBe(true);

    // 3. Overlapping another installed component -> hard error (preview visible, commit blocked)
    const collisionEval = evaluateLiveComponentPlacement({
      part: {
        ...battery,
        position: [...controller.position],
      },
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
      activeSurfaceId: "surface-top",
    });
    expect(collisionEval.status).toBe("error");
    expect(collisionEval.hardBlocked).toBe(true);
    expect(collisionEval.collidingPartIds).toContain(controller.id);
    expect(canCommitComponentPlacement(collisionEval)).toBe(false);
  });

  it("computes directional camera preset focus frames for Iso, Top, Bottom, Front, Rear, and Side views", () => {
    const parts = useRobotStore.getState().parts;
    const iso = getPresetCameraFocusFrame(parts, "iso")!;
    const top = getPresetCameraFocusFrame(parts, "top")!;
    const bottom = getPresetCameraFocusFrame(parts, "bottom")!;
    const front = getPresetCameraFocusFrame(parts, "front")!;
    const rear = getPresetCameraFocusFrame(parts, "rear")!;
    const side = getPresetCameraFocusFrame(parts, "side")!;

    expect(iso.direction).toEqual([0.85, 0.72, 1]);
    expect(top.direction![1]).toBe(1);
    expect(bottom.direction![1]).toBe(-1);
    expect(front.direction![0]).toBe(1);
    expect(rear.direction![0]).toBe(-1);
    expect(side.direction![2]).toBe(1);
  });

  it("V1: preserves grab offset on large plates/bumpers & recessed motors and handles continuous fallback transitions", () => {
    const store = useRobotStore.getState();
    store.addPart("Armor Plate");
    const plate = useRobotStore.getState().parts.find((p) => p.type === "Armor Plate" && !p.id.startsWith("foundation-"))!;
    const state = useRobotStore.getState();
    const chassis = state.parts.find((p) => p.id === "foundation-chassis")!;
    const topSurface = resolveChassisMountingSurfaces(state.foundation, chassis).find(
      (s) => s.id === "surface-top"
    )!;
    const seatedY = topSurface.center[1] + plate.size[1] * 0.5;
    store.updatePartPosition(plate.id, [0, seatedY, 0]);
    const seatedPlate = useRobotStore.getState().parts.find((p) => p.id === plate.id)!;

    // Grab corner of the 1.5m Armor Plate (0.55m X, 0.30m Z off center)
    const grabOrigin: [number, number, number] = [0.55, 3.0, 0.3];
    const downDir = new Vector3(0.55, topSurface.center[1], 0.3)
      .sub(new Vector3(...grabOrigin))
      .normalize();
    let session = beginComponentDragSession({
      part: seatedPlate,
      rayOrigin: grabOrigin,
      rayDirection: [downDir.x, downDir.y, downDir.z],
      cameraDirection: [0, -1, 0],
      moveAxis: "free",
      foundation: state.foundation,
      chassisPart: chassis,
    });

    // Zero pixel-1 jump when pointer fires at grab corner
    const p0 = projectCursorToComponentPosition({
      session,
      part: seatedPlate,
      rayOrigin: grabOrigin,
      rayDirection: [downDir.x, downDir.y, downDir.z],
      cameraDirection: [0, -1, 0],
      foundation: state.foundation,
      chassisPart: chassis,
      snapEnabled: false,
    });
    expect(p0.position[0]).toBeCloseTo(0, 3);
    expect(p0.position[2]).toBeCloseTo(0, 3);
    session = p0.nextSession;

    // Move 0.15m in X -> center moves +0.15m cleanly, then move beyond chassis edge cleanly without sudden jump
    const p1Origin: [number, number, number] = [0.7, 3.0, 0.3];
    const p1 = projectCursorToComponentPosition({
      session,
      part: seatedPlate,
      rayOrigin: p1Origin,
      rayDirection: [downDir.x, downDir.y, downDir.z],
      cameraDirection: [0, -1, 0],
      foundation: state.foundation,
      chassisPart: chassis,
      snapEnabled: false,
    });
    expect(p1.position[0]).toBeCloseTo(0.15, 3);
    session = p1.nextSession;

    const offEdgeOrigin: [number, number, number] = [2.4, 3.0, 0.3];
    const pOff = projectCursorToComponentPosition({
      session,
      part: seatedPlate,
      rayOrigin: offEdgeOrigin,
      rayDirection: [downDir.x, downDir.y, downDir.z],
      cameraDirection: [0, -1, 0],
      foundation: state.foundation,
      chassisPart: chassis,
      snapEnabled: false,
    });
    expect(pOff.position[0]).toBeCloseTo(2.4 - 0.55, 2);
    expect(pOff.position[1]).toBeCloseTo(seatedY, 2);

    // Recessed side motor preserves its zone Z depth without popping outward on initial grab
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();
    const motor = useRobotStore.getState().parts.find((p) => p.type === "Motor")!;
    const sideHitTarget = new Vector3(motor.position[0], motor.position[1], state.foundation!.width * 0.5);
    const sideOrigin = new Vector3(motor.position[0], motor.position[1], 3.0);
    const sideDir = sideHitTarget.clone().sub(sideOrigin).normalize();
    const motorSession = beginComponentDragSession({
      part: motor,
      rayOrigin: [sideOrigin.x, sideOrigin.y, sideOrigin.z],
      rayDirection: [sideDir.x, sideDir.y, sideDir.z],
      cameraDirection: [0, 0, -1],
      moveAxis: "free",
      foundation: state.foundation,
      chassisPart: chassis,
    });
    const mProj = projectCursorToComponentPosition({
      session: motorSession,
      part: motor,
      rayOrigin: [sideOrigin.x + 0.12, sideOrigin.y, sideOrigin.z],
      rayDirection: [sideDir.x, sideDir.y, sideDir.z],
      cameraDirection: [0, 0, -1],
      foundation: state.foundation,
      chassisPart: chassis,
      snapEnabled: false,
    });
    expect(mProj.position[2]).toBeCloseTo(motor.position[2], 3);
    expect(mProj.position[0]).toBeCloseTo(motor.position[0] + 0.12, 3);
  });

  it("V1: distinguishes inner top plate from lower perimeter deck and exempts procedural rail pockets", () => {
    const store = useRobotStore.getState();
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();
    store.installBattery("standard-lipo");

    const state = useRobotStore.getState();
    const chassis = state.parts.find((p) => p.id === "foundation-chassis")!;
    const battery = state.parts.find((p) => p.type === "Battery")!;
    const motor = state.parts.find((p) => p.type === "Motor")!;
    const f = state.foundation!;

    const surfaces = resolveChassisMountingSurfaces(f, chassis, state.parts);
    const innerTop = surfaces.find((s) => s.id === "surface-top")!;
    const lowerDeck = surfaces.find((s) => s.id === "surface-deck")!;
    expect(innerTop.halfSpanU).toBeCloseTo(f.length * 0.5, 4);
    expect(lowerDeck.center[1]).toBeCloseTo(f.height, 4);
    expect(innerTop.center[1]).toBeCloseTo(
      lowerDeck.center[1] + TOP_PLATE_STANDOFF_GAP_M + DEFAULT_TOP_PLATE_THICKNESS_M,
      4
    );

    // Ray in outer perimeter of a framed procedural chassis lands on the full-span top plate
    const rimX = f.length * 0.5 * 0.92;
    const rimOrigin: [number, number, number] = [rimX, 3.0, 0];
    const rimSession = beginComponentDragSession({
      part: battery,
      rayOrigin: rimOrigin,
      rayDirection: [0, -1, 0],
      cameraDirection: [0, -1, 0],
      moveAxis: "free",
      foundation: f,
      chassisPart: chassis,
      structuralParts: state.parts,
    });
    const rimProj = projectCursorToComponentPosition({
      session: rimSession,
      part: battery,
      rayOrigin: rimOrigin,
      rayDirection: [0, -1, 0],
      cameraDirection: [0, -1, 0],
      foundation: f,
      chassisPart: chassis,
      parts: state.parts,
      snapEnabled: false,
    });
    expect(rimProj.activeSurfaceId).toBe("surface-top");
    expect(rimProj.position[1]).toBeCloseTo(
      f.height +
        TOP_PLATE_STANDOFF_GAP_M +
        DEFAULT_TOP_PLATE_THICKNESS_M +
        battery.size[1] * 0.5,
      3
    );

    // Non-procedural preset top plate keeps 0.82L x 0.78W ratio and outer rim falls onto lower deck
    const presetFoundation = { ...f, mode: undefined, procedural: undefined };
    const presetSurfaces = resolveChassisMountingSurfaces(presetFoundation, chassis);
    const presetInnerTop = presetSurfaces.find((s) => s.id === "surface-top")!;
    expect(presetInnerTop.halfSpanU).toBeCloseTo(f.length * 0.5 * 0.82, 4);
    const presetRimSession = beginComponentDragSession({
      part: battery,
      rayOrigin: rimOrigin,
      rayDirection: [0, -1, 0],
      cameraDirection: [0, -1, 0],
      moveAxis: "free",
      foundation: presetFoundation,
      chassisPart: chassis,
    });
    const presetRimProj = projectCursorToComponentPosition({
      session: presetRimSession,
      part: battery,
      rayOrigin: rimOrigin,
      rayDirection: [0, -1, 0],
      cameraDirection: [0, -1, 0],
      foundation: presetFoundation,
      chassisPart: chassis,
      snapEnabled: false,
    });
    expect(presetRimProj.activeSurfaceId).toBe("surface-deck");
    expect(presetRimProj.position[1]).toBeCloseTo(f.height + battery.size[1] * 0.5, 3);

    // Zoned motor inside procedural rail pocket does not false-trigger rail collision error
    const pocketEval = evaluateLiveComponentPlacement({
      part: motor,
      parts: state.parts,
      connections: state.connections,
      foundation: f,
    });
    expect(pocketEval.status).toBe("valid");
    expect(canCommitComponentPlacement(pocketEval)).toBe(true);
  });

  it("V1: applies world-axis quaternion rotation accurately on +-90 deg yawed motors & blocks illegal rotations", () => {
    // Motor yawed +90 deg around Y -> local +X shaft points along -Z world
    const yawedRot: [number, number, number] = [0, Math.PI / 2, 0];
    const rotated = applyRingRotationDelta({
      baseRotation: yawedRot,
      axis: "x",
      deltaAngleRad: Math.PI / 4,
      snapEnabled: false,
    });
    const shaftWorld = new Vector3(1, 0, 0).applyEuler(new Euler(...rotated, "XYZ"));
    // Rotating around World X must leave the shaft's World X component at 0 and lift/tilt purely in Y-Z!
    expect(shaftWorld.x).toBeCloseTo(0, 5);
    expect(Math.abs(shaftWorld.y)).toBeCloseTo(Math.SQRT1_2, 4);
    expect(Math.abs(shaftWorld.z)).toBeCloseTo(Math.SQRT1_2, 4);

    // Hard constraint check rejects rotated sub-floor collision just like translation
    const state = useRobotStore.getState();
    useRobotStore.getState().addStructuralPart("l-bracket");
    const bracket = useRobotStore.getState().parts.find((p) => p.structuralCatalogueId === "l-bracket")!;
    const subFloorEval = evaluateLiveComponentPlacement({
      part: { ...bracket, position: [0.3, -0.04, 0], rotation: rotated },
      parts: useRobotStore.getState().parts,
      connections: state.connections,
      foundation: state.foundation,
    });
    expect(canCommitComponentPlacement(subFloorEval)).toBe(false);
  });

  it("V1: protects fixed foundation/catalogue parts from Reset/Scale and updates parentMountPointId on surface drag", () => {
    const store = useRobotStore.getState();
    store.installBattery("standard-lipo");
    store.installController("arduino-uno");
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();
    const bracketId = store.addStructuralPart("l-bracket")!;

    const state = useRobotStore.getState();
    const topPlate = state.parts.find((p) => p.id === "foundation-top-plate")!;
    const battery = state.parts.find((p) => p.type === "Battery")!;
    const controller = state.parts.find((p) => p.type === "Controller")!;
    const motor = state.parts.find((p) => p.type === "Motor")!;
    const bracket = state.parts.find((p) => p.id === bracketId)!;

    // Reset Transform on protected foundation-top-plate must not alter its position
    const beforeTopPlatePos = [...topPlate.position];
    store.resetPartTransform("foundation-top-plate");
    expect(
      useRobotStore.getState().parts.find((p) => p.id === "foundation-top-plate")!.position
    ).toEqual(beforeTopPlatePos);

    // Scale gizmo & dimension editing locked on fixed catalogue items, open on structural brackets
    expect(isScalableComponent(battery)).toBe(false);
    expect(isScalableComponent(controller)).toBe(false);
    expect(isScalableComponent(motor)).toBe(false);
    expect(isScalableComponent(topPlate)).toBe(false);
    expect(isScalableComponent(bracket)).toBe(true);
    expect(
      shouldAllowPartGizmo({
        partId: battery.id,
        partType: battery.type,
        part: battery,
        selected: true,
        transformMode: "scale",
        attached: true,
      })
    ).toBe(false);
    expect(
      shouldAllowPartGizmo({
        partId: bracket.id,
        partType: bracket.type,
        part: bracket,
        selected: true,
        transformMode: "scale",
        attached: true,
      })
    ).toBe(true);

    // Numeric Reset matches top-plate deck elevation cleanly
    const batteryReset = resolveResetPartTransform({
      part: battery,
      connections: state.connections,
      parts: state.parts,
      foundation: state.foundation,
    });
    expect(batteryReset.position[1]).toBeCloseTo(
      getFoundationTopSurfaceWorldY(state.foundation!) + battery.size[1] * 0.5,
      4
    );

    // Dragging chassis-mounted bracket onto surface-left updates parentMountPointId cleanly
    store.updatePartTransform(
      bracketId,
      [0.2, state.foundation!.height * 0.5, state.foundation!.width * 0.5 + 0.08],
      [0, 0, 0],
      undefined,
      { activeSurfaceId: "surface-left" }
    );
    const updatedConn = useRobotStore
      .getState()
      .connections.find((c) => (c.childId ?? c.targetId) === bracketId)!;
    expect(updatedConn.parentMountPointId).toBe("foundation-left-rail");
  });

  it("Post-V1 Recording Fix 1: uses cylindrical motor housing standOff and separates mounted vs floating vs unattached status", () => {
    const store = useRobotStore.getState();
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();

    const state = useRobotStore.getState();
    const motor = state.parts.find((p) => p.type === "Motor")!;
    const chassis = state.parts.find((p) => p.id === "foundation-chassis")!;
    const topSurface = resolveChassisMountingSurfaces(state.foundation, chassis).find(
      (s) => s.id === "surface-top"
    )!;

    // 1. Box/foot contact stand-off seats flush without OBB collision or air gap
    const contactHalf = getEffectiveContactHalfExtents(motor);
    expect(contactHalf[1]).toBeCloseTo(motor.size[1] * 0.5, 5);

    const topRayOrigin: [number, number, number] = [0.2, 3.0, 0.25];
    const topSess = beginComponentDragSession({
      part: motor,
      rayOrigin: topRayOrigin,
      rayDirection: [0, -1, 0],
      cameraDirection: [0, -1, 0],
      moveAxis: "free",
      foundation: state.foundation,
      chassisPart: chassis,
    });
    const topProj = projectCursorToComponentPosition({
      session: topSess,
      part: motor,
      rayOrigin: topRayOrigin,
      rayDirection: [0, -1, 0],
      cameraDirection: [0, -1, 0],
      foundation: state.foundation,
      chassisPart: chassis,
      snapEnabled: false,
    });
    expect(topProj.position[1]).toBeCloseTo(topSurface.center[1] + contactHalf[1], 4);

    // 2. Seated + mounted -> VALID (MOUNTED)
    const mountedEval = evaluateLiveComponentPlacement({
      part: { ...motor, position: topProj.position },
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
      activeSurfaceId: "surface-top",
    });
    expect(mountedEval.status).toBe("valid");
    expect(mountedEval.attachmentState).toBe("mounted");
    expect(mountedEval.surfaceGapM ?? 0).toBeLessThanOrEqual(0.005);

    // 3. Floating 15 cm above deck -> WARNING (FLOATING), NEVER VALID
    const floatingEval = evaluateLiveComponentPlacement({
      part: {
        ...motor,
        position: [0.2, topSurface.center[1] + contactHalf[1] + 0.15, 0.25],
      },
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
    });
    expect(floatingEval.status).toBe("warning");
    expect(floatingEval.attachmentState).toBe("floating");
    expect(floatingEval.statusLabel).toBe("FLOATING");
    expect(floatingEval.surfaceGapM).toBeCloseTo(0.15, 2);

    // 4. Detached on top deck (collision-free, no parent) -> WARNING (UNATTACHED)
    useRobotStore.getState().detachPart(motor.id);
    const detachedState = useRobotStore.getState();
    const detachedMotor = detachedState.parts.find((p) => p.id === motor.id)!;
    const unattachedEval = evaluateLiveComponentPlacement({
      part: { ...detachedMotor, position: topProj.position },
      parts: detachedState.parts,
      connections: detachedState.connections,
      foundation: detachedState.foundation,
      activeSurfaceId: "surface-top",
    });
    expect(unattachedEval.status).toBe("warning");
    expect(unattachedEval.attachmentState).toBe("unattached");
    expect(unattachedEval.statusLabel).toBe("UNATTACHED");
  });

  it("Post-V1 Recording Fix 2: eliminates 31cm side-rail false collision while blocking inward interior intrusions", () => {
    const store = useRobotStore.getState();
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();

    const state = useRobotStore.getState();
    const motor = state.parts.find((p) => p.type === "Motor")!;

    // Sliding zoned motor > 5 cm along side rail in X stays validly mounted in rail pocket (no 31 cm false error)
    const slidAlongRailEval = evaluateLiveComponentPlacement({
      part: {
        ...motor,
        position: [motor.position[0] - 0.25, motor.position[1], motor.position[2]],
      },
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
      activeSurfaceId: "surface-left",
    });
    expect(slidAlongRailEval.status).toBe("valid");
    expect(slidAlongRailEval.attachmentState).toBe("mounted");
    expect(canCommitComponentPlacement(slidAlongRailEval)).toBe(true);

    // Pushing motor inward into chassis interior MUST still fail collision validation cleanly
    const deepInteriorEval = evaluateLiveComponentPlacement({
      part: {
        ...motor,
        position: [motor.position[0], motor.position[1], 0.1],
      },
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
      activeSurfaceId: "surface-left",
    });
    expect(deepInteriorEval.status).toBe("error");
    expect(deepInteriorEval.hardBlocked).toBe(true);
    expect(canCommitComponentPlacement(deepInteriorEval)).toBe(false);
  });

  it("allows 3D rotation only on imported STL foundation-chassis while keeping translation locked and procedural chassis non-rotatable", () => {
    const proceduralChassis = useRobotStore
      .getState()
      .parts.find((p) => p.id === "foundation-chassis")!;
    const proceduralProfile = resolveComponentPlacementProfile(
      proceduralChassis,
      useRobotStore.getState().connections
    );
    expect(proceduralProfile.isMovable).toBe(false);
    expect(proceduralProfile.isRotatable).toBe(false);

    useRobotStore.getState().importFoundationStl({
      assetId: "asset-zup-chassis",
      fileName: "zup-chassis.stl",
      inspection: {
        fileName: "zup-chassis.stl",
        format: "binary",
        triangleCount: 12,
        vertexCount: 36,
        degenerateTriangleCount: 0,
        openEdgeCount: 0,
        nonManifoldEdgeCount: 0,
        isClosedManifold: true,
        isValidGeometry: true,
        rawBoundsMin: [-200, -60, -150],
        rawBoundsMax: [200, 60, 150],
        rawDimensions: [400, 120, 300],
        rawCentroid: [0, 0, 0],
        rawSignedVolume: 14_400_000,
        warnings: [],
        errors: [],
      },
      transform: {
        unit: "mm",
        unitConfirmed: true,
        scaleMode: "uniform",
        uniformScale: 1,
        nonUniformScale: [1, 1, 1],
        orientationRotation: [0, 0, 0],
        positionOffset: [0, 0, 0],
      },
      engineering: {
        materialId: "aluminum-6061",
        materialName: "6061-T6 Aluminum",
        massMode: "user",
        massKg: 1.5,
        centerOfMassMode: "calculated",
        inertiaMode: "calculated",
        provenance: { method: "user-authored" },
      },
      collision: {
        mode: "bounding-box",
        boxes: [
          {
            id: "bbox-1",
            center: [0, 0, 0],
            size: [0.4, 0.12, 0.3],
          },
        ],
        envelopeSize: [0.4, 0.12, 0.3],
        envelopeCenter: [0, 0, 0],
        planarFootprint: { lengthM: 0.4, widthM: 0.3 },
        isEstimated: false,
      },
    });
    useRobotStore.getState().confirmFoundation();

    const importedState = useRobotStore.getState();
    const importedChassis = importedState.parts.find(
      (p) => p.id === "foundation-chassis"
    )!;
    expect(importedChassis.meshAssetId).toBe("asset-zup-chassis");
    const importedProfile = resolveComponentPlacementProfile(
      importedChassis,
      importedState.connections
    );
    expect(importedProfile.isMovable).toBe(false);
    expect(importedProfile.isRotatable).toBe(true);
    expect(
      shouldAllowPartGizmo({
        partId: importedChassis.id,
        partType: importedChassis.type,
        part: importedChassis,
        selected: true,
        transformMode: "rotate",
        attached: false,
      })
    ).toBe(false);
  });

  it("commits imported STL foundation-chassis rotation without parent-attachment rollback and seats rotated bounds on y = 0", () => {
    useRobotStore.getState().importFoundationStl({
      assetId: "asset-vertical-stl",
      fileName: "vertical-stl.stl",
      inspection: {
        fileName: "vertical-stl.stl",
        format: "binary",
        triangleCount: 12,
        vertexCount: 36,
        degenerateTriangleCount: 0,
        openEdgeCount: 0,
        nonManifoldEdgeCount: 0,
        isClosedManifold: true,
        isValidGeometry: true,
        // Tall Z-up STL standing upright along Y before rotation: X=0.40m, Y=0.30m, Z=0.10m
        rawBoundsMin: [-200, -150, -50],
        rawBoundsMax: [200, 150, 50],
        rawDimensions: [400, 300, 100],
        rawCentroid: [0, 0, 0],
        rawSignedVolume: 12_000_000,
        warnings: [],
        errors: [],
      },
      transform: {
        unit: "mm",
        unitConfirmed: true,
        scaleMode: "uniform",
        uniformScale: 1,
        nonUniformScale: [1, 1, 1],
        orientationRotation: [0, 0, 0],
        positionOffset: [0, 0, 0],
      },
      engineering: {
        materialId: "aluminum-6061",
        materialName: "6061-T6 Aluminum",
        massMode: "user",
        massKg: 1.5,
        centerOfMassMode: "calculated",
        inertiaMode: "calculated",
        provenance: { method: "user-authored" },
      },
      collision: {
        mode: "bounding-box",
        boxes: [
          {
            id: "bbox-1",
            center: [0, 0, 0],
            size: [0.4, 0.3, 0.1],
          },
        ],
        envelopeSize: [0.4, 0.3, 0.1],
        envelopeCenter: [0, 0, 0],
        planarFootprint: { lengthM: 0.4, widthM: 0.1 },
        isEstimated: false,
      },
    });
    useRobotStore.getState().confirmFoundation();

    // Also attach a child motor to make sure rotating the chassis does not fail attachment validation
    useRobotStore.getState().selectMotorCatalogueItem("standard-dc");
    useRobotStore.getState().selectMountZone("front-left");
    useRobotStore.getState().placeMotor();

    const state = useRobotStore.getState();
    const chassis = state.parts.find((p) => p.id === "foundation-chassis")!;
    const flatRotation: [number, number, number] = [-Math.PI / 2, 0, 0];
    const seatedPos = resolveImportedFoundationSeatedPosition(
      chassis,
      flatRotation,
      state.foundation
    );
    const [, rotatedHalfY] = computeRotatedBoxHalfExtents(
      [0.4, 0.3, 0.1],
      flatRotation
    );
    expect(rotatedHalfY).toBeCloseTo(0.05, 4);
    expect(seatedPos[1]).toBeCloseTo(0.05, 4);

    // Live placement evaluation should allow committing the rotated imported foundation
    const evalResult = evaluateLiveComponentPlacement({
      part: {
        ...chassis,
        position: seatedPos,
        rotation: flatRotation,
      },
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
    });
    expect(evalResult.status).toBe("valid");
    expect(evalResult.hardBlocked).toBe(false);
    expect(canCommitComponentPlacement(evalResult)).toBe(true);

    // If pushed below y = 0, floor clearance must still block
    const belowFloorEval = evaluateLiveComponentPlacement({
      part: {
        ...chassis,
        position: [0, 0.01, 0],
        rotation: flatRotation,
      },
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
    });
    expect(belowFloorEval.status).toBe("error");
    expect(belowFloorEval.hardBlocked).toBe(true);
    expect(canCommitComponentPlacement(belowFloorEval)).toBe(false);

    // Updating rotation via store keeps chassis assembly rotation upright [0,0,0],
    // re-seats bottom onto y = 0, and syncs orientationRotation & foundation height
    useRobotStore.getState().updatePartRotation("foundation-chassis", flatRotation);
    const afterRotate = useRobotStore.getState();
    const rotatedChassis = afterRotate.parts.find(
      (p) => p.id === "foundation-chassis"
    )!;
    expect(rotatedChassis.rotation).toEqual([0, 0, 0]);
    expect(rotatedChassis.position[1]).toBeCloseTo(0.05, 4);
    expect(rotatedChassis.meshTransform?.orientationRotation[0]).toBeCloseTo(
      -Math.PI / 2,
      4
    );
    expect(getPartBoxExtents(rotatedChassis)[1]).toBeCloseTo(0.1, 4);
    expect(rotatedChassis.collisionConfig?.envelopeSize[1]).toBeCloseTo(0.1, 4);
    expect(afterRotate.foundation?.height).toBeCloseTo(0.1, 4);

    // Resetting transform restores 0,0,0 rotation and vertical half-Y seating (0.15m)
    useRobotStore.getState().resetPartTransform("foundation-chassis");
    const afterReset = useRobotStore.getState();
    const resetChassis = afterReset.parts.find(
      (p) => p.id === "foundation-chassis"
    )!;
    expect(resetChassis.rotation).toEqual([0, 0, 0]);
    expect(resetChassis.position[1]).toBeCloseTo(0.15, 4);
    expect(resetChassis.meshTransform?.orientationRotation).toEqual([0, 0, 0]);
    expect(afterReset.foundation?.height).toBeCloseTo(0.3, 4);
  });

  it("keeps Batteries, Controllers, Sensors, and dragged electronics upright on top deck of X/Z-rotated imported STL foundations", () => {
    for (const testCase of [
      {
        label: "90 deg around X",
        rotation: [-Math.PI / 2, 0, 0] as [number, number, number],
        rawDimensions: [400, 300, 100] as [number, number, number],
        expectedOrientedExtents: [0.4, 0.1, 0.3] as [number, number, number],
      },
      {
        label: "90 deg around Z",
        rotation: [0, 0, Math.PI / 2] as [number, number, number],
        rawDimensions: [300, 400, 200] as [number, number, number],
        expectedOrientedExtents: [0.4, 0.3, 0.2] as [number, number, number],
      },
    ]) {
      useRobotStore.getState().startNewBuild();
      const [rx, ry, rz] = testCase.rawDimensions;
      const localExt: [number, number, number] = [rx * 0.001, ry * 0.001, rz * 0.001];

      useRobotStore.getState().importFoundationStl({
        assetId: `asset-orient-${testCase.label}`,
        fileName: "oriented-chassis.stl",
        inspection: {
          fileName: "oriented-chassis.stl",
          format: "binary",
          triangleCount: 12,
          vertexCount: 36,
          degenerateTriangleCount: 0,
          openEdgeCount: 0,
          nonManifoldEdgeCount: 0,
          isClosedManifold: true,
          isValidGeometry: true,
          rawBoundsMin: [-rx / 2, -ry / 2, -rz / 2],
          rawBoundsMax: [rx / 2, ry / 2, rz / 2],
          rawDimensions: testCase.rawDimensions,
          rawCentroid: [0, 0, 0],
          rawSignedVolume: rx * ry * rz,
          warnings: [],
          errors: [],
        },
        transform: {
          unit: "mm",
          unitConfirmed: true,
          scaleMode: "uniform",
          uniformScale: 1,
          nonUniformScale: [1, 1, 1],
          orientationRotation: [0, 0, 0],
          positionOffset: [0, 0, 0],
        },
        engineering: {
          materialId: "aluminum-6061",
          materialName: "6061-T6 Aluminum",
          massMode: "user",
          massKg: 2.0,
          centerOfMassMode: "calculated",
          inertiaMode: "calculated",
          provenance: { method: "user-authored" },
        },
        collision: {
          mode: "bounding-box",
          boxes: [
            {
              id: "proxy-primary-box",
              center: [0, 0, 0],
              size: localExt,
            },
          ],
          envelopeSize: localExt,
          envelopeCenter: [0, 0, 0],
          planarFootprint: { lengthM: localExt[0], widthM: localExt[2] },
          isEstimated: false,
        },
      });
      useRobotStore.getState().confirmFoundation();

      // Rotate imported foundation-chassis by 90° around X or Z
      useRobotStore
        .getState()
        .updatePartRotation("foundation-chassis", testCase.rotation);

      const rotatedState = useRobotStore.getState();
      const chassis = rotatedState.parts.find(
        (p) => p.id === "foundation-chassis"
      )!;
      expect(chassis.rotation).toEqual([0, 0, 0]);
      expect(chassis.meshTransform?.orientationRotation[0]).toBeCloseTo(
        testCase.rotation[0],
        5
      );
      expect(chassis.meshTransform?.orientationRotation[2]).toBeCloseTo(
        testCase.rotation[2],
        5
      );
      expect(getPartBoxExtents(chassis)[0]).toBeCloseTo(
        testCase.expectedOrientedExtents[0],
        4
      );
      expect(getPartBoxExtents(chassis)[1]).toBeCloseTo(
        testCase.expectedOrientedExtents[1],
        4
      );
      expect(getPartBoxExtents(chassis)[2]).toBeCloseTo(
        testCase.expectedOrientedExtents[2],
        4
      );
      expect(chassis.collisionConfig?.envelopeSize[1]).toBeCloseTo(
        testCase.expectedOrientedExtents[1],
        4
      );
      expect(rotatedState.foundation?.height).toBeCloseTo(
        testCase.expectedOrientedExtents[1],
        4
      );

      // resolveChassisMountingSurfaces exposes a horizontal top deck with normal [0, 1, 0]
      const surfaces = resolveChassisMountingSurfaces(
        rotatedState.foundation,
        chassis
      );
      const topDeck = surfaces.find((s) => s.id === "surface-top")!;
      expect(topDeck).toBeDefined();
      expect(topDeck.normal[0]).toBeCloseTo(0, 5);
      expect(topDeck.normal[1]).toBeCloseTo(1, 5);
      expect(topDeck.normal[2]).toBeCloseTo(0, 5);
      expect(topDeck.center[1]).toBeCloseTo(
        testCase.expectedOrientedExtents[1],
        4
      );

      // Install Battery, Controller, Sensor, and Electrical Catalogue item -> all remain upright [0, 0, 0] on top deck
      useRobotStore.getState().installBattery("standard-lipo");
      useRobotStore.getState().installController("arduino-uno");
      useRobotStore.getState().installSensor("ultrasonic-hc-sr04");
      const mountedElecId = useRobotStore
        .getState()
        .installElectricalCatalogueItem("elec-buck-5v", {
          parentId: "foundation-chassis",
          parentInterfaceId: "foundation-top-front",
        })!;

      const afterInstall = useRobotStore.getState();
      const battery = afterInstall.parts.find((p) => p.type === "Battery")!;
      const controller = afterInstall.parts.find(
        (p) => p.type === "Controller"
      )!;
      const sensor = afterInstall.parts.find((p) => p.type === "Sensor")!;
      const elecPart = afterInstall.parts.find((p) => p.id === mountedElecId)!;
      const expectedTopY = testCase.expectedOrientedExtents[1];

      for (const comp of [battery, controller, sensor, elecPart]) {
        expect(comp.rotation?.[0] ?? 0).toBeCloseTo(0, 5);
        expect(comp.rotation?.[2] ?? 0).toBeCloseTo(0, 5);
        const halfH = getPartBoxExtents(comp)[1] * 0.5;
        expect(comp.position[1]).toBeCloseTo(expectedTopY + halfH, 3);
      }

      // attachPart explicitly re-attaches electronics upright onto top deck
      expect(
        useRobotStore
          .getState()
          .attachPart(
            battery.id,
            "foundation-chassis",
            "foundation-top-center",
            "component-base"
          )
      ).toBe(true);
      const reattachedBattery = useRobotStore
        .getState()
        .parts.find((p) => p.id === battery.id)!;
      expect(reattachedBattery.rotation).toEqual([0, 0, 0]);
      expect(reattachedBattery.position[1]).toBeCloseTo(
        expectedTopY + getPartBoxExtents(reattachedBattery)[1] * 0.5,
        3
      );

      // Dragging on horizontal top deck preserves yaw while keeping world +Y up ([0, yaw, 0])
      const yawOnlyBattery: typeof battery = {
        ...reattachedBattery,
        rotation: [-Math.PI / 2, 0.4, 0],
      };
      const session = beginComponentDragSession({
        part: yawOnlyBattery,
        rayOrigin: [0, 3, 0],
        rayDirection: [0, -1, 0],
        cameraDirection: [0, -1, 0],
        moveAxis: "free",
        foundation: afterInstall.foundation,
        chassisPart: chassis,
      });
      const projected = projectCursorToComponentPosition({
        session,
        part: yawOnlyBattery,
        rayOrigin: [0.05, 3, 0.04],
        rayDirection: [0, -1, 0],
        cameraDirection: [0, -1, 0],
        foundation: afterInstall.foundation,
        chassisPart: chassis,
        snapEnabled: false,
      });
      expect(projected.activeSurfaceId).toBe("surface-top");
      expect(projected.rotation?.[0] ?? 0).toBeCloseTo(0, 5);
      expect(projected.rotation?.[1] ?? 0).toBeCloseTo(0.4, 5);
      expect(projected.rotation?.[2] ?? 0).toBeCloseTo(0, 5);
      expect(projected.position[1]).toBeCloseTo(
        expectedTopY + getPartBoxExtents(yawOnlyBattery)[1] * 0.5,
        3
      );
    }
  });

  it("keeps procedural 25x20x6 cm top-deck Arduino Uno free of rail/rib/bolt clipping and flags overlapping drops", () => {
    for (const arch of ["perimeter-frame", "hybrid", "flat-plate"] as const) {
      const store = useRobotStore.getState();
      store.startNewBuild();
      store.configureProceduralFoundation({
        architecture: arch,
        length: 0.25,
        width: 0.2,
        height: 0.06,
        includeReinforcementRibs: true,
        includeJoiningPlates: true,
      });
      store.setFoundationOptions({
        includeTopPlate: arch === "perimeter-frame" ? false : true,
      });
      store.confirmFoundation();
      store.installController("arduino-uno");

      const state = useRobotStore.getState();
      const chassis = state.parts.find((p) => p.id === "foundation-chassis")!;
      const uno = state.parts.find((p) => p.controllerCatalogueId === "arduino-uno")!;
      const surfaces = resolveChassisMountingSurfaces(
        state.foundation,
        chassis,
        state.parts
      );
      const topSurface = surfaces.find((s) => s.id === "surface-top")!;
      const structuralMembers = state.parts.filter((p) =>
        Boolean(p.foundationMemberRole)
      );

      // Every structural beam, plate, or rib stays below or at the resolved top deck surface
      for (const member of structuralMembers) {
        const [, memberHalfY] = computeRotatedBoxHalfExtents(
          getPartBoxExtents(member),
          member.rotation ?? [0, 0, 0]
        );
        expect(member.position[1] + memberHalfY).toBeLessThanOrEqual(
          topSurface.center[1] + 0.0005
        );
      }

      // Centered Arduino Uno evaluates valid without colliding with rails, ribs, or top-plate bolts
      const centeredEval = evaluateLiveComponentPlacement({
        part: uno,
        parts: state.parts,
        connections: state.connections,
        foundation: state.foundation,
        activeSurfaceId: "surface-top",
      });
      expect(centeredEval.issues).toEqual([]);
      expect(centeredEval.status).toBe("valid");
      expect(centeredEval.hardBlocked).toBe(false);
      expect(centeredEval.collidingPartIds).toEqual([]);

      // Moving Arduino Uno onto a deck fastener / rail / overlapping sibling flags collision
      if (state.foundation?.includeTopPlate) {
        const boltZ = state.foundation.width * 0.8 * 0.39;
        const boltOverlapEval = evaluateLiveComponentPlacement({
          part: { ...uno, position: [0, uno.position[1], boltZ] },
          parts: state.parts,
          connections: state.connections,
          foundation: state.foundation,
          activeSurfaceId: "surface-top",
        });
        expect(boltOverlapEval.status).toBe("error");
        expect(boltOverlapEval.hardBlocked).toBe(true);
      }
    }
  });

  it("orients brushless-2212-outrunner shaft-up flush on top-deck and shaft-outward on side walls", () => {
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.updateFoundationDimensions({
      length: 0.25,
      width: 0.2,
      height: 0.06,
    });
    store.confirmFoundation();
    const motorId = store.installElectricalCatalogueItem("elec-brushless-2212");
    expect(motorId).toBeTruthy();

    const state = useRobotStore.getState();
    const chassis = state.parts.find((p) => p.id === "foundation-chassis")!;
    const motor = state.parts.find((p) => p.id === motorId)!;
    const topDeckY = getFoundationTopSurfaceWorldY(state.foundation!);
    const motorHalfLengthX = getPartBoxExtents(motor)[0] * 0.5;

    // 1. Store-mounted brushless 2212 on top-deck orients shaft straight UP (+Y) with X-mount flush
    expect(motor.rotation?.[2] ?? 0).toBeCloseTo(Math.PI / 2, 4);
    expect(motor.position[1]).toBeCloseTo(topDeckY + motorHalfLengthX, 4);
    expect(motor.position[1] - motorHalfLengthX).toBeGreaterThanOrEqual(
      topDeckY - 0.0005
    );

    const topEval = evaluateLiveComponentPlacement({
      part: motor,
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
      activeSurfaceId: "surface-top",
    });
    expect(topEval.issues).toEqual([]);
    expect(topEval.hardBlocked).toBe(false);

    // 2. Cursor drag onto top-deck preserves shaft-up flush seating
    const topSession = beginComponentDragSession({
      part: { ...motor, rotation: [0, 0, 0] },
      rayOrigin: [0.02, 2, 0.01],
      rayDirection: [0, -1, 0],
      cameraDirection: [0, -1, 0],
      moveAxis: "free",
      foundation: state.foundation,
      chassisPart: chassis,
    });
    const topDrag = projectCursorToComponentPosition({
      session: topSession,
      part: { ...motor, rotation: [0, 0, 0] },
      rayOrigin: [0.02, 2, 0.01],
      rayDirection: [0, -1, 0],
      cameraDirection: [0, -1, 0],
      foundation: state.foundation,
      chassisPart: chassis,
      parts: state.parts,
      snapEnabled: false,
    });
    expect(topDrag.activeSurfaceId).toBe("surface-top");
    expect(topDrag.rotation?.[2] ?? 0).toBeCloseTo(Math.PI / 2, 4);
    expect(topDrag.position[1]).toBeCloseTo(topDeckY + motorHalfLengthX, 4);

    // 3. Cursor drag onto left side wall (+Z) orients shaft horizontal outward along +Z
    const sideSession = beginComponentDragSession({
      part: motor,
      rayOrigin: [0, 0.03, 1.0],
      rayDirection: [0, 0, -1],
      cameraDirection: [0, 0, -1],
      moveAxis: "free",
      foundation: state.foundation,
      chassisPart: chassis,
    });
    const sideDrag = projectCursorToComponentPosition({
      session: sideSession,
      part: motor,
      rayOrigin: [0, 0.03, 1.0],
      rayDirection: [0, 0, -1],
      cameraDirection: [0, 0, -1],
      foundation: state.foundation,
      chassisPart: chassis,
      parts: state.parts,
      snapEnabled: false,
    });
    expect(sideDrag.activeSurfaceId).toBe("surface-left");
    expect(sideDrag.rotation?.[1] ?? 0).toBeCloseTo(-Math.PI / 2, 4);
    expect(sideDrag.position[2]).toBeCloseTo(
      state.foundation!.width * 0.5 + motorHalfLengthX,
      4
    );
  });

  it("Phase B: enforces bracket-face and inline-harness mountCategory rules and detaches children on parent delete", () => {
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.confirmFoundation();

    const switchId = store.installHardwareComponent("elec-power-switch")!;
    const fuseId = store.installHardwareComponent("elec-inline-fuse-20a")!;
    let state = useRobotStore.getState();
    const powerSwitch = state.parts.find((p) => p.id === switchId)!;
    const inlineFuse = state.parts.find((p) => p.id === fuseId)!;
    expect(powerSwitch.type).toBe("Power Module");
    expect(inlineFuse.type).toBe("Power Module");

    const switchProfile = resolveComponentPlacementProfile(
      powerSwitch,
      state.connections
    );
    expect(switchProfile.compatibleSurfaceIds).toContain("surface-left");
    expect(switchProfile.restrictedSurfaceIds).toContain("surface-top");

    // Default bracket-face mount attaches to perimeter rail wall facing outward
    const swConn = state.connections.find((c) => c.childId === switchId)!;
    expect(swConn.parentMountPointId).toBe("foundation-left-rail");
    // Top-deck placement warns but does NOT hard-block
    const topDeckY = getFoundationTopSurfaceWorldY(state.foundation!, state.parts);
    const swDeckPart = {
      ...powerSwitch,
      position: [0, topDeckY + powerSwitch.size[1] * 0.5, 0] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
    };
    const swDeckEval = evaluateLiveComponentPlacement({
      part: swDeckPart,
      parts: state.parts.map((p) => (p.id === switchId ? swDeckPart : p)),
      connections: state.connections,
      foundation: state.foundation,
      activeSurfaceId: "surface-top",
    });
    expect(swDeckEval.status).toBe("warning");
    expect(swDeckEval.hardBlocked).toBe(false);

    // Inline-harness relaxes deck-only restriction
    const fuseProfile = resolveComponentPlacementProfile(
      inlineFuse,
      state.connections
    );
    expect(fuseProfile.restrictedSurfaceIds).toEqual([]);

    // Deleting a structural bracket detaches (does NOT delete) child electronics
    const bracketId = store.addStructuralPart("l-bracket")!;
    const childDriverId = store.installHardwareComponent("elec-l298n-hbridge", {
      parentId: bracketId,
    })!;
    expect(
      useRobotStore.getState().parts.find((p) => p.id === childDriverId)?.type
    ).toBe("Motor Driver");
    expect(
      useRobotStore.getState().parts.find((p) => p.id === childDriverId)
        ?.motorDriverCatalogueId
    ).toBe("elec-l298n-hbridge");

    store.deletePartById(bracketId);
    state = useRobotStore.getState();
    expect(state.parts.some((p) => p.id === bracketId)).toBe(false);
    const detachedDriver = state.parts.find((p) => p.id === childDriverId);
    expect(detachedDriver).toBeDefined();
    expect(detachedDriver?.parentAttachmentId).toBeUndefined();
  });

  it("Phase C: enforces proportional overhang warning vs >50% CoG error on 0.25x0.20 m deck with exemptions", () => {
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.updateFoundationDimensions({
      length: 0.25,
      width: 0.2,
      height: 0.08,
    });
    store.confirmFoundation();

    const driverId = store.installHardwareComponent("elec-l298n-hbridge")!;
    const switchId = store.installHardwareComponent("elec-power-switch")!;
    const bumperId = store.addStructuralPart("front-bumper")!;
    const state = useRobotStore.getState();
    const foundation = state.foundation!;
    const topDeckY = getFoundationTopSurfaceWorldY(foundation, state.parts);
    const descriptor = getFoundationGeometryDescriptor(foundation, state.parts);
    const plateHalfL = descriptor.topPlateSize[0] * 0.5;

    const driver = state.parts.find((p) => p.id === driverId)!;
    // Partial overhang (~25% past edge, CoG still inside deck) => warning only
    const partialDriver = {
      ...driver,
      position: [
        plateHalfL - driver.size[0] * 0.25,
        topDeckY + driver.size[1] * 0.5,
        0,
      ] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
    };
    const partialParts = state.parts.map((p) =>
      p.id === driverId ? partialDriver : p
    );
    const partialEval = evaluateLiveComponentPlacement({
      part: partialDriver,
      parts: partialParts,
      connections: state.connections,
      foundation,
      activeSurfaceId: "surface-top",
    });
    expect(partialEval.status).toBe("warning");
    expect(partialEval.hardBlocked).toBe(false);
    const partialReport = validateRobotAssembly({
      foundation,
      parts: partialParts,
      connections: state.connections,
      drivetrain: state.drivetrain,
    });
    const partialDiag = partialReport.diagnostics.find(
      (d) => d.code === "outside-foundation-bounds" && d.partId === driverId
    );
    expect(partialDiag?.severity).toBe("warning");

    // >50% CoG overhang past deck edge => error (hardBlocked stays false during drag)
    const unsupportedDriver = {
      ...driver,
      position: [
        plateHalfL + driver.size[0] * 0.25,
        topDeckY + driver.size[1] * 0.5,
        0,
      ] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
    };
    const unsupportedParts = state.parts.map((p) =>
      p.id === driverId ? unsupportedDriver : p
    );
    const unsupportedEval = evaluateLiveComponentPlacement({
      part: unsupportedDriver,
      parts: unsupportedParts,
      connections: state.connections,
      foundation,
      activeSurfaceId: "surface-top",
    });
    expect(unsupportedEval.status).toBe("error");
    expect(unsupportedEval.hardBlocked).toBe(false);
    const unsupportedReport = validateRobotAssembly({
      foundation,
      parts: unsupportedParts,
      connections: state.connections,
      drivetrain: state.drivetrain,
    });
    const unsupportedDiag = unsupportedReport.diagnostics.find(
      (d) => d.code === "outside-foundation-bounds" && d.partId === driverId
    );
    expect(unsupportedDiag?.severity).toBe("error");

    // Exempt: front bumper and bracket-face side-wall switch do NOT trigger outside-foundation-bounds
    const bumper = state.parts.find((p) => p.id === bumperId)!;
    const sw = state.parts.find((p) => p.id === switchId)!;
    const movedBumper = {
      ...bumper,
      position: [plateHalfL + 0.12, topDeckY, 0] as [number, number, number],
    };
    const movedSwitch = {
      ...sw,
      position: [0, foundation.height * 0.5, foundation.width * 0.5 + 0.03] as [
        number,
        number,
        number,
      ],
    };
    const exemptReport = validateRobotAssembly({
      foundation,
      parts: state.parts.map((p) =>
        p.id === bumperId ? movedBumper : p.id === switchId ? movedSwitch : p
      ),
      connections: state.connections,
      drivetrain: state.drivetrain,
    });
    expect(
      exemptReport.diagnostics.some(
        (d) =>
          d.code === "outside-foundation-bounds" &&
          (d.partId === bumperId || d.partId === switchId)
      )
    ).toBe(false);
  });

  it("Phase C: flags lower-deck tall component violating under-plate bay clearance beneath stiffener ribs", () => {
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.updateFoundationDimensions({
      length: 0.25,
      width: 0.2,
      height: 0.08,
    });
    store.confirmFoundation();

    const state = useRobotStore.getState();
    const foundation = state.foundation!;
    const chassis = state.parts.find((p) => p.id === "foundation-chassis")!;
    const descriptor = getFoundationGeometryDescriptor(foundation, state.parts);
    const chassisTopY = chassis.position[1] + foundation.height * 0.5;
    // Choose a part height that clears the underside gap slightly less than rib clearance
    // so it specifically hits the stiffener ribs ceiling.
    const ribClearance =
      TOP_PLATE_STANDOFF_GAP_M - descriptor.topPlateRibHeightM;
    const tallHeight = ribClearance + 0.003;
    const tallPart = {
      id: "tall-lower-bay-part",
      name: "Tall Lower Bay Module",
      type: "Structural Block" as const,
      position: [
        0,
        chassisTopY + tallHeight * 0.5,
        descriptor.topPlateRibZOffset,
      ] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      size: [0.04, tallHeight, 0.03] as [number, number, number],
      color: "#334155",
      mass: 0.1,
      parentAttachmentId: "foundation-chassis",
    };
    const nextParts = [...state.parts, tallPart];
    const report = validateRobotAssembly({
      foundation,
      parts: nextParts,
      connections: state.connections,
      drivetrain: state.drivetrain,
    });
    const bayDiag = report.diagnostics.find(
      (d) => d.code === "bay-clearance-violation" && d.partId === tallPart.id
    );
    expect(bayDiag).toBeDefined();
    expect(bayDiag?.severity).toBe("error");
    expect(bayDiag?.message).toContain("stiffener ribs");

    const liveEval = evaluateLiveComponentPlacement({
      part: tallPart,
      parts: nextParts,
      connections: state.connections,
      foundation,
      activeSurfaceId: "surface-top",
    });
    expect(liveEval.status).toBe("error");
    expect(liveEval.hardBlocked).toBe(true);
    expect(liveEval.issues.some((i) => i.includes("stiffener ribs"))).toBe(true);
  });
});
