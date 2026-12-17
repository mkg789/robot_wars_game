import { beforeEach, describe, expect, it } from "vitest";
import {
  batteryCatalogue,
  controllerCatalogue,
  motorCatalogue,
  structuralCatalogue,
} from "../../../hardware";
import { initialParts } from "../data/initialRobot";
import {
  buildReplacementMotorPart,
  clearCategorySpecificPartFields,
  syncImportedPartFromSize,
} from "./assemblyGraphSanitizer";
import { validateRobotAssembly } from "./assemblyValidation";
import {
  evaluateComponentReplacementImpact,
  evaluateMotorMountCompatibility,
} from "./mechanicalCompatibility";
import {
  computeAttachedChildTransform,
  evaluateInterfaceCompatibility,
  resolvePartMountingInterfaces,
} from "./mountingInterfaces";
import { resolveAssemblySimulationVisualSpec } from "../../simulation/logic/simulationAssembly";
import { SimulationWorld } from "../../simulation/logic/simulationWorld";
import { STANDARD_ROBOT_WARS_ARENA } from "../../simulation/logic/arenaModel";
import { useRobotStore } from "../../../store/robotStore";
import type { AttachmentInterface, RobotPart } from "../types/robot.types";

function resetWorkshopStore() {
  useRobotStore.setState({
    parts: initialParts.map((part) => ({
      ...part,
      position: [...part.position] as [number, number, number],
      rotation: [...part.rotation] as [number, number, number],
      size: [...part.size] as [number, number, number],
    })),
    connections: [],
    hiddenPartIds: [],
    selectedId: "chassis",
    transformMode: "select",
    historyPast: [],
    historyFuture: [],
    foundation: null,
    foundationId: null,
    stage: "foundation",
    drivetrain: {
      type: "differential-2",
      left: [null],
      right: [null],
      mappingCustomized: false,
    },
    selectedMotorCatalogueId: null,
    selectedMountZoneId: null,
    selectedWheelCatalogueId: null,
    selectedWheelMotorId: null,
    selectedWheelDiameterCm: 22,
    selectedWheelWidthCm: 7,
    selectedBatteryCatalogueId: "standard-lipo",
    selectedControllerCatalogueId: "arduino-uno",
    selectedStructuralCatalogueId: "structural-rail",
  });
}

describe("Phase 4.7: Workshop Construction & Mechanical Assembly Expansion", () => {
  beforeEach(resetWorkshopStore);

  describe("1. Structural Catalogue & Canonical Dimensions", () => {
    it("provides reusable structural definitions with canonical geometry and non-fabricated provenance", () => {
      expect(structuralCatalogue.length).toBeGreaterThanOrEqual(10);
      for (const item of structuralCatalogue) {
        expect(item.dimensions.length).toBeGreaterThan(0);
        expect(item.dimensions.height).toBeGreaterThan(0);
        expect(item.dimensions.width).toBeGreaterThan(0);
        expect(item.massKg).toBeGreaterThan(0);
        expect(item.engineeringSpec.category).toBe("structural");
        expect(item.engineeringSpec.generalProvenance?.method).toBe("estimated");
      }
    });
  });

  describe("2. Mounting Interfaces & Compatibility", () => {
    it("evaluates compatible, incompatible, and explicit unknown interface compatibility honestly", () => {
      const compat = evaluateInterfaceCompatibility(
        {
          id: "rail-top",
          label: "Rail Top",
          kind: "rail-slot",
          position: [0, 0.03, 0],
          rotation: [0, 0, 0],
          compatibleWith: ["bracket-face"],
          compatibilityStatus: "compatible",
        },
        {
          id: "bracket-base",
          label: "Bracket Base",
          kind: "bracket-face",
          position: [0, -0.05, 0],
          rotation: [0, 0, 0],
          compatibleWith: ["rail-slot"],
          compatibilityStatus: "compatible",
        }
      );
      expect(compat.status).toBe("compatible");

      const incompat = evaluateInterfaceCompatibility(
        {
          id: "wheel-hub",
          label: "Wheel Hub",
          kind: "wheel-hub",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          compatibleWith: ["motor-mount"],
          compatibilityStatus: "compatible",
        },
        {
          id: "deck",
          label: "Deck",
          kind: "foundation-deck",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          compatibleWith: ["plate-mount"],
          compatibilityStatus: "compatible",
        }
      );
      expect(incompat.status).toBe("incompatible");

      const unknownIface: AttachmentInterface = {
        id: "custom",
        label: "Custom Interface",
        kind: "unknown",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        compatibleWith: [],
        compatibilityStatus: "unknown",
      };
      expect(evaluateInterfaceCompatibility(unknownIface, null).status).toBe(
        "unknown"
      );
    });

    it("computes flush relative & world attachment transforms between parent and child interfaces", () => {
      const parent: RobotPart = {
        id: "rail-1",
        name: "Rail",
        type: "Structural Block",
        structuralCatalogueId: "structural-rail",
        structuralCategory: "rail",
        position: [0.2, 0.5, 0],
        rotation: [0, 0, 0],
        size: [1.2, 0.06, 0.06],
        color: "#94a3b8",
        mass: 0.55,
      };
      const child: RobotPart = {
        id: "plate-1",
        name: "Plate",
        type: "Armor Plate",
        structuralCatalogueId: "flat-plate",
        structuralCategory: "plate",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        size: [0.6, 0.04, 0.45],
        color: "#6b7280",
        mass: 0.42,
      };

      const railTop = resolvePartMountingInterfaces(parent).find(
        (i) => i.id === "rail-top"
      )!;
      const plateBottom = resolvePartMountingInterfaces(child).find(
        (i) => i.id === "mount-bottom"
      )!;
      const result = computeAttachedChildTransform(
        parent,
        railTop,
        child,
        plateBottom
      );

      // Rail center y=0.50 + top(0.03) + plate half-height(0.02) = 0.55
      expect(result.worldPosition[0]).toBeCloseTo(0.2, 5);
      expect(result.worldPosition[1]).toBeCloseTo(0.55, 5);
      expect(result.relativePosition[1]).toBeCloseTo(0.05, 5);
    });
  });

  describe("3. Store Construction, Attachment Propagation, Preservation & Undo/Redo", () => {
    it("adds, duplicates, replaces, re-attaches, transforms, and preserves structural components", () => {
      const store = useRobotStore.getState();
      store.startNewBuild();
      expect(useRobotStore.getState().foundation?.confirmed).toBe(false);
      store.confirmFoundation();
      store.setStage("structure");
      expect(useRobotStore.getState().stage).toBe("structure");

      // Add a rail mounted to foundation
      const railId = store.addStructuralPart("structural-rail", {
        parentId: "foundation-chassis",
        parentInterfaceId: "foundation-top-center",
      });
      expect(railId).not.toBeNull();

      // Add an L-bracket mounted on top of the rail (hierarchical parent-child)
      const bracketId = store.addStructuralPart("l-bracket", {
        parentId: railId!,
        parentInterfaceId: "rail-top",
      });
      expect(bracketId).not.toBeNull();

      // Move parent rail -> child bracket must move rigidly with parent
      const railBefore = useRobotStore
        .getState()
        .parts.find((p) => p.id === railId)!;
      const bracketBefore = useRobotStore
        .getState()
        .parts.find((p) => p.id === bracketId)!;
      useRobotStore
        .getState()
        .updatePartPosition(railId!, [
          railBefore.position[0] + 0.35,
          railBefore.position[1],
          railBefore.position[2],
        ]);
      const bracketAfterParentMove = useRobotStore
        .getState()
        .parts.find((p) => p.id === bracketId)!;
      expect(bracketAfterParentMove.position[0]).toBeCloseTo(
        bracketBefore.position[0] + 0.35,
        5
      );

      // Adjust attached child position directly -> updates relative offset cleanly
      useRobotStore
        .getState()
        .updatePartPosition(bracketId!, [
          bracketAfterParentMove.position[0] + 0.1,
          bracketAfterParentMove.position[1] + 0.05,
          bracketAfterParentMove.position[2],
        ]);
      expect(
        useRobotStore
          .getState()
          .parts.find((p) => p.id === bracketId)!.position[0]
      ).toBeCloseTo(bracketAfterParentMove.position[0] + 0.1, 5);

      // Duplicate & replace structural component
      const dupId = useRobotStore.getState().duplicatePart(railId!);
      expect(dupId).not.toBeNull();
      useRobotStore.getState().replaceStructuralPart(dupId!, "box-beam");
      const replaced = useRobotStore
        .getState()
        .parts.find((p) => p.id === dupId)!;
      expect(replaced.structuralCatalogueId).toBe("box-beam");
      expect(replaced.structuralVisualShape).toBe("box-beam");

      // Resizing foundation preserves custom structural components cleanly
      useRobotStore.getState().updateFoundationDimensions({ length: 2.5 });
      expect(
        useRobotStore.getState().parts.some((p) => p.id === railId)
      ).toBe(true);
      expect(
        useRobotStore.getState().parts.some((p) => p.id === dupId)
      ).toBe(true);

      // Removing parent structural rail cleanly detaches child bracket without leaving dangling connections
      useRobotStore.getState().deletePartById(railId!);
      const remainingBracket = useRobotStore
        .getState()
        .parts.find((p) => p.id === bracketId);
      expect(remainingBracket).toBeDefined();
      expect(remainingBracket?.parentAttachmentId).toBeUndefined();
      expect(
        useRobotStore
          .getState()
          .connections.some((c) => c.parentId === railId || c.childId === railId)
      ).toBe(false);
    });

    it("supports bounded Undo and Redo across structural, transform, and drivetrain edits cleanly", () => {
      const store = useRobotStore.getState();
      store.startNewBuild();
      store.confirmFoundation();

      const initialCount = useRobotStore.getState().parts.length;
      const railId = store.addStructuralPart("crossbar", {
        parentId: "foundation-chassis",
      });
      expect(useRobotStore.getState().parts.length).toBe(initialCount + 1);
      expect(useRobotStore.getState().historyPast.length).toBeGreaterThan(0);

      // Previewing transforms does NOT pollute Undo history and can be canceled cleanly
      const prePreviewHistoryLen = useRobotStore.getState().historyPast.length;
      const crossbar = useRobotStore
        .getState()
        .parts.find((p) => p.id === railId)!;
      useRobotStore
        .getState()
        .previewPartTransform(railId!, [0.4, 0.8, 0], crossbar.rotation);
      expect(useRobotStore.getState().historyPast.length).toBe(
        prePreviewHistoryLen
      );
      expect(
        useRobotStore.getState().parts.find((p) => p.id === railId)?.position[0]
      ).toBeCloseTo(0.4, 4);

      // Cancel preview restores baseline cleanly without adding undo history
      useRobotStore
        .getState()
        .previewPartTransform(railId!, crossbar.position, crossbar.rotation);
      expect(useRobotStore.getState().historyPast.length).toBe(
        prePreviewHistoryLen
      );
      expect(
        useRobotStore.getState().parts.find((p) => p.id === railId)?.position[0]
      ).toBeCloseTo(crossbar.position[0], 4);

      // Apply commits 1 clean undo entry
      useRobotStore
        .getState()
        .updatePartTransform(railId!, [0.4, 0.8, 0], [0, 0.5, 0]);
      expect(useRobotStore.getState().historyPast.length).toBe(
        prePreviewHistoryLen + 1
      );

      // Undo restores pre-move position, then undo again removes crossbar
      expect(useRobotStore.getState().undo()).toBe(true);
      expect(
        useRobotStore.getState().parts.find((p) => p.id === railId)?.position[0]
      ).toBeCloseTo(crossbar.position[0], 4);

      expect(useRobotStore.getState().undo()).toBe(true);
      expect(
        useRobotStore.getState().parts.some((p) => p.id === railId)
      ).toBe(false);

      // Redo restores crossbar and then its transformed pose
      expect(useRobotStore.getState().redo()).toBe(true);
      expect(
        useRobotStore.getState().parts.some((p) => p.id === railId)
      ).toBe(true);
      expect(useRobotStore.getState().redo()).toBe(true);
      expect(
        useRobotStore.getState().parts.find((p) => p.id === railId)?.position[0]
      ).toBeCloseTo(0.4, 4);

      // startNewBuild resets history cleanly
      useRobotStore.getState().startNewBuild();
      expect(useRobotStore.getState().historyPast).toHaveLength(0);
      expect(useRobotStore.getState().historyFuture).toHaveLength(0);
    });
  });

  describe("4. Placement Validation, Overlap Diagnostics & Simulation Consistency", () => {
    it("detects unattached parts, out-of-bounds placement, invalid dimensions, and overlaps", () => {
      const store = useRobotStore.getState();
      store.startNewBuild();
      store.confirmFoundation();

      const id1 = store.addStructuralPart("box-beam", {
        parentId: "foundation-chassis",
        parentInterfaceId: "foundation-top-center",
      });
      const id2 = store.addStructuralPart("flat-plate", {
        parentId: "foundation-chassis",
        parentInterfaceId: "foundation-top-center",
      });
      // Detach plate and push overlapping & out of bounds
      store.detachPart(id2!);
      store.updatePartPosition(id2!, [4.5, 0.5, 0]);

      const outReport = validateRobotAssembly({
        parts: useRobotStore.getState().parts,
        connections: useRobotStore.getState().connections,
        foundation: useRobotStore.getState().foundation,
      });
      expect(
        outReport.warnings.some((d) => d.code === "outside-foundation-bounds")
      ).toBe(true);
      expect(
        outReport.warnings.some((d) => d.code === "unattached-part")
      ).toBe(true);

      // Overlap id2 directly into id1
      const pos1 = useRobotStore
        .getState()
        .parts.find((p) => p.id === id1)!.position;
      store.updatePartPosition(id2!, pos1);
      const overlapReport = validateRobotAssembly({
        parts: useRobotStore.getState().parts,
        connections: useRobotStore.getState().connections,
        foundation: useRobotStore.getState().foundation,
      });
      expect(
        overlapReport.warnings.some((d) => d.code === "component-overlap")
      ).toBe(true);

      // Non-positive mass produces an error
      store.updatePartMass(id1!, 0);
      const errorReport = validateRobotAssembly({
        parts: useRobotStore.getState().parts,
        connections: useRobotStore.getState().connections,
        foundation: useRobotStore.getState().foundation,
      });
      expect(errorReport.isValid).toBe(false);
      expect(
        errorReport.errors.some((d) => d.code === "invalid-dimension")
      ).toBe(true);
    });

    it("propagates Workshop structural additions cleanly into Simulation visual spec and OBB footprint", () => {
      const store = useRobotStore.getState();
      store.startNewBuild();
      store.confirmFoundation();

      // Add front bumper & top rail
      const bumperId = store.addStructuralPart("reinforced-bumper", {
        parentId: "foundation-chassis",
        parentInterfaceId: "foundation-front-face",
      });
      store.addStructuralPart("hex-standoff", {
        parentId: "foundation-chassis",
        parentInterfaceId: "foundation-top-front",
      });

      // Install minimum drive system for simulation
      store.installBattery(batteryCatalogue[1].id);
      store.installController(controllerCatalogue[1].id);
      store.selectMotorCatalogueItem("standard-dc");
      store.selectMountZone("front-left");
      store.placeMotor();
      store.selectMountZone("front-right");
      store.placeMotor();

      const motors = useRobotStore
        .getState()
        .parts.filter((p) => p.type === "Motor");
      store.selectWheelCatalogueItem("standard-rubber");
      for (const motor of motors) {
        store.assignWheel(motor.id);
      }
      store.setStage("drivetrain");

      const currentState = useRobotStore.getState();
      const simSpec = resolveAssemblySimulationVisualSpec({
        parts: currentState.parts,
        connections: currentState.connections,
        drivetrain: currentState.drivetrain,
      });

      const bumperVisual = simSpec.parts.find((p) => p.partId === bumperId)!;
      expect(bumperVisual).toBeDefined();
      expect(bumperVisual.structuralVisualShape).toBe("reinforced-bumper");

      const worldInit = SimulationWorld.fromAssembly({
        parts: currentState.parts,
        connections: currentState.connections,
        drivetrain: currentState.drivetrain,
        foundation: currentState.foundation,
        arena: STANDARD_ROBOT_WARS_ARENA,
      });
      expect(worldInit.success).toBe(true);
      // Footprint must enclose front bumper extending past foundation length (0.25 + 2*0.14 = 0.53m)
      expect(worldInit.world!.getRobotFootprint().lengthM).toBeGreaterThanOrEqual(
        0.52
      );
    });
  });

  describe("7. Phase 3 — Interface Kinds, Actuator Exemption, Sanitizer & Clearance", () => {
    it("separates motor-shaft from motor-mount, honors compatibleWith and supportedTypes, and preserves STL envelope faces", () => {
      const housingToHub = evaluateInterfaceCompatibility(
        {
          id: "motor-mount",
          label: "Housing",
          kind: "motor-mount",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          compatibleWith: ["foundation-rail", "bracket-face"],
          compatibilityStatus: "compatible",
        },
        {
          id: "wheel-hub",
          label: "Hub",
          kind: "wheel-hub",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          compatibleWith: ["motor-shaft"],
          compatibilityStatus: "compatible",
        }
      );
      expect(housingToHub.status).toBe("incompatible");

      const shaftToHub = evaluateInterfaceCompatibility(
        {
          id: "motor-shaft",
          label: "Shaft",
          kind: "motor-shaft",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          compatibleWith: ["wheel-hub"],
          compatibilityStatus: "compatible",
        },
        {
          id: "wheel-hub",
          label: "Hub",
          kind: "wheel-hub",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          compatibleWith: ["motor-shaft"],
          compatibilityStatus: "compatible",
        }
      );
      expect(shaftToHub.status).toBe("compatible");

      const restrictedType = evaluateInterfaceCompatibility(
        {
          id: "plate",
          label: "Sensor Plate",
          kind: "plate-mount",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          compatibleWith: ["plate-mount"],
          supportedTypes: ["Sensor"],
          compatibilityStatus: "compatible",
        },
        {
          id: "bat-base",
          label: "Battery Base",
          kind: "plate-mount",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          compatibleWith: ["plate-mount"],
          compatibilityStatus: "compatible",
        },
        { childType: "Battery" }
      );
      expect(restrictedType.status).toBe("incompatible");

      const worldZWheel: RobotPart = {
        id: "w-z",
        name: "Z Wheel",
        type: "Wheel",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        size: [0.22, 0.22, 0.08],
        color: "#222",
        mass: 0.2,
        geometry: { shape: "cylinder", diameter: 0.22, axialWidth: 0.08, axis: "z" },
      };
      const wheelHubIface = resolvePartMountingInterfaces(worldZWheel).find(
        (i) => i.id === "wheel-hub"
      );
      expect(wheelHubIface?.position[2]).toBeCloseTo(-0.04, 5);
      expect(wheelHubIface?.position[0]).toBe(0);

      const sensorIface = resolvePartMountingInterfaces({
        id: "sen-1",
        name: "ToF Sensor",
        type: "Sensor",
        sensorCatalogueId: "vl53l0x-tof",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        size: [0.025, 0.01, 0.012],
        color: "#6d28d9",
        mass: 0.005,
      });
      expect(sensorIface).toHaveLength(1);
      expect(sensorIface[0].id).toBe("component-base");
      expect(sensorIface[0].provenance?.method).toBe("estimated");

      const stlWithCustom: RobotPart = {
        id: "stl-bracket",
        name: "STL Bracket",
        type: "Structural Block",
        meshAssetId: "mock-mesh-1",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        size: [0.2, 0.1, 0.1],
        color: "#555",
        mass: 0.2,
        customMountingInterfaces: [
          {
            id: "custom-anchor",
            label: "Custom Anchor",
            kind: "bracket-face",
            position: [0, 0.05, 0],
            rotation: [0, 0, 0],
            compatibleWith: ["bracket-face"],
            compatibilityStatus: "compatible",
          },
        ],
      };
      const stlIfaces = resolvePartMountingInterfaces(stlWithCustom);
      expect(stlIfaces.some((i) => i.id === "custom-anchor")).toBe(true);
      expect(stlIfaces.some((i) => i.id === "mount-bottom")).toBe(true);
    });

    it("clears stale category fields on motor replacement and scales custom multi-box colliders", () => {
      const dirtyPart: RobotPart = {
        id: "m-replace",
        name: "Old Part",
        type: "Sensor",
        sensorCatalogueId: "vl53l0x-tof",
        electricalCatalogueId: "elec-old",
        electricalState: { switchClosed: false, fuseTripped: false },
        mountingZoneId: "front-left",
        meshAssetId: "stale-mesh",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        size: [0.1, 0.1, 0.1],
        color: "#000",
        mass: 0.1,
      };
      expect(clearCategorySpecificPartFields().electricalState).toBeUndefined();
      const replaced = buildReplacementMotorPart(dirtyPart, motorCatalogue[0]);
      expect(replaced.type).toBe("Motor");
      expect(replaced.sensorCatalogueId).toBeUndefined();
      expect(replaced.electricalCatalogueId).toBeUndefined();
      expect(replaced.electricalState).toBeUndefined();
      expect(replaced.meshAssetId).toBeUndefined();
      expect(replaced.mountingZoneId).toBe("front-left");

      const multiBoxPart: RobotPart = {
        id: "custom-multi",
        name: "Multi STL",
        type: "Structural Block",
        meshAssetId: "mesh-multi",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        size: [1.0, 0.5, 0.4],
        color: "#666",
        mass: 2,
        collisionConfig: {
          mode: "multi-box",
          boxes: [
            { id: "user-box-1", center: [0.25, 0, 0], size: [0.4, 0.5, 0.2] },
            { id: "user-box-2", center: [-0.25, 0, 0], size: [0.4, 0.5, 0.2] },
          ],
          notes: "Custom multi-box",
          envelopeSize: [1.0, 0.5, 0.4],
          envelopeCenter: [0, 0, 0],
          planarFootprint: { lengthM: 1.0, widthM: 0.4 },
          isEstimated: true,
        },
      };
      const scaledFields = syncImportedPartFromSize(
        multiBoxPart,
        [2.0, 1.0, 0.8]
      );
      expect(scaledFields.collisionConfig?.boxes).toHaveLength(2);
      expect(scaledFields.collisionConfig?.boxes[0].center[0]).toBeCloseTo(0.5, 5);
      expect(scaledFields.collisionConfig?.boxes[0].size).toEqual([0.8, 1.0, 0.4]);
    });

    it("exempts auxiliary actuators from drivetrain checks and cascades replacement wheel checks", () => {
      const store = useRobotStore.getState();
      const chassis: RobotPart = {
        id: "foundation-chassis",
        name: "Chassis",
        type: "Structural Block",
        position: [0, 0.2, 0],
        rotation: [0, 0, 0],
        size: [1.8, 0.24, 1.1],
        color: "#334155",
        mass: 12,
      };
      const servo: RobotPart = {
        id: "aux-servo",
        name: "Micro Servo",
        type: "Motor",
        motorCatalogueId: "elec-servo-actuator",
        position: [0.2, 0.3, 0],
        rotation: [0, 0, 0],
        size: [0.04, 0.04, 0.02],
        color: "#334155",
        mass: 0.055,
        parentAttachmentId: "conn-servo",
      };
      const mountEval = evaluateMotorMountCompatibility({
        motor: servo,
        parentPart: chassis,
        foundation: store.foundation,
      });
      expect(
        mountEval.checks.some((c) => c.id === "motor-shaft-orientation")
      ).toBe(false);

      const report = validateRobotAssembly({
        foundation: store.foundation,
        parts: [...store.parts, servo],
        connections: [
          {
            id: "conn-servo",
            sourceId: "foundation-chassis",
            targetId: "aux-servo",
            type: "Mechanical",
            parentId: "foundation-chassis",
            childId: "aux-servo",
            parentMountPointId: "foundation-deck-center",
            childMountPointId: "motor-mount",
            relativePosition: [0.2, 0.3, 0],
            relativeRotation: [0, 0, 0],
          },
        ],
        drivetrain: store.drivetrain,
      });
      expect(
        report.diagnostics.some((d) => d.code === "motor-missing-wheel")
      ).toBe(false);
      expect(
        report.diagnostics.some((d) => d.code === "drivetrain-invalid")
      ).toBe(false);

      // Replacement impact cascades onto attached wheel clearance when bracket shifts inward
      const rail: RobotPart = {
        id: "rail-side",
        name: "Narrow Rail",
        type: "Structural Block",
        structuralCategory: "rail",
        position: [0, 0.2, 0.65],
        rotation: [0, 0, 0],
        size: [0.8, 0.05, 0.1],
        color: "#64748b",
        mass: 0.4,
      };
      const widerRail: RobotPart = {
        ...rail,
        position: [0, 0.2, 0.45],
        size: [0.8, 0.05, 0.1],
      };
      const motor: RobotPart = {
        id: "drv-m",
        name: "Motor",
        type: "Motor",
        motorCatalogueId: "standard-dc",
        position: [0, 0.2, 0.72],
        rotation: [0, Math.PI / 2, 0],
        size: [0.1, 0.05, 0.05],
        color: "#f97316",
        mass: 0.4,
      };
      const wheel: RobotPart = {
        id: "drv-w",
        name: "Wheel",
        type: "Wheel",
        wheelCatalogueId: "standard-rubber",
        position: [0, 0.2, 0.65],
        rotation: [0, Math.PI / 2, 0],
        size: [0.07, 0.22, 0.22],
        color: "#111",
        mass: 0.2,
        geometry: { shape: "cylinder", diameter: 0.22, axialWidth: 0.07, axis: "x" },
      };
      const impact = evaluateComponentReplacementImpact({
        originalPart: rail,
        candidateReplacement: widerRail,
        parts: [chassis, rail, motor, wheel],
        connections: [
          {
            id: "c-r-m",
            sourceId: rail.id,
            targetId: motor.id,
            type: "Mechanical",
            parentId: rail.id,
            childId: motor.id,
            parentMountPointId: "rail-top",
            childMountPointId: "motor-mount",
            relativePosition: [0, 0, 0.07],
            relativeRotation: [0, 0, 0],
          },
          {
            id: "c-m-w",
            sourceId: motor.id,
            targetId: wheel.id,
            type: "Motor-Wheel",
            parentId: motor.id,
            childId: wheel.id,
            parentMountPointId: "motor-shaft",
            childMountPointId: "wheel-hub",
            relativePosition: [0, 0, -0.07],
            relativeRotation: [0, 0, 0],
          },
        ],
        foundation: store.foundation,
      });
      expect(impact.affectedChildren.some((c) => c.childId === wheel.id)).toBe(
        true
      );
    });
  });
});
