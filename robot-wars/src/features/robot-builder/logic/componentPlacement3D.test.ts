import { beforeEach, describe, expect, it } from "vitest";
import { Euler, Vector3 } from "three";

import { useRobotStore } from "../../../store/robotStore";
import {
  applyRingRotationDelta,
  beginComponentDragSession,
  canCommitComponentPlacement,
  evaluateLiveComponentPlacement,
  getEffectiveContactHalfExtents,
  isScalableComponent,
  projectCursorToComponentPosition,
  resolveChassisMountingSurfaces,
  resolveComponentPlacementProfile,
  resolveComponentSnapTargets,
  resolveResetPartTransform,
} from "./componentPlacement3D";
import {
  getPresetCameraFocusFrame,
  shouldAllowPartGizmo,
} from "./viewportFocus";
import {
  DEFAULT_TOP_PLATE_THICKNESS_M,
  TOP_PLATE_STANDOFF_GAP_M,
  getFoundationTopSurfaceWorldY,
} from "./geometryAdapters";

describe("Reusable 3D Component Placement & Camera Presets", () => {
  beforeEach(() => {
    useRobotStore.getState().startNewBuild();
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

    const surfaces = resolveChassisMountingSurfaces(f, chassis);
    const innerTop = surfaces.find((s) => s.id === "surface-top")!;
    const lowerDeck = surfaces.find((s) => s.id === "surface-deck")!;
    expect(innerTop.halfSpanU).toBeCloseTo(f.length * 0.5 * 0.82, 4);
    expect(lowerDeck.center[1]).toBeCloseTo(f.height, 4);
    expect(innerTop.center[1]).toBeCloseTo(
      lowerDeck.center[1] + TOP_PLATE_STANDOFF_GAP_M + DEFAULT_TOP_PLATE_THICKNESS_M,
      4
    );

    // Ray in outer perimeter (between 0.82L and L) projects onto lower perimeter deck, NOT floating in air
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
    });
    const rimProj = projectCursorToComponentPosition({
      session: rimSession,
      part: battery,
      rayOrigin: rimOrigin,
      rayDirection: [0, -1, 0],
      cameraDirection: [0, -1, 0],
      foundation: f,
      chassisPart: chassis,
      snapEnabled: false,
    });
    expect(rimProj.activeSurfaceId).toBe("surface-deck");
    expect(rimProj.position[1]).toBeCloseTo(f.height + battery.size[1] * 0.5, 3);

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
});
