import { beforeEach, describe, expect, it } from "vitest";
import { Vector3 } from "three";

import { useRobotStore } from "../../../store/robotStore";
import {
  beginComponentDragSession,
  canCommitComponentPlacement,
  evaluateLiveComponentPlacement,
  projectCursorToComponentPosition,
  resolveChassisMountingSurfaces,
  resolveComponentPlacementProfile,
  resolveComponentSnapTargets,
} from "./componentPlacement3D";
import { getPresetCameraFocusFrame } from "./viewportFocus";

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

  it("computes directional camera preset focus frames for Iso, Top, Front, and Side views", () => {
    const parts = useRobotStore.getState().parts;
    const iso = getPresetCameraFocusFrame(parts, "iso")!;
    const top = getPresetCameraFocusFrame(parts, "top")!;
    const front = getPresetCameraFocusFrame(parts, "front")!;
    const side = getPresetCameraFocusFrame(parts, "side")!;

    expect(iso.direction).toEqual([0.85, 0.72, 1]);
    expect(top.direction![1]).toBe(1);
    expect(front.direction![0]).toBe(1);
    expect(side.direction![2]).toBe(1);
  });
});
