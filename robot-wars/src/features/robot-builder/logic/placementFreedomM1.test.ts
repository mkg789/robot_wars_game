import { beforeEach, describe, expect, it } from "vitest";
import { useRobotStore } from "../../../store/robotStore";
import { wheelCatalogue } from "../data/wheelCatalogue";
import { validateRobotAssembly } from "./assemblyValidation";
import { syncAssemblyTransforms } from "./assemblyGraphSanitizer";
import { getMotorShaftMountOffset } from "./mounting";
import { resolvePartMountingInterfaces } from "./mountingInterfaces";
import { shouldAllowPartGizmo } from "./viewportFocus";
import {
  getWheelRelativeMountPositionForWidth,
  resolveWheelMountCandidate,
} from "./wheelMounting";

function addCataloguedWheelPart(wheelCatalogueId: "standard-rubber" | "heavy-duty" | "grip" | "small-omni"): string {
  const store = useRobotStore.getState();
  store.addPart("Wheel");
  const addedWheel = useRobotStore
    .getState()
    .parts.filter((p) => p.type === "Wheel")
    .slice(-1)[0]!;
  const def = wheelCatalogue.find((w) => w.id === wheelCatalogueId)!;

  useRobotStore.setState({
    parts: useRobotStore.getState().parts.map((p) =>
      p.id === addedWheel.id
        ? {
            ...p,
            name: def.name,
            wheelCatalogueId: def.id,
            wheelDiameter: def.diameter,
            wheelWidth: def.width,
            size: [def.diameter, def.width, def.diameter],
            mass: def.weight,
            massKg: def.massKg,
            geometry: {
              shape: "cylinder",
              diameter: def.diameter,
              axialWidth: def.width,
              axis: "x",
            },
            engineeringSpec: structuredClone(def.engineeringSpec),
          }
        : p
    ),
  });
  return addedWheel.id;
}

describe("Robot Wars M1 — Placement Freedom & Mechanical Correctness", () => {
  beforeEach(() => {
    useRobotStore.getState().startNewBuild();
    useRobotStore.getState().confirmFoundation();
  });

  it("1. unlocks TransformControls for attached motors and updates relative transforms + attached wheels", () => {
    expect(
      shouldAllowPartGizmo({
        partId: "motor-1",
        partType: "Motor",
        selected: true,
        transformMode: "translate",
        attached: true,
      })
    ).toBe(true);
    expect(
      shouldAllowPartGizmo({
        partId: "wheel-1",
        partType: "Wheel",
        selected: true,
        transformMode: "translate",
        attached: true,
      })
    ).toBe(false);
    expect(
      shouldAllowPartGizmo({
        partId: "foundation-chassis",
        partType: "Structural Block",
        selected: true,
        transformMode: "translate",
        attached: false,
      })
    ).toBe(false);

    const store = useRobotStore.getState();
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();
    const motor = useRobotStore
      .getState()
      .parts.find((p) => p.mountingZoneId === "front-left")!;
    store.selectWheelCatalogueItem("standard-rubber");
    store.assignWheel(motor.id);

    // Drag & rotate attached motor to custom coordinates via gizmo transform commit
    const customPos: [number, number, number] = [0.42, 0.28, 0.52];
    const customRot: [number, number, number] = [0, -Math.PI / 3, 0];
    useRobotStore
      .getState()
      .updatePartTransform(motor.id, customPos, customRot);

    const afterDrag = useRobotStore.getState();
    const movedMotor = afterDrag.parts.find((p) => p.id === motor.id)!;
    const attachedWheel = afterDrag.parts.find((p) => p.type === "Wheel")!;
    const mechConn = afterDrag.connections.find(
      (c) => c.type === "Mechanical" && c.childId === motor.id
    )!;
    const mwConn = afterDrag.connections.find(
      (c) => c.type === "Motor-Wheel" && c.childId === attachedWheel.id
    )!;

    expect(movedMotor.position).toEqual(customPos);
    expect(movedMotor.rotation[1]).toBeCloseTo(customRot[1], 5);
    expect(mechConn.relativePosition[0]).toBeCloseTo(customPos[0], 5);
    expect(mechConn.relativeRotation[1]).toBeCloseTo(customRot[1], 5);
    expect(mwConn.parentId).toBe(motor.id);
    expect(attachedWheel.parentAttachmentId).toBe(mwConn.id);
    expect(attachedWheel.rotation[1]).toBeCloseTo(customRot[1], 5);
    expect(attachedWheel.position[0]).toBeGreaterThan(customPos[0]);
    expect(attachedWheel.position[2]).toBeGreaterThan(customPos[2]);

    // Also test direct rotateMotor by motor ID for rotated orientation
    useRobotStore.getState().rotateMotor(motor.id, Math.PI / 4);
    const afterRotate = useRobotStore.getState();
    expect(
      afterRotate.parts.find((p) => p.id === attachedWheel.id)!.rotation[1]
    ).toBeCloseTo(Math.PI / 4, 5);
  });

  it("2. supports top, bottom, front, and rear chassis motor mounts without the 4-motor limit", () => {
    const store = useRobotStore.getState();
    const chassis = store.parts.find((p) => p.id === "foundation-chassis")!;
    const chassisIfaces = resolvePartMountingInterfaces(
      chassis,
      store.foundation
    );

    expect(
      chassisIfaces.find((i) => i.id === "foundation-top-center")?.compatibleWith
    ).toContain("motor-mount");
    expect(
      chassisIfaces.find((i) => i.id === "foundation-bottom-center")?.compatibleWith
    ).toContain("motor-mount");
    expect(
      chassisIfaces.find((i) => i.id === "foundation-front-face")?.compatibleWith
    ).toContain("motor-mount");
    expect(
      chassisIfaces.find((i) => i.id === "foundation-rear-face")?.compatibleWith
    ).toContain("motor-mount");

    store.selectMotorCatalogueItem("small-dc");
    for (const zoneId of ["front-left", "front-right", "rear-left", "rear-right"]) {
      useRobotStore.getState().selectMountZone(zoneId);
      useRobotStore.getState().placeMotor();
    }
    const topMotorId = useRobotStore
      .getState()
      .mountMotorToParent("foundation-chassis", "foundation-top-center", "small-dc");
    const bottomMotorId = useRobotStore
      .getState()
      .mountMotorToParent("foundation-chassis", "foundation-bottom-center", "small-dc");
    const frontMotorId = useRobotStore
      .getState()
      .mountMotorToParent("foundation-chassis", "foundation-front-face", "small-dc");
    const rearMotorId = useRobotStore
      .getState()
      .mountMotorToParent("foundation-chassis", "foundation-rear-face", "small-dc");

    expect(topMotorId).toBeTruthy();
    expect(bottomMotorId).toBeTruthy();
    expect(frontMotorId).toBeTruthy();
    expect(rearMotorId).toBeTruthy();

    const state = useRobotStore.getState();
    expect(state.parts.filter((p) => p.type === "Motor")).toHaveLength(8);
    expect(state.parts.find((p) => p.id === bottomMotorId)!.position[1]).toBeLessThan(0);
    // Non-lateral front mount preserves +X forward shaft orientation instead of forcing +-Z yaw
    expect(state.parts.find((p) => p.id === frontMotorId)!.rotation[1]).toBeCloseTo(0, 5);
  });

  it("3. preserves custom motor transforms across chassis resizing, motor replacement, and rebuilds", () => {
    const store = useRobotStore.getState();
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();
    const motor = useRobotStore
      .getState()
      .parts.find((p) => p.mountingZoneId === "front-left")!;
    store.selectWheelCatalogueItem("standard-rubber");
    store.assignWheel(motor.id);

    const customPos: [number, number, number] = [0.55, 0.24, 0.62];
    const customRot: [number, number, number] = [0, -Math.PI / 6, 0];
    useRobotStore.getState().updatePartTransform(motor.id, customPos, customRot);

    // Resize chassis length & width — custom position & rotation must NOT snap back to zone preset
    useRobotStore.getState().updateFoundationDimensions({ length: 2.8, width: 1.6 });
    const afterResize = useRobotStore.getState();
    const resizedMotor = afterResize.parts.find((p) => p.id === motor.id)!;
    expect(resizedMotor.position[0]).toBeCloseTo(customPos[0], 5);
    expect(resizedMotor.position[1]).toBeCloseTo(customPos[1], 5);
    expect(resizedMotor.position[2]).toBeCloseTo(customPos[2], 5);
    expect(resizedMotor.rotation[1]).toBeCloseTo(customRot[1], 5);

    // Replace motor model in that zone — custom transform & wheel flush alignment must survive
    useRobotStore.getState().selectMotorCatalogueItem("high-torque-dc");
    useRobotStore.getState().replaceMotor("front-left");
    const afterReplace = useRobotStore.getState();
    const replacedMotor = afterReplace.parts.find((p) => p.id === motor.id)!;
    const realignedWheel = afterReplace.parts.find((p) => p.type === "Wheel")!;
    expect(replacedMotor.motorCatalogueId).toBe("high-torque-dc");
    expect(replacedMotor.position[0]).toBeCloseTo(customPos[0], 5);
    expect(replacedMotor.position[2]).toBeCloseTo(customPos[2], 5);
    expect(replacedMotor.rotation[1]).toBeCloseTo(customRot[1], 5);
    expect(realignedWheel.rotation[1]).toBeCloseTo(customRot[1], 5);

    // Replace structurally-mounted motor (no mountingZoneId) via replaceDrivetrainMotors
    const topMotorId = useRobotStore
      .getState()
      .mountMotorToParent("foundation-chassis", "foundation-top-front", "small-dc")!;
    expect(
      useRobotStore.getState().replaceDrivetrainMotors([topMotorId], "standard-dc")
    ).toBe(true);
    expect(
      useRobotStore.getState().parts.find((p) => p.id === topMotorId)!.motorCatalogueId
    ).toBe("standard-dc");
  });

  it("4. fixes wheel half-width mounting offsets, rejects incompatible motors, and clears stale candidates", () => {
    const store = useRobotStore.getState();
    store.selectMotorCatalogueItem("small-dc");
    store.selectMountZone("front-left");
    store.placeMotor();
    const smallMotor = useRobotStore
      .getState()
      .parts.find((p) => p.mountingZoneId === "front-left")!;

    const compatibleWheelId = addCataloguedWheelPart("standard-rubber");
    const incompatibleWheelId = addCataloguedWheelPart("heavy-duty");

    // Rejects incompatible heavy-duty wheel on small-dc across all attachment APIs
    useRobotStore.getState().mountWheelToMotor(smallMotor.id, incompatibleWheelId);
    useRobotStore.getState().connectParts(smallMotor.id, incompatibleWheelId);
    expect(
      useRobotStore.getState().attachPart(incompatibleWheelId, smallMotor.id)
    ).toBe(false);
    expect(
      useRobotStore
        .getState()
        .connections.some((c) => c.childId === incompatibleWheelId)
    ).toBe(false);

    // Accepts compatible standard-rubber wheel and offsets by shaft + wheelWidth/2
    useRobotStore.getState().mountWheelToMotor(smallMotor.id, compatibleWheelId);
    const state = useRobotStore.getState();
    const wheelPart = state.parts.find((p) => p.id === compatibleWheelId)!;
    const mwConn = state.connections.find(
      (c) => c.type === "Motor-Wheel" && c.childId === compatibleWheelId
    )!;
    const expectedOffset = getWheelRelativeMountPositionForWidth(
      smallMotor,
      wheelPart.wheelWidth!
    );
    const shaftOnly = getMotorShaftMountOffset(smallMotor);

    expect(mwConn.relativePosition[0]).toBeCloseTo(expectedOffset[0], 5);
    expect(mwConn.relativePosition[0]).toBeCloseTo(
      shaftOnly[0] + wheelPart.wheelWidth! / 2,
      5
    );

    // Fallback in syncAssemblyTransforms also uses wheel half-width when relativePosition is corrupted
    const synced = syncAssemblyTransforms(state.parts, [
      {
        ...mwConn,
        relativePosition: undefined as unknown as [number, number, number],
      },
    ]);
    const syncedWheel = synced.find((p) => p.id === compatibleWheelId)!;
    expect(syncedWheel.position).toEqual(wheelPart.position);

    // Candidate helper highlights nearby compatible motor, ignores incompatible, clears when moved away
    useRobotStore.getState().unmountPart(compatibleWheelId);
    const unmountedState = useRobotStore.getState();
    expect(
      resolveWheelMountCandidate({
        wheelId: incompatibleWheelId,
        position: wheelPart.position,
        parts: unmountedState.parts,
        connections: unmountedState.connections,
      })
    ).toBeNull();

    const nearCandidate = resolveWheelMountCandidate({
      wheelId: compatibleWheelId,
      position: wheelPart.position,
      parts: unmountedState.parts,
      connections: unmountedState.connections,
    });
    expect(nearCandidate).toEqual({
      motorId: smallMotor.id,
      wheelId: compatibleWheelId,
    });

    const clearedCandidate = resolveWheelMountCandidate({
      wheelId: compatibleWheelId,
      position: [wheelPart.position[0] + 3.0, 0.2, 3.0],
      parts: unmountedState.parts,
      connections: unmountedState.connections,
    });
    expect(clearedCandidate).toBeNull();
  });

  it("5. detaches wheels without cascade-deletion when motors are removed and preserves valid graph state", () => {
    const store = useRobotStore.getState();
    store.selectMotorCatalogueItem("standard-dc");
    store.selectMountZone("front-left");
    store.placeMotor();
    store.selectMountZone("front-right");
    store.placeMotor();

    const leftMotor = useRobotStore
      .getState()
      .parts.find((p) => p.mountingZoneId === "front-left")!;
    store.selectWheelCatalogueItem("standard-rubber");
    store.assignWheel(leftMotor.id);
    const rightMotor = useRobotStore
      .getState()
      .parts.find((p) => p.mountingZoneId === "front-right")!;
    store.assignWheel(rightMotor.id);
    store.applySuggestedDrivetrainMapping(true);

    const leftWheelBefore = useRobotStore
      .getState()
      .parts.find((p) =>
        useRobotStore
          .getState()
          .connections.some(
            (c) => c.parentId === leftMotor.id && c.childId === p.id
          )
      )!;

    // Delete via deletePartById -> wheel remains detached in parts & survives chassis resize
    useRobotStore.getState().deletePartById(leftMotor.id);
    const afterDelete = useRobotStore.getState();
    const detachedWheel = afterDelete.parts.find(
      (p) => p.id === leftWheelBefore.id
    );
    expect(detachedWheel).toBeDefined();
    expect(detachedWheel?.parentAttachmentId).toBeUndefined();
    expect(detachedWheel?.position).toEqual(leftWheelBefore.position);
    expect(
      afterDelete.connections.some((c) => c.childId === leftWheelBefore.id)
    ).toBe(false);
    expect(afterDelete.drivetrain.left[0]).toBeNull();
    expect(afterDelete.drivetrain.right[0]).not.toBeNull();

    // Remove second motor via removeMotor(id) -> right wheel also detaches cleanly
    useRobotStore.getState().removeMotor(rightMotor.id);
    const afterSecondRemove = useRobotStore.getState();
    expect(afterSecondRemove.parts.filter((p) => p.type === "Motor")).toHaveLength(0);
    expect(afterSecondRemove.parts.filter((p) => p.type === "Wheel")).toHaveLength(2);
    expect(
      afterSecondRemove.connections.filter(
        (c) => !c.id.startsWith("conn-foundation-")
      )
    ).toHaveLength(0);

    // Detached wheels survive subsequent chassis resizing
    useRobotStore.getState().updateFoundationDimensions({ length: 2.4 });
    expect(
      useRobotStore.getState().parts.filter((p) => p.type === "Wheel")
    ).toHaveLength(2);
  });

  it("6. classifies incompatible mounting interfaces as error and catches sub-floor ground-clearance violations", () => {
    const store = useRobotStore.getState();
    const plateId = store.addStructuralPart("flat-plate")!;

    // Attach flat-plate ("plate-mount") directly onto "foundation-front-face" ("foundation-bumper")
    expect(
      useRobotStore
        .getState()
        .attachPart(plateId, "foundation-chassis", "foundation-front-face", "plate-top")
    ).toBe(true);

    const compatReport = validateRobotAssembly({
      parts: useRobotStore.getState().parts,
      connections: useRobotStore.getState().connections,
      foundation: useRobotStore.getState().foundation,
      drivetrain: useRobotStore.getState().drivetrain,
    });
    const interfaceError = compatReport.diagnostics.find(
      (d) => d.code === "incompatible-interface" && d.partId === plateId
    );
    expect(interfaceError?.severity).toBe("error");
    expect(compatReport.isValid).toBe(false);

    // Ground clearance: moving a part 6 cm below Y = 0 (previously ignored under -0.25m threshold) now triggers below-ground
    useRobotStore.getState().unmountPart(plateId);
    useRobotStore.getState().updatePartPosition(plateId, [0, -0.06, 0]);

    const clearanceReport = validateRobotAssembly({
      parts: useRobotStore.getState().parts,
      connections: useRobotStore.getState().connections,
      foundation: useRobotStore.getState().foundation,
      drivetrain: useRobotStore.getState().drivetrain,
    });
    expect(
      clearanceReport.diagnostics.some(
        (d) => d.code === "below-ground" && d.partId === plateId
      )
    ).toBe(true);
  });
});
