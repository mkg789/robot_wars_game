import type {
  RobotPart,
  RobotConnection,
} from "../../features/robot-builder/types/robot.types";
import {
  buildReplacementMotorPart,
  getMotorShaftMountOffset,
  generateMotorMountZones,
  getWheelWorldMountTransform,
  isWheelDefinitionCompatibleWithMotor,
  getBatteryMountingTransform,
  getControllerMountingTransform,
  computeAttachedChildTransform,
  computeRelativeEulerRotation,
  computeRelativeTransformBetweenParts,
  realignMotorWheelConnections,
  resolvePartMountingInterfaces,
  clampWheelDimension,
  getWheelDimensionsInMeters,
  wheelDimensionBounds,
  metersToCm,
  getDrivetrainSlotCount,
  getPoweredWheelAssemblies,
  resolveMotorMechanicalSupport,
  suggestDrivetrainMapping,
  validateDrivetrain,
  retainValidDrivetrainAssignments,
  sanitizeAssemblyGraph,
} from "../../features/robot-builder/mechanicalApi";
import { validateMotorReplacementElectricalCompatibility } from "../../features/electrical/electricalApi";
import { isMultirotorFoundation } from "../../features/robot-builder/logic/multirotorFrame";
import { evaluateMultirotorLaunchReadiness } from "../../features/robot-builder/logic/multirotorReadiness";
import {
  getBatteryCatalogue,
  getControllerCatalogue,
  getMotorCatalogue,
  getSensorCatalogue,
  getWheelCatalogue,
} from "../../hardware";
import type {
  DrivetrainSliceKeys,
  RobotStore,
  StoreSet,
} from "../robotStore.types";
import {
  createBatteryPart,
  createControllerPart,
  createSensorPart,
  resizeDrivetrainAssignments,
  resolveMotorShaftOutwardRotation,
  snapshotRemotePartMetadata,
  syncAssemblyTransforms,
} from "../assemblyStoreHelpers";

export function createDrivetrainSlice(
  set: StoreSet
): Pick<RobotStore, DrivetrainSliceKeys> {
  return {
    setDrivetrainType: (type, confirmDiscard = false) => {
      let updated = false;
      set((state) => {
        if (state.drivetrain.type === type) {
          updated = true;
          return state;
        }
        if (state.drivetrain.mappingCustomized) {
          const nextSlotCount = getDrivetrainSlotCount(type);
          const discardsAssignments = (["left", "right"] as const).some(
            (side) =>
              state.drivetrain[side]
                .slice(nextSlotCount)
                .some((assignment) => assignment !== null)
          );
          if (discardsAssignments && !confirmDiscard) return state;
          updated = true;
          return {
            drivetrain: resizeDrivetrainAssignments(
              state.drivetrain,
              type
            ),
          };
        }

        updated = true;
        return {
          drivetrain: suggestDrivetrainMapping(
            type,
            state.parts,
            state.connections,
            state.foundation
          ),
        };
      });
      return updated;
    },

    setDrivetrainAssignment: (side, index, assignment) =>
      set((state) => {
        if (index < 0 || index >= getDrivetrainSlotCount(state.drivetrain.type)) {
          return state;
        }
        if (assignment) {
          const validAssemblies = getPoweredWheelAssemblies(
            state.parts,
            state.connections,
            state.foundation
          );
          if (
            !validAssemblies.some(
              (item) =>
                item.motorId === assignment.motorId &&
                item.wheelId === assignment.wheelId
            )
          ) {
            return state;
          }
        }

        const nextAssignments = {
          left: [...state.drivetrain.left],
          right: [...state.drivetrain.right],
        };
        if (assignment) {
          for (const otherSide of ["left", "right"] as const) {
            nextAssignments[otherSide] = nextAssignments[otherSide].map(
              (item, itemIndex) =>
                item !== null &&
                !(otherSide === side && itemIndex === index) &&
                (item.motorId === assignment.motorId ||
                  item.wheelId === assignment.wheelId)
                  ? null
                  : item
            );
          }
        }
        nextAssignments[side][index] = assignment ? { ...assignment } : null;
        return {
          drivetrain: {
            ...state.drivetrain,
            ...nextAssignments,
            mappingCustomized: true,
          },
        };
      }),

    applySuggestedDrivetrainMapping: (confirmCustomized = false) => {
      let applied = false;
      set((state) => {
        if (state.drivetrain.mappingCustomized && !confirmCustomized) {
          return state;
        }
        applied = true;
        return {
          drivetrain: suggestDrivetrainMapping(
            state.drivetrain.type,
            state.parts,
            state.connections,
            state.foundation
          ),
        };
      });
      return applied;
    },

    selectMotorCatalogueItem: (motorId) =>
      set({ selectedMotorCatalogueId: motorId }),

    selectMountZone: (zoneId) =>
      set({ selectedMountZoneId: zoneId }),

    selectWheelCatalogueItem: (wheelId) => {
      const definition = getWheelCatalogue().find((wheel) => wheel.id === wheelId);
      if (!definition) return;
      set({
        selectedWheelCatalogueId: wheelId,
        selectedWheelDiameterCm: Number(metersToCm(definition.diameter).toFixed(1)),
        selectedWheelWidthCm: Number(metersToCm(definition.width).toFixed(1)),
      });
    },

    selectBatteryCatalogueItem: (batteryId) => {
      if (!getBatteryCatalogue().some((battery) => battery.id === batteryId)) return;
      set({ selectedBatteryCatalogueId: batteryId });
    },

    installBattery: (batteryId) => {
      const definition = getBatteryCatalogue().find(
        (battery) => battery.id === batteryId
      );
      if (!definition) return;

      set((state) => {
        if (!state.foundation || !state.foundation.confirmed) return state;

        const currentBatteries = state.parts.filter(
          (part) => part.type === "Battery"
        );
        const existingBattery = currentBatteries[0];
        const existingConnection = existingBattery
          ? state.connections.find(
              (connection) =>
                connection.type === "Mechanical" &&
                connection.parentId === "foundation-chassis" &&
                connection.childId === existingBattery.id
            )
          : undefined;
        const batteryIdForPart = existingBattery?.id ?? crypto.randomUUID();
        const connectionId = existingConnection?.id ?? crypto.randomUUID();
        const mount = getBatteryMountingTransform(definition, state.foundation);
        const part = createBatteryPart(
          definition,
          batteryIdForPart,
          state.foundation,
          connectionId
        );
        const connection: RobotConnection = {
          id: connectionId,
          sourceId: "foundation-chassis",
          targetId: batteryIdForPart,
          type: "Mechanical",
          parentId: "foundation-chassis",
          childId: batteryIdForPart,
          parentMountPointId: "foundation-top-center",
          childMountPointId: `battery-mount:${batteryIdForPart}`,
          relativePosition: mount.relativePosition,
          relativeRotation: [0, 0, 0],
        };
        const currentBatteryIds = new Set(
          currentBatteries.map((battery) => battery.id)
        );
        const parts = [
          ...state.parts.filter((existingPart) => existingPart.type !== "Battery"),
          part,
        ];
        const connections = [
          ...state.connections.filter(
            (existingConnection) =>
              !currentBatteryIds.has(existingConnection.parentId) &&
              !currentBatteryIds.has(existingConnection.childId)
          ),
          connection,
        ];

        const sanitized = sanitizeAssemblyGraph({
          parts,
          connections,
          electricalConnections: state.electricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId: batteryIdForPart,
          selectedWheelMotorId: state.selectedWheelMotorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });

        return {
          ...sanitized,
          parts: syncAssemblyTransforms(sanitized.parts, sanitized.connections),
          selectedBatteryCatalogueId: batteryId,
          transformMode: "translate" as const,
          moveAxis: "free" as const,
        };
      });
    },

    removeBattery: () =>
      set((state) => {
        const batteryIds = new Set(
          state.parts
            .filter((part) => part.type === "Battery")
            .map((part) => part.id)
        );
        if (batteryIds.size === 0) return state;

        const parts = state.parts.filter((part) => !batteryIds.has(part.id));
        return sanitizeAssemblyGraph({
          parts,
          connections: state.connections,
          electricalConnections: state.electricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId: batteryIds.has(state.selectedId ?? "")
            ? state.foundationId
            : state.selectedId,
          selectedWheelMotorId: state.selectedWheelMotorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });
      }),

    selectControllerCatalogueItem: (controllerId) => {
      if (!getControllerCatalogue().some((item) => item.id === controllerId)) return;
      set({ selectedControllerCatalogueId: controllerId });
    },

    installController: (controllerId) => {
      const definition = getControllerCatalogue().find(
        (controller) => controller.id === controllerId
      );
      if (!definition) return;

      set((state) => {
        if (!state.foundation || !state.foundation.confirmed) return state;

        const currentControllers = state.parts.filter(
          (part) => part.type === "Controller"
        );
        const existingController = currentControllers[0];
        const existingConnection = existingController
          ? state.connections.find(
              (connection) =>
                connection.type === "Mechanical" &&
                connection.parentId === "foundation-chassis" &&
                connection.childId === existingController.id
            )
          : undefined;
        const controllerPartId = existingController?.id ?? crypto.randomUUID();
        const connectionId = existingConnection?.id ?? crypto.randomUUID();
        const mount = getControllerMountingTransform(definition, state.foundation);
        const part = createControllerPart(
          definition,
          controllerPartId,
          state.foundation,
          connectionId
        );
        const connection: RobotConnection = {
          id: connectionId,
          sourceId: "foundation-chassis",
          targetId: controllerPartId,
          type: "Mechanical",
          parentId: "foundation-chassis",
          childId: controllerPartId,
          parentMountPointId: "foundation-top-center",
          childMountPointId: `controller-mount:${controllerPartId}`,
          relativePosition: mount.relativePosition,
          relativeRotation: [0, 0, 0],
        };
        const currentControllerIds = new Set(
          currentControllers.map((controller) => controller.id)
        );
        const parts = [
          ...state.parts.filter(
            (existingPart) => existingPart.type !== "Controller"
          ),
          part,
        ];
        const connections = [
          ...state.connections.filter(
            (existingConnection) =>
              !currentControllerIds.has(existingConnection.parentId) &&
              !currentControllerIds.has(existingConnection.childId)
          ),
          connection,
        ];

        const sanitized = sanitizeAssemblyGraph({
          parts,
          connections,
          electricalConnections: state.electricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId: controllerPartId,
          selectedWheelMotorId: state.selectedWheelMotorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });

        return {
          ...sanitized,
          parts: syncAssemblyTransforms(sanitized.parts, sanitized.connections),
          selectedControllerCatalogueId: controllerId,
          transformMode: "translate" as const,
          moveAxis: "free" as const,
        };
      });
    },

    removeController: () =>
      set((state) => {
        const controllerIds = new Set(
          state.parts
            .filter((part) => part.type === "Controller")
            .map((part) => part.id)
        );
        if (controllerIds.size === 0) return state;

        const parts = state.parts.filter((part) => !controllerIds.has(part.id));
        return sanitizeAssemblyGraph({
          parts,
          connections: state.connections,
          electricalConnections: state.electricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId: controllerIds.has(state.selectedId ?? "")
            ? state.foundationId
            : state.selectedId,
          selectedWheelMotorId: state.selectedWheelMotorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });
      }),

    selectSensorCatalogueItem: (sensorId) => {
      if (!getSensorCatalogue().some((item) => item.id === sensorId)) return;
      set({ selectedSensorCatalogueId: sensorId });
    },

    installSensor: (sensorId) => {
      const definition = getSensorCatalogue().find(
        (sensor) => sensor.id === sensorId
      );
      if (!definition) return;

      set((state) => {
        if (!state.foundation || !state.foundation.confirmed) return state;

        const existingSensors = state.parts.filter(
          (part) => part.type === "Sensor"
        );
        const sensorPartId = crypto.randomUUID();
        const connectionId = crypto.randomUUID();
        const part = createSensorPart(
          definition,
          sensorPartId,
          state.foundation,
          connectionId,
          existingSensors.length
        );
        const relativePosition: [number, number, number] = [
          part.position[0],
          part.position[1] -
            ((state.foundation.rideHeightM ?? 0) + state.foundation.height * 0.5),
          part.position[2],
        ];
        const connection: RobotConnection = {
          id: connectionId,
          sourceId: "foundation-chassis",
          targetId: sensorPartId,
          type: "Mechanical",
          parentId: "foundation-chassis",
          childId: sensorPartId,
          parentMountPointId: "foundation-top-center",
          childMountPointId: `sensor-mount:${sensorPartId}`,
          relativePosition,
          relativeRotation: [0, 0, 0],
        };

        const sanitized = sanitizeAssemblyGraph({
          parts: [...state.parts, part],
          connections: [...state.connections, connection],
          electricalConnections: state.electricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId: sensorPartId,
          selectedWheelMotorId: state.selectedWheelMotorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });

        return {
          ...sanitized,
          parts: syncAssemblyTransforms(sanitized.parts, sanitized.connections),
          selectedSensorCatalogueId: sensorId,
          transformMode: "translate" as const,
          moveAxis: "free" as const,
        };
      });
    },

    removeSensor: (partId) =>
      set((state) => {
        if (!state.parts.some((part) => part.id === partId && part.type === "Sensor")) {
          return state;
        }
        const parts = state.parts.filter((part) => part.id !== partId);
        const electricalConnections = state.electricalConnections.filter(
          (connection) =>
            connection.sourcePartId !== partId &&
            connection.targetPartId !== partId
        );
        return sanitizeAssemblyGraph({
          parts,
          connections: state.connections,
          electricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId:
            state.selectedId === partId
              ? state.foundationId
              : state.selectedId,
          selectedWheelMotorId: state.selectedWheelMotorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });
      }),

    updateSelectedWheelDimensions: (dimensions) =>
      set((state) => {
        const diameterCm = clampWheelDimension(
          dimensions.diameterCm ?? state.selectedWheelDiameterCm,
          state.selectedWheelDiameterCm,
          wheelDimensionBounds.diameterCm
        );
        const widthCm = clampWheelDimension(
          dimensions.widthCm ?? state.selectedWheelWidthCm,
          state.selectedWheelWidthCm,
          wheelDimensionBounds.widthCm
        );
        const nextState = {
          selectedWheelDiameterCm: diameterCm,
          selectedWheelWidthCm: widthCm,
        };
        const selectedMotor = state.parts.find(
          (part) => part.id === state.selectedWheelMotorId && part.type === "Motor"
        );
        const wheelDefinition = getWheelCatalogue().find(
          (wheel) => wheel.id === state.selectedWheelCatalogueId
        );
        const mountedWheel = state.parts.find(
          (part) =>
            part.type === "Wheel" &&
            state.connections.some(
              (connection) =>
                connection.type === "Motor-Wheel" &&
                connection.parentId === selectedMotor?.id &&
                connection.childId === part.id
            )
        );
        if (
          !selectedMotor ||
          !wheelDefinition ||
          mountedWheel?.wheelCatalogueId !== wheelDefinition.id
        ) return { ...state, ...nextState };

        const wheelDimensions = getWheelDimensionsInMeters({
          diameterCm,
          widthCm,
        });
        const customDefinition = {
          ...wheelDefinition,
          ...wheelDimensions,
        };
        const mount = getWheelWorldMountTransform(selectedMotor, customDefinition);
        const nextParts = state.parts.map((part) =>
          part.id === mountedWheel.id
            ? {
                ...part,
                wheelDiameter: wheelDimensions.diameter,
                wheelWidth: wheelDimensions.width,
                size: [
                  wheelDimensions.diameter,
                  wheelDimensions.width,
                  wheelDimensions.diameter,
                ] as [number, number, number],
                position: mount.position,
                rotation: mount.rotation,
                geometry: {
                  shape: "cylinder" as const,
                  diameter: wheelDimensions.diameter,
                  axialWidth: wheelDimensions.width,
                  axis: "x" as const,
                },
              }
            : part
        );
        const nextConnections = state.connections.map((connection) =>
          connection.type === "Motor-Wheel" &&
          connection.parentId === selectedMotor.id &&
          connection.childId === mountedWheel.id
            ? {
                ...connection,
                relativePosition: mount.relativePosition,
                wheelOffset: getMotorShaftMountOffset(selectedMotor),
              }
            : connection
        );

        return {
          ...nextState,
          parts: syncAssemblyTransforms(nextParts, nextConnections),
          connections: nextConnections,
        };
      }),

    selectWheelMotor: (motorId) =>
      set({ selectedWheelMotorId: motorId, selectedId: motorId }),

    finishBuild: () =>
      set((state) => {
        if (state.stage !== "drivetrain") {
          return state;
        }
        if (isMultirotorFoundation(state.foundation)) {
          if (
            !evaluateMultirotorLaunchReadiness({
              foundation: state.foundation,
              parts: state.parts,
              connections: state.connections,
              electricalConnections: state.electricalConnections,
            }).canLaunch
          ) {
            return state;
          }
          return { stage: "completed", transformMode: "select" };
        }
        if (
          !validateDrivetrain(
            state.drivetrain,
            state.parts,
            state.connections,
            state.foundation
          ).isValid
        ) {
          return state;
        }
        return { stage: "completed", transformMode: "select" };
      }),

    placeMotor: () =>
      set((state) => {
        if (!state.foundation || !state.selectedMotorCatalogueId ||
            !state.selectedMountZoneId) return state;

        const zones = generateMotorMountZones(state.foundation);
        const zone = zones.find((item) => item.id === state.selectedMountZoneId);
        const definition = getMotorCatalogue().find(
          (item) => item.id === state.selectedMotorCatalogueId
        );
        if (!zone || !definition) return state;

        const occupied = state.parts.some(
          (part) => part.mountingZoneId === zone.id
        );
        if (occupied) return state;

        const motor: RobotPart = snapshotRemotePartMetadata(definition.id, {
          id: crypto.randomUUID(),
          name: definition.name,
          type: "Motor",
          motorCatalogueId: definition.id,
          mountingZoneId: zone.id,
          position: [...zone.position] as [number, number, number],
          rotation: [...zone.rotation] as [number, number, number],
          size: [
            definition.dimensions.length,
            definition.dimensions.height,
            definition.dimensions.width,
          ],
          color: definition.color,
          geometry: structuredClone(definition.geometry),
          massKg: definition.massKg,
          mechanical: definition.mechanical
            ? structuredClone(definition.mechanical)
            : undefined,
          engineeringSpec: definition.engineeringSpec
            ? structuredClone(definition.engineeringSpec)
            : undefined,
        });

        const chassisPart = state.parts.find(
          (part) => part.id === "foundation-chassis"
        );
        const rel = chassisPart
          ? computeRelativeTransformBetweenParts(
              chassisPart,
              zone.position,
              zone.rotation
            )
          : {
              relativePosition: [
                zone.position[0],
                zone.position[1] - state.foundation.height * 0.5,
                zone.position[2],
              ] as [number, number, number],
              relativeRotation: [...zone.rotation] as [number, number, number],
            };

        const mechanicalConnection: RobotConnection = {
          id: crypto.randomUUID(),
          sourceId: "foundation-chassis",
          targetId: motor.id,
          type: "Mechanical",
          parentId: "foundation-chassis",
          childId: motor.id,
          parentMountPointId: "foundation-zone",
          childMountPointId: "motor-mount",
          relativePosition: rel.relativePosition,
          relativeRotation: rel.relativeRotation,
        };

        return {
          parts: [...state.parts, motor],
          connections: [...state.connections, mechanicalConnection],
          selectedId: motor.id,
          transformMode: "translate" as const,
          moveAxis: "free" as const,
        };
      }),

    mountMotorToParent: (parentId, parentInterfaceId, motorCatalogueId) => {
      let createdMotorId: string | null = null;
      set((state) => {
        const catalogueId = motorCatalogueId ?? state.selectedMotorCatalogueId;
        if (!state.foundation || !catalogueId) return state;

        const definition = getMotorCatalogue().find((item) => item.id === catalogueId);
        const parentPart = state.parts.find((part) => part.id === parentId);
        if (
          !definition ||
          !parentPart ||
          parentPart.type === "Wheel" ||
          parentPart.type === "Motor"
        ) {
          return state;
        }

        const motorId = crypto.randomUUID();
        const draftMotor: RobotPart = {
          id: motorId,
          name: definition.name,
          type: "Motor",
          motorCatalogueId: definition.id,
          position: [0, 0.25, 0],
          rotation: [0, -Math.PI / 2, 0],
          size: [
            definition.dimensions.length,
            definition.dimensions.height,
            definition.dimensions.width,
          ],
          color: definition.color,
          geometry: structuredClone(definition.geometry),
          massKg: definition.massKg,
          mechanical: definition.mechanical
            ? structuredClone(definition.mechanical)
            : undefined,
          engineeringSpec: definition.engineeringSpec
            ? structuredClone(definition.engineeringSpec)
            : undefined,
        };

        const parentInterfaces = resolvePartMountingInterfaces(
          parentPart,
          state.foundation
        );
        const childInterfaces = resolvePartMountingInterfaces(
          draftMotor,
          state.foundation
        );
        const preferredParentIface =
          parentInterfaces.find((i) => i.id === parentInterfaceId) ??
          parentInterfaces.find((i) => i.compatibleWith.includes("motor-mount")) ??
          parentInterfaces[0];
        const preferredChildIface =
          childInterfaces.find((i) => i.id === "motor-mount") ?? childInterfaces[0];

        if (!preferredParentIface || !preferredChildIface) return state;

        const attached = computeAttachedChildTransform(
          parentPart,
          preferredParentIface,
          draftMotor,
          preferredChildIface
        );

        const isLateralRailMount =
          preferredParentIface.kind === "foundation-rail" ||
          ((preferredParentIface.id.includes("left") ||
            preferredParentIface.id.includes("right")) &&
            !preferredParentIface.id.includes("top") &&
            !preferredParentIface.id.includes("bottom") &&
            !preferredParentIface.id.includes("front") &&
            !preferredParentIface.id.includes("rear"));

        const { worldRotation, relativeRotation } = isLateralRailMount
          ? resolveMotorShaftOutwardRotation(
              parentPart.rotation ?? [0, 0, 0],
              attached.worldPosition,
              attached.worldRotation,
              attached.relativeRotation
            )
          : {
              worldRotation: attached.worldRotation,
              relativeRotation: attached.relativeRotation,
            };

        const attachmentId = crypto.randomUUID();
        const mountedMotor: RobotPart = snapshotRemotePartMetadata(definition.id, {
          ...draftMotor,
          position: attached.worldPosition,
          rotation: worldRotation,
          parentAttachmentId: attachmentId,
        });
        const connection: RobotConnection = {
          id: attachmentId,
          sourceId: parentPart.id,
          targetId: motorId,
          parentId: parentPart.id,
          childId: motorId,
          parentMountPointId: preferredParentIface.id,
          childMountPointId: preferredChildIface.id,
          relativePosition: attached.relativePosition,
          relativeRotation,
          type: "Mechanical",
        };

        const nextConnections = [...state.connections, connection];
        const synchronizedParts = syncAssemblyTransforms(
          [...state.parts, mountedMotor],
          nextConnections
        );
        createdMotorId = motorId;

        return {
          parts: synchronizedParts,
          connections: nextConnections,
          selectedId: motorId,
          transformMode: "translate" as const,
          moveAxis: "free" as const,
        };
      });
      return createdMotorId;
    },

    replaceMotor: (zoneId) =>
      set((state) => {
        if (!state.foundation || !state.selectedMotorCatalogueId) return state;
        const definition = getMotorCatalogue().find(
          (item) => item.id === state.selectedMotorCatalogueId
        );
        const zone = generateMotorMountZones(state.foundation).find(
          (item) => item.id === zoneId
        );
        if (!definition || !zone) return state;

        const motorIds = new Set(
          state.parts
            .filter((part) => part.mountingZoneId === zoneId)
            .map((part) => part.id)
        );
        const incompatibleWheelIds = new Set(
          state.connections
            .filter(
              (connection) =>
                connection.type === "Motor-Wheel" &&
                motorIds.has(connection.parentId)
            )
            .filter((connection) => {
              const wheel = state.parts.find(
                (part) => part.id === connection.childId
              );
              const wheelDefinition = wheel?.wheelCatalogueId
                ? getWheelCatalogue().find(
                    (item) => item.id === wheel.wheelCatalogueId
                  )
                : undefined;
              return Boolean(
                wheelDefinition &&
                !wheelDefinition.compatibleMotorIds.includes(definition.id)
              );
            })
            .map((connection) => connection.childId)
        );
        const nextParts = state.parts
          .filter((part) => !incompatibleWheelIds.has(part.id))
          .map((part) =>
            part.mountingZoneId === zoneId
              ? snapshotRemotePartMetadata(
                  definition.id,
                  buildReplacementMotorPart(part, definition)
                )
              : part
          );
        const filteredConnections = state.connections.filter(
          (connection) =>
            !incompatibleWheelIds.has(connection.childId ?? connection.targetId)
        );
        const nextConnections = realignMotorWheelConnections(
          nextParts,
          filteredConnections,
          motorIds
        );

        const sanitized = sanitizeAssemblyGraph({
          parts: nextParts,
          connections: nextConnections,
          electricalConnections: state.electricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId: state.selectedId,
          selectedWheelMotorId: state.selectedWheelMotorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });

        return {
          ...sanitized,
          parts: syncAssemblyTransforms(sanitized.parts, sanitized.connections),
          selectedMountZoneId: zoneId,
        };
      }),

    replaceDrivetrainMotors: (motorIds, motorCatalogueId) => {
      const definition = getMotorCatalogue().find(
        (item) => item.id === motorCatalogueId
      );
      if (!definition || motorIds.length === 0) return false;

      let applied = false;
      set((state) => {
        const targetIds = new Set(motorIds);
        const targetMotors = state.parts.filter(
          (part) => part.type === "Motor" && targetIds.has(part.id)
        );
        if (
          targetMotors.length !== targetIds.size ||
          targetMotors.some((motor) => {
            if (!motor.mountingZoneId) return false;
            return !(state.foundation
              ? generateMotorMountZones(state.foundation).find(
                  (zone) =>
                    zone.id === motor.mountingZoneId &&
                    zone.accepts.includes(motorCatalogueId)
                )
              : undefined);
          })
        ) {
          return state;
        }

        for (const motor of targetMotors) {
          const attachedWheelConnections = state.connections.filter(
            (connection) =>
              connection.type === "Motor-Wheel" &&
              (connection.parentId ?? connection.sourceId) === motor.id
          );
          for (const connection of attachedWheelConnections) {
            const wheel = state.parts.find(
              (part) => part.id === (connection.childId ?? connection.targetId)
            );
            if (!wheel?.wheelCatalogueId) return state;
            const wheelDefinition = getWheelCatalogue().find(
              (item) => item.id === wheel.wheelCatalogueId
            );
            if (
              !wheelDefinition ||
              !wheelDefinition.compatibleMotorIds.includes(motorCatalogueId)
            ) {
              return state;
            }
          }
        }

        const nextParts = state.parts.map((part) =>
          targetIds.has(part.id) && part.type === "Motor"
            ? snapshotRemotePartMetadata(
                definition.id,
                buildReplacementMotorPart(part, definition)
              )
            : part
        );

        const electricalCheck = validateMotorReplacementElectricalCompatibility({
          preParts: state.parts,
          postParts: nextParts,
          motorIds: targetIds,
          electricalConnections: state.electricalConnections,
        });
        if (!electricalCheck.valid) {
          return state;
        }

        const nextConnections = realignMotorWheelConnections(
          nextParts,
          state.connections,
          targetIds
        );

        const retained = retainValidDrivetrainAssignments(
          state.drivetrain,
          nextParts,
          nextConnections,
          state.foundation
        );
        const sanitized = sanitizeAssemblyGraph({
          parts: nextParts,
          connections: nextConnections,
          electricalConnections: state.electricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: retained,
          hiddenPartIds: state.hiddenPartIds,
          selectedId: state.selectedId,
          selectedWheelMotorId: state.selectedWheelMotorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });

        // Never silently drop components, mechanical attachments, or electrical wiring.
        if (
          sanitized.parts.length !== state.parts.length ||
          sanitized.connections.length !== state.connections.length ||
          sanitized.electricalConnections.length !==
            state.electricalConnections.length
        ) {
          return state;
        }

        applied = true;
        return {
          ...sanitized,
          parts: syncAssemblyTransforms(sanitized.parts, sanitized.connections),
          drivetrain: retained,
        };
      });
      return applied;
    },

    removeMotor: (zoneOrMotorId) =>
      set((state) => {
        const motorIds = new Set(
          state.parts
            .filter(
              (part) =>
                part.type === "Motor" &&
                (part.mountingZoneId === zoneOrMotorId ||
                  part.id === zoneOrMotorId)
            )
            .map((part) => part.id)
        );
        if (motorIds.size === 0) return state;

        const nextParts = state.parts.filter(
          (part) => !motorIds.has(part.id)
        );
        const sanitized = sanitizeAssemblyGraph({
          parts: nextParts,
          connections: state.connections,
          electricalConnections: state.electricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId:
            state.selectedId && motorIds.has(state.selectedId)
              ? "foundation-chassis"
              : state.selectedId,
          selectedWheelMotorId:
            state.selectedWheelMotorId &&
            motorIds.has(state.selectedWheelMotorId)
              ? null
              : state.selectedWheelMotorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });

        return {
          ...sanitized,
          selectedMountZoneId:
            state.selectedMountZoneId === zoneOrMotorId
              ? null
              : state.selectedMountZoneId,
        };
      }),

    rotateMotor: (targetId, rotationY) =>
      set((state) => {
        const motors = state.parts.filter(
          (part) =>
            part.type === "Motor" &&
            (part.mountingZoneId === targetId || part.id === targetId)
        );
        if (motors.length === 0) return state;

        const currentMotor = motors[0];
        const zone =
          state.foundation && currentMotor.mountingZoneId
            ? generateMotorMountZones(state.foundation).find(
                (item) => item.id === currentMotor.mountingZoneId
              )
            : undefined;
        const baseRotationY = zone?.rotation[1] ?? currentMotor.rotation[1] ?? 0;

        let nextRotationY: number;
        if (rotationY !== undefined) {
          nextRotationY = rotationY;
        } else {
          const isBase = Math.abs(currentMotor.rotation[1] - baseRotationY) < 0.001;
          nextRotationY = isBase ? baseRotationY + Math.PI : baseRotationY;
        }

        const worldRotation: [number, number, number] = [0, nextRotationY, 0];
        const motorIds = new Set(motors.map((motor) => motor.id));
        const partsById = new Map(state.parts.map((part) => [part.id, part]));
        const nextConnections = state.connections.map((connection) => {
          const childId = connection.childId ?? connection.targetId;
          if (connection.type !== "Mechanical" || !motorIds.has(childId)) {
            return connection;
          }
          const parentPart = partsById.get(
            connection.parentId ?? connection.sourceId
          );
          const relativeRotation = parentPart
            ? computeRelativeEulerRotation(
                parentPart.rotation ?? [0, 0, 0],
                worldRotation
              )
            : worldRotation;
          return { ...connection, relativeRotation };
        });
        return {
          parts: syncAssemblyTransforms(
            state.parts.map((part) =>
              motorIds.has(part.id) ? { ...part, rotation: worldRotation } : part
            ),
            nextConnections
          ),
          connections: nextConnections,
        };
      }),

    assignWheel: (motorId) =>
      set((state) => {
        const motor = state.parts.find((part) => part.id === motorId);
        const definition = getWheelCatalogue().find(
          (wheel) => wheel.id === state.selectedWheelCatalogueId
        );
        if (
          !state.foundation ||
          !motor ||
          motor.type !== "Motor" ||
          !resolveMotorMechanicalSupport(
            motor,
            state.parts,
            state.connections,
            state.foundation
          ).supported ||
          !motor.motorCatalogueId ||
          !definition ||
          !isWheelDefinitionCompatibleWithMotor(definition, motor)
        ) return state;

        const existingConnections = state.connections.filter(
          (connection) =>
            connection.type === "Motor-Wheel" &&
            connection.parentId === motorId
        );
        const existingWheelId = existingConnections[0]?.childId;
        const existingWheel = state.parts.find(
          (part) => part.id === existingWheelId && part.type === "Wheel"
        );
        const wheelId = existingWheel?.id ?? crypto.randomUUID();
        const wheelDimensions = getWheelDimensionsInMeters({
          diameterCm: state.selectedWheelDiameterCm,
          widthCm: state.selectedWheelWidthCm,
        });
        const instanceDefinition = {
          ...definition,
          ...wheelDimensions,
        };
        const mount = getWheelWorldMountTransform(motor, instanceDefinition);
        const connection: RobotConnection = {
          id: existingConnections[0]?.id ?? crypto.randomUUID(),
          sourceId: motorId,
          targetId: wheelId,
          type: "Motor-Wheel",
          parentId: motorId,
          childId: wheelId,
          parentMountPointId: "motor-shaft",
          childMountPointId: "wheel-hub",
          relativePosition: mount.relativePosition,
          relativeRotation: [0, 0, 0],
          wheelOffset: getMotorShaftMountOffset(motor),
        };
        const discardedWheelIds = new Set(
          existingConnections
            .map((item) => item.childId)
            .filter((id) => id !== wheelId)
        );
        const wheelPart: RobotPart = snapshotRemotePartMetadata(definition.id, {
          id: wheelId,
          name: definition.name,
          type: "Wheel",
          wheelCatalogueId: definition.id,
          wheelDiameter: wheelDimensions.diameter,
          wheelWidth: wheelDimensions.width,
          position: mount.position,
          rotation: mount.rotation,
          size: [
            wheelDimensions.diameter,
            wheelDimensions.width,
            wheelDimensions.diameter,
          ],
          color: definition.color,
          parentAttachmentId: connection.id,
          geometry: {
            shape: "cylinder",
            diameter: wheelDimensions.diameter,
            axialWidth: wheelDimensions.width,
            axis: "x",
          },
          massKg: definition.massKg,
          engineeringSpec: definition.engineeringSpec
            ? structuredClone(definition.engineeringSpec)
            : undefined,
        });
        const nextParts = state.parts
          .filter((part) => !discardedWheelIds.has(part.id))
          .filter((part) => part.id !== wheelId);
        const nextConnections = state.connections.filter(
          (item) =>
            !(
              item.type === "Motor-Wheel" &&
              (item.parentId === motorId || discardedWheelIds.has(item.childId))
            )
        );
        nextConnections.push(connection);
        const sanitized = sanitizeAssemblyGraph({
          parts: [...nextParts, wheelPart],
          connections: nextConnections,
          electricalConnections: state.electricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId: motorId,
          selectedWheelMotorId: motorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });

        return {
          ...sanitized,
          parts: syncAssemblyTransforms(sanitized.parts, sanitized.connections),
        };
      }),

    mountPassiveWheel: (zoneId) => {
      let mounted = false;
      set((state) => {
        if (!state.foundation) return state;
        const zone = generateMotorMountZones(state.foundation).find(
          (item) => item.id === zoneId
        );
        const definition = getWheelCatalogue().find(
          (wheel) => wheel.id === state.selectedWheelCatalogueId
        );
        if (!zone || !definition) return state;

        const hasMotorOrPassiveInZone = state.parts.some(
          (part) => part.mountingZoneId === zoneId
        );
        if (hasMotorOrPassiveInZone) return state;

        const wheelDimensions = getWheelDimensionsInMeters({
          diameterCm: state.selectedWheelDiameterCm,
          widthCm: state.selectedWheelWidthCm,
        });
        const sideSign = zone.position[2] >= 0 ? 1 : -1;
        const lateralOutwardZ =
          sideSign *
          (state.foundation.width * 0.5 + 0.025 + wheelDimensions.width * 0.5);
        const wheelWorldPosition: [number, number, number] = [
          zone.position[0],
          zone.position[1],
          lateralOutwardZ,
        ];
        const wheelId = crypto.randomUUID();
        const chassisPart = state.parts.find(
          (part) => part.id === "foundation-chassis"
        );
        const rel = chassisPart
          ? computeRelativeTransformBetweenParts(
              chassisPart,
              wheelWorldPosition,
              zone.rotation
            )
          : {
              relativePosition: [
                wheelWorldPosition[0],
                wheelWorldPosition[1] - state.foundation.height * 0.5,
                wheelWorldPosition[2],
              ] as [number, number, number],
              relativeRotation: [...zone.rotation] as [number, number, number],
            };
        const connectionId = crypto.randomUUID();
        const connection: RobotConnection = {
          id: connectionId,
          sourceId: "foundation-chassis",
          targetId: wheelId,
          type: "Mechanical",
          parentId: "foundation-chassis",
          childId: wheelId,
          parentMountPointId: "foundation-axle-zone",
          childMountPointId: "wheel-hub",
          relativePosition: rel.relativePosition,
          relativeRotation: rel.relativeRotation,
        };
        const wheelPart: RobotPart = snapshotRemotePartMetadata(definition.id, {
          id: wheelId,
          name: `${definition.name} (Passive)`,
          type: "Wheel",
          wheelCatalogueId: definition.id,
          mountingZoneId: zone.id,
          wheelDiameter: wheelDimensions.diameter,
          wheelWidth: wheelDimensions.width,
          position: wheelWorldPosition,
          rotation: [...zone.rotation] as [number, number, number],
          size: [
            wheelDimensions.diameter,
            wheelDimensions.width,
            wheelDimensions.diameter,
          ],
          color: definition.color,
          parentAttachmentId: connectionId,
          geometry: {
            shape: "cylinder",
            diameter: wheelDimensions.diameter,
            axialWidth: wheelDimensions.width,
            axis: "x",
          },
          massKg: definition.massKg,
          engineeringSpec: definition.engineeringSpec
            ? structuredClone(definition.engineeringSpec)
            : undefined,
        });
        mounted = true;
        const sanitized = sanitizeAssemblyGraph({
          parts: [...state.parts, wheelPart],
          connections: [...state.connections, connection],
          electricalConnections: state.electricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId: wheelId,
          selectedWheelMotorId: state.selectedWheelMotorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });
        return {
          ...sanitized,
          parts: syncAssemblyTransforms(sanitized.parts, sanitized.connections),
        };
      });
      return mounted;
    },

    removeWheel: (motorIdOrWheelId) =>
      set((state) => {
        const motorWheelIds = new Set(
          state.connections
            .filter(
              (connection) =>
                connection.type === "Motor-Wheel" &&
                connection.parentId === motorIdOrWheelId
            )
            .map((connection) => connection.childId)
        );
        if (motorWheelIds.size === 0) {
          const isDirectPassiveWheel = state.parts.some(
            (part) => part.id === motorIdOrWheelId && part.type === "Wheel"
          );
          if (!isDirectPassiveWheel) return state;
          const nextParts = state.parts.filter(
            (part) => part.id !== motorIdOrWheelId
          );
          return sanitizeAssemblyGraph({
            parts: nextParts,
            connections: state.connections,
            electricalConnections: state.electricalConnections,
            foundation: state.foundation,
            foundationId: state.foundationId,
            drivetrain: state.drivetrain,
            hiddenPartIds: state.hiddenPartIds,
            selectedId:
              state.selectedId === motorIdOrWheelId
                ? state.foundationId
                : state.selectedId,
            selectedWheelMotorId: state.selectedWheelMotorId,
            selectedElectricalConnectionId: state.selectedElectricalConnectionId,
            selectedElectricalPinId: state.selectedElectricalPinId,
          });
        }
        const nextParts = state.parts.filter(
          (part) => !motorWheelIds.has(part.id)
        );
        return sanitizeAssemblyGraph({
          parts: nextParts,
          connections: state.connections,
          electricalConnections: state.electricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId: motorWheelIds.has(state.selectedId ?? "")
            ? motorIdOrWheelId
            : state.selectedId,
          selectedWheelMotorId: state.selectedWheelMotorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });
      }),
  };
}
