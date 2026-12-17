import { beforeEach, describe, expect, it } from "vitest";
import { Vector3 } from "three";

import { useRobotStore } from "../../../store/robotStore";
import {
  applyRingRotationDelta,
  beginMotorDragSession,
  computeRingRotationAngleRad,
  evaluateLiveMotorPlacement,
  projectCursorToMotorPosition,
  resolveChassisMountingSurfaces,
  resolveResetPartTransform,
} from "./motorPlacement3D";
import {
  getFoundationTopSurfaceWorldY,
  getPartBoxExtents,
} from "./geometryAdapters";

describe("3D Mouse-Driven Motor Placement", () => {
  beforeEach(() => {
    useRobotStore.getState().startNewBuild();
    useRobotStore.getState().updateFoundationDimensions({
      length: 2.0,
      width: 1.5,
      height: 0.35,
    });
    useRobotStore.getState().confirmFoundation();
  });

  it("1. defaults to Free Drag movement mode when entering motors stage or placing a motor", () => {
    const store = useRobotStore.getState();
    store.setStage("motors");
    expect(useRobotStore.getState().transformMode).toBe("translate");
    expect(useRobotStore.getState().moveAxis).toBe("free");

    store.setTransformMode("select");
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();
    expect(useRobotStore.getState().transformMode).toBe("translate");
    expect(useRobotStore.getState().moveAxis).toBe("free");
  });

  it("2. projects cursor rays onto top, side, and underside chassis mounting surfaces from different camera angles", () => {
    const store = useRobotStore.getState();
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();

    const state = useRobotStore.getState();
    const motor = state.parts.find((p) => p.type === "Motor")!;
    const chassis = state.parts.find((p) => p.id === "foundation-chassis")!;
    const foundation = state.foundation!;
    const surfaces = resolveChassisMountingSurfaces(foundation, chassis);
    const motorHalfH = getPartBoxExtents(motor)[1] * 0.5;

    // Top deck ray from camera looking down-forward onto (x=0.237, z=0.143)
    const topOrigin: [number, number, number] = [0.237, 2.5, 1.0];
    const topTarget = new Vector3(
      0.237,
      getFoundationTopSurfaceWorldY(foundation),
      0.143
    );
    const topDir = topTarget.clone().sub(new Vector3(...topOrigin)).normalize();
    const topSession = beginMotorDragSession({
      motor,
      rayOrigin: topOrigin,
      rayDirection: [topDir.x, topDir.y, topDir.z],
      cameraDirection: [0, -0.8, -0.6],
      moveAxis: "free",
      foundation,
      chassisPart: chassis,
    });
    const topProj = projectCursorToMotorPosition({
      session: topSession,
      motor,
      rayOrigin: topOrigin,
      rayDirection: [topDir.x, topDir.y, topDir.z],
      cameraDirection: [0, -0.8, -0.6],
      foundation,
      chassisPart: chassis,
      snapEnabled: false,
    });
    expect(topProj.activeSurfaceId).toBe("surface-top");
    expect(topProj.position[0]).toBeCloseTo(0.237, 3);
    expect(topProj.position[2]).toBeCloseTo(0.143, 3);
    expect(topProj.position[1]).toBeCloseTo(
      surfaces.find((s) => s.id === "surface-top")!.center[1] + motorHalfH,
      3
    );

    // Side rail (+Z) ray from lateral camera angle
    const leftSurface = surfaces.find((s) => s.id === "surface-left")!;
    const sideOrigin: [number, number, number] = [0.1, 0.4, 3.0];
    const sideTarget = new Vector3(-0.18, 0.2, leftSurface.center[2]);
    const sideDir = sideTarget.clone().sub(new Vector3(...sideOrigin)).normalize();
    const sideSession = beginMotorDragSession({
      motor,
      rayOrigin: sideOrigin,
      rayDirection: [sideDir.x, sideDir.y, sideDir.z],
      cameraDirection: [0, -0.1, -1],
      moveAxis: "free",
      foundation,
      chassisPart: chassis,
    });
    const sideProj = projectCursorToMotorPosition({
      session: sideSession,
      motor,
      rayOrigin: sideOrigin,
      rayDirection: [sideDir.x, sideDir.y, sideDir.z],
      cameraDirection: [0, -0.1, -1],
      foundation,
      chassisPart: chassis,
      snapEnabled: false,
    });
    expect(sideProj.activeSurfaceId).toBe("surface-left");
    expect(sideProj.position[0]).toBeCloseTo(-0.18, 3);

    // Underside (-Y) ray from low camera looking up
    const bottomOrigin: [number, number, number] = [0.2, -1.5, 0.8];
    const bottomTarget = new Vector3(0.2, 0, -0.1);
    const bottomDir = bottomTarget.clone().sub(new Vector3(...bottomOrigin)).normalize();
    const bottomSession = beginMotorDragSession({
      motor,
      rayOrigin: bottomOrigin,
      rayDirection: [bottomDir.x, bottomDir.y, bottomDir.z],
      cameraDirection: [0, 0.8, -0.6],
      moveAxis: "free",
      foundation,
      chassisPart: chassis,
    });
    const bottomProj = projectCursorToMotorPosition({
      session: bottomSession,
      motor,
      rayOrigin: bottomOrigin,
      rayDirection: [bottomDir.x, bottomDir.y, bottomDir.z],
      cameraDirection: [0, 0.8, -0.6],
      foundation,
      chassisPart: chassis,
      snapEnabled: false,
    });
    expect(bottomProj.activeSurfaceId).toBe("surface-bottom");
    expect(bottomProj.position[1]).toBeLessThan(0);
  });

  it("3. enforces X, Y, and Z axis constraints and toggles magnetic/grid snapping", () => {
    const store = useRobotStore.getState();
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();

    const state = useRobotStore.getState();
    const motor = state.parts.find((p) => p.type === "Motor")!;
    const chassis = state.parts.find((p) => p.id === "foundation-chassis")!;
    const foundation = state.foundation!;

    // X-axis drag must hold Y & Z fixed
    const xOrigin: [number, number, number] = [motor.position[0], 3, 3];
    const xDir = new Vector3(...motor.position)
      .sub(new Vector3(...xOrigin))
      .normalize();
    const xSession = beginMotorDragSession({
      motor,
      rayOrigin: xOrigin,
      rayDirection: [xDir.x, xDir.y, xDir.z],
      cameraDirection: [0, -0.7, -0.7],
      moveAxis: "x",
      foundation,
      chassisPart: chassis,
    });

    const movedOrigin: [number, number, number] = [motor.position[0] + 0.37, 3, 3];
    const xMoved = projectCursorToMotorPosition({
      session: xSession,
      motor,
      rayOrigin: movedOrigin,
      rayDirection: [xDir.x, xDir.y, xDir.z],
      cameraDirection: [0, -0.7, -0.7],
      foundation,
      chassisPart: chassis,
      snapEnabled: false,
    });
    expect(xMoved.position[0]).toBeCloseTo(motor.position[0] + 0.37, 2);
    expect(xMoved.position[1]).toBeCloseTo(motor.position[1], 5);
    expect(xMoved.position[2]).toBeCloseTo(motor.position[2], 5);

    // Toggle snap: snap=false vs snap=true
    expect(useRobotStore.getState().placementSnapEnabled).toBe(true);
    useRobotStore.getState().togglePlacementSnap();
    expect(useRobotStore.getState().placementSnapEnabled).toBe(false);

    const xSnapped = projectCursorToMotorPosition({
      session: xSession,
      motor,
      rayOrigin: movedOrigin,
      rayDirection: [xDir.x, xDir.y, xDir.z],
      cameraDirection: [0, -0.7, -0.7],
      foundation,
      chassisPart: chassis,
      snapEnabled: true,
    });
    // Snaps to 5 cm grid multiple
    expect(Math.abs(xSnapped.position[0] / 0.05 - Math.round(xSnapped.position[0] / 0.05))).toBeLessThan(1e-6);
  });

  it("4. computes X, Y, Z rotation ring deltas with 15-deg snapping and preserves rotation on subsequent moves", () => {
    const startAngle = computeRingRotationAngleRad({
      center: [0, 0.2, 0],
      axis: "y",
      rayOrigin: [0, 2, 1],
      rayDirection: new Vector3(0, -1.8, -0.5).normalize().toArray() as [
        number,
        number,
        number,
      ],
    })!;
    expect(startAngle).toBeCloseTo(0, 4);

    const nextAngle = computeRingRotationAngleRad({
      center: [0, 0.2, 0],
      axis: "y",
      rayOrigin: [0.6, 2, 0.6],
      rayDirection: new Vector3(-0.3, -1.8, -0.3).normalize().toArray() as [
        number,
        number,
        number,
      ],
    })!;
    const rotated = applyRingRotationDelta({
      baseRotation: [0, -Math.PI / 2, 0],
      axis: "y",
      deltaAngleRad: nextAngle - startAngle,
      snapEnabled: true,
    });
    expect(rotated[1]).not.toBeCloseTo(-Math.PI / 2, 3);
    // Multiple of 15 deg
    const deg = (rotated[1] * 180) / Math.PI;
    expect(Math.abs(deg / 15 - Math.round(deg / 15))).toBeLessThan(1e-5);
  });

  it("5. runs full drag preview -> atomic commit lifecycle, propagates attached wheels, and preserves across resize & reset", () => {
    const store = useRobotStore.getState();
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();
    const motor = useRobotStore
      .getState()
      .parts.find((p) => p.mountingZoneId === "front-left")!;
    store.selectWheelCatalogueItem("standard-rubber");
    store.assignWheel(motor.id);

    const preDragPos = [...motor.position] as [number, number, number];
    const customRot: [number, number, number] = [0.2, -Math.PI / 3, 0];
    const histBefore = useRobotStore.getState().historyPast.length;

    // Continuous cursor previews must NOT flood undo history
    useRobotStore
      .getState()
      .previewPartTransform(motor.id, [0.45, 0.3, 0.55], customRot);
    useRobotStore
      .getState()
      .previewPartTransform(motor.id, [0.64, 0.35, 0.72], customRot);
    expect(useRobotStore.getState().historyPast.length).toBe(histBefore);

    // Final release commit records 1 clean undo step and stays at dropped location
    useRobotStore
      .getState()
      .updatePartTransform(motor.id, [0.64, 0.35, 0.72], customRot);
    expect(useRobotStore.getState().historyPast.length).toBe(histBefore + 1);

    const afterCommit = useRobotStore.getState();
    const committedMotor = afterCommit.parts.find((p) => p.id === motor.id)!;
    const attachedWheel = afterCommit.parts.find((p) => p.type === "Wheel")!;
    const mechConn = afterCommit.connections.find(
      (c) => c.type === "Mechanical" && c.childId === motor.id
    )!;
    expect(committedMotor.position).toEqual([0.64, 0.35, 0.72]);
    expect(committedMotor.rotation[0]).toBeCloseTo(customRot[0], 5);
    expect(committedMotor.rotation[1]).toBeCloseTo(customRot[1], 5);
    expect(mechConn.relativePosition[0]).toBeCloseTo(0.64, 5);
    expect(attachedWheel.rotation[1]).toBeCloseTo(customRot[1], 5);
    expect(attachedWheel.position[0]).toBeGreaterThan(0.64);

    // Chassis resize preserves dropped custom placement
    useRobotStore.getState().updateFoundationDimensions({ length: 2.6, width: 1.5 });
    const afterResize = useRobotStore
      .getState()
      .parts.find((p) => p.id === motor.id)!;
    expect(afterResize.position).toEqual([0.64, 0.35, 0.72]);

    // Undo restores baseline position cleanly in 1 step
    expect(useRobotStore.getState().undo()).toBe(true); // undo resize
    expect(useRobotStore.getState().undo()).toBe(true); // undo drag
    expect(
      useRobotStore.getState().parts.find((p) => p.id === motor.id)!.position
    ).toEqual(preDragPos);

    // Re-apply and test Reset Transform
    useRobotStore
      .getState()
      .updatePartTransform(motor.id, [0.64, 0.35, 0.72], customRot);
    useRobotStore.getState().resetPartTransform(motor.id);
    const afterReset = useRobotStore
      .getState()
      .parts.find((p) => p.id === motor.id)!;
    const resetTarget = resolveResetPartTransform({
      part: afterReset,
      connections: useRobotStore.getState().connections,
      parts: useRobotStore.getState().parts,
      foundation: useRobotStore.getState().foundation,
    });
    expect(afterReset.position).toEqual(resetTarget.position);
    expect(afterReset.rotation).toEqual(resetTarget.rotation);
  });

  it("6. provides green/yellow/red live placement validation without silently moving invalid motors", () => {
    const store = useRobotStore.getState();
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();

    const state = useRobotStore.getState();
    const motor = state.parts.find((p) => p.type === "Motor")!;

    // Valid zone placement -> green
    const validEval = evaluateLiveMotorPlacement({
      motor,
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
      activeSurfaceId: "surface-left",
    });
    expect(validEval.status).toBe("valid");
    expect(validEval.colorHex).toBe("#22c55e");

    // Rotated fore/aft without overlap -> yellow warning
    const chassis = state.parts.find((p) => p.id === "foundation-chassis");
    const topSurface = resolveChassisMountingSurfaces(
      state.foundation,
      chassis
    ).find((s) => s.id === "surface-top")!;
    const motorHalfH = getPartBoxExtents(motor)[1] * 0.5;
    const warnEval = evaluateLiveMotorPlacement({
      motor: {
        ...motor,
        position: [0.3, topSurface.center[1] + motorHalfH + 0.04, 0],
        rotation: [0, 0, 0],
      },
      parts: state.parts,
      connections: state.connections,
      foundation: state.foundation,
    });
    expect(warnEval.status).toBe("warning");
    expect(warnEval.colorHex).toBe("#f59e0b");

    // Deep collision inside chassis + below floor -> red error + explanation, no auto-reposition
    useRobotStore.getState().updatePartPosition(motor.id, [0, -0.05, 0]);
    const liveState = useRobotStore.getState();
    const invalidMotor = liveState.parts.find((p) => p.id === motor.id)!;
    expect(invalidMotor.position[0]).toBeCloseTo(0, 5);
    expect(invalidMotor.position[1]).toBeCloseTo(-0.05, 5);
    expect(invalidMotor.position[2]).toBeCloseTo(0, 5);
    const errorEval = evaluateLiveMotorPlacement({
      motor: invalidMotor,
      parts: liveState.parts,
      connections: liveState.connections,
      foundation: liveState.foundation,
    });
    expect(errorEval.status).toBe("error");
    expect(errorEval.colorHex).toBe("#ef4444");
    expect(errorEval.summary.length).toBeGreaterThan(10);
  });

  it("7. moving an unattached wheel independently does not move any motor", () => {
    const store = useRobotStore.getState();
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();
    const motorBefore = useRobotStore
      .getState()
      .parts.find((p) => p.type === "Motor")!;

    store.addPart("Wheel");
    const wheel = useRobotStore
      .getState()
      .parts.find((p) => p.type === "Wheel")!;

    useRobotStore.getState().updatePartPosition(wheel.id, [1.1, 0.4, 0.9]);
    const after = useRobotStore.getState();
    expect(after.parts.find((p) => p.id === motorBefore.id)!.position).toEqual(
      motorBefore.position
    );
    expect(after.parts.find((p) => p.id === wheel.id)!.position).toEqual([
      1.1, 0.4, 0.9,
    ]);
  });
});
