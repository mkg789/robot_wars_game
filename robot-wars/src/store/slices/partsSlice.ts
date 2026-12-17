import type {
  RobotPart,
  ComponentGeometry,
  RobotConnection,
  FoundationConfig,
} from "../../features/robot-builder/types/robot.types";
import {
  getStructuralCatalogue,
  hardwareRegistry,
} from "../../hardware";
import {
  buildCustomCollisionConfig,
  generateMotorMountZones,
  getMotorShaftMountOffset,
  getWheelRelativeMountPositionForWidth,
  getWheelWorldMountTransform,
  isMotorWheelCatalogueCompatible,
  retainValidDrivetrainAssignments,
  resolveWheelWidthForMount,
  computeAttachedChildTransform,
  computeRelativeTransformBetweenParts,
  resolveComponentPlacementProfile,
  resolveImportedFoundationSeatedPosition,
  resolveParentInterfaceIdForSurface,
  resolveResetPartTransform,
  hasAttachmentCycle,
  resolvePartMountingInterfaces,
  prepareStructuralPartReplacement,
  reanchorMountedChildrenOnParentResize,
  sanitizeAssemblyGraph,
  syncImportedPartFromSize,
} from "../../features/robot-builder/mechanicalApi";
import {
  getPartBoxExtents,
  getRawPartBoxExtents,
} from "../../features/robot-builder/logic/geometryAdapters";
import type {
  PartsSliceKeys,
  RobotStore,
  StoreGet,
  StoreRawSet,
  StoreSet,
} from "../robotStore.types";
import {
  captureAssemblySnapshot,
  createEmptyDrivetrain,
  createStructuralPartFromDefinition,
  hasCircularAttachment,
  mountPartOnAssemblyParent,
  snapshotRemotePartMetadata,
  syncAssemblyTransforms,
  syncGeometryFromSize,
  syncSizeFromGeometry,
  tupleNearlyEqual,
} from "../assemblyStoreHelpers";

function rebuildImportedFoundationCollision(
  part: RobotPart,
  orientationRotation: readonly [number, number, number]
): RobotPart["collisionConfig"] {
  if (!part.collisionConfig) return part.collisionConfig;
  const localExtents = getRawPartBoxExtents(part);
  return buildCustomCollisionConfig({
    mode: part.collisionConfig.mode,
    extents: localExtents,
    assetId: part.meshAssetId,
    customBoxes:
      part.collisionConfig.mode === "single-box" &&
      part.collisionConfig.boxes.length === 1 &&
      !part.collisionConfig.boxes[0].id.startsWith("proxy-primary")
        ? part.collisionConfig.boxes
        : undefined,
    orientationRotation,
  });
}

function applyImportedFoundationTransformState(
  part: RobotPart,
  orientationRotation: readonly [number, number, number],
  foundation: FoundationConfig | null,
  basePosition: readonly [number, number, number]
): RobotPart {
  const nextMeshTransform = part.meshTransform
    ? {
        ...part.meshTransform,
        orientationRotation: [...orientationRotation] as [
          number,
          number,
          number,
        ],
      }
    : undefined;
  const nextCollision = rebuildImportedFoundationCollision(
    part,
    orientationRotation
  );
  const candidate: RobotPart = {
    ...part,
    rotation: [0, 0, 0],
    ...(nextMeshTransform ? { meshTransform: nextMeshTransform } : {}),
    ...(nextCollision ? { collisionConfig: nextCollision } : {}),
  };
  const seatedPos = resolveImportedFoundationSeatedPosition(
    candidate,
    orientationRotation,
    foundation,
    basePosition
  );
  return {
    ...candidate,
    position: seatedPos,
  };
}

function isUprightElectronicsPart(part: RobotPart): boolean {
  if (
    part.type === "Battery" ||
    part.type === "Controller" ||
    part.type === "Sensor" ||
    part.type === "Motor Driver" ||
    part.type === "Power Module" ||
    part.type === "Communication Module"
  ) {
    return true;
  }
  if (part.type === "Motor" || part.type === "Wheel") {
    return false;
  }
  return Boolean(
    part.batteryCatalogueId ||
      part.controllerCatalogueId ||
      part.sensorCatalogueId ||
      part.motorDriverCatalogueId ||
      part.powerModuleCatalogueId ||
      part.communicationCatalogueId ||
      part.electricalCatalogueId ||
      part.electricalSpec
  );
}

function syncImportedFoundationConfig(
  foundation: FoundationConfig | null,
  updatedPart: RobotPart | undefined
): FoundationConfig | null {
  if (
    !foundation ||
    foundation.mode !== "imported" ||
    !foundation.imported ||
    !updatedPart?.meshTransform
  ) {
    return foundation;
  }
  const [worldL, worldH, worldW] = getPartBoxExtents(updatedPart);
  return {
    ...foundation,
    length: Math.max(0.05, worldL),
    height: Math.max(0.02, worldH),
    width: Math.max(0.05, worldW),
    imported: {
      ...foundation.imported,
      transform: structuredClone(updatedPart.meshTransform),
      ...(updatedPart.importedEngineering
        ? { engineering: structuredClone(updatedPart.importedEngineering) }
        : {}),
      ...(updatedPart.collisionConfig
        ? { collision: structuredClone(updatedPart.collisionConfig) }
        : {}),
    },
  };
}

export function createPartsSlice(
  set: StoreSet,
  get: StoreGet,
  trackedRawSet: StoreRawSet
): Pick<RobotStore, PartsSliceKeys> {
  return {
    deletePartById: (targetId) => {
      if (!targetId) return;

      set((state) => {
        const selectedPart = state.parts.find((part) => part.id === targetId);
        if (!selectedPart) return state;
        const deletingFoundation = targetId === state.foundationId;
        const removedIds = new Set([targetId]);
        if (deletingFoundation) {
          for (const part of state.parts) {
            if (
              part.id === "foundation-top-plate" ||
              part.id === "foundation-front-cover" ||
              part.foundationMemberRole
            ) {
              removedIds.add(part.id);
            }
          }

          const pendingIds = [...removedIds];
          while (pendingIds.length > 0) {
            const parentId = pendingIds.pop();
            if (!parentId) continue;

            for (const connection of state.connections) {
              const connectionParentId =
                connection.parentId ?? connection.sourceId;
              const childId = connection.childId ?? connection.targetId;
              if (
                connectionParentId === parentId &&
                !removedIds.has(childId)
              ) {
                removedIds.add(childId);
                pendingIds.push(childId);
              }
            }
          }
        }

        const nextParts = state.parts.filter((part) => !removedIds.has(part.id));
        const sanitized = sanitizeAssemblyGraph({
          parts: nextParts,
          connections: state.connections,
          electricalConnections: state.electricalConnections,
          foundation: deletingFoundation
            ? null
            : targetId === "foundation-top-plate" && state.foundation
              ? {
                  ...state.foundation,
                  includeTopPlate: false,
                  confirmed: false,
                }
              : targetId === "foundation-front-cover" && state.foundation
                ? {
                    ...state.foundation,
                    includeFrontCover: false,
                    confirmed: false,
                  }
                : state.foundation,
          foundationId: deletingFoundation ? null : state.foundationId,
          drivetrain: deletingFoundation ? createEmptyDrivetrain() : state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId:
            state.selectedId && removedIds.has(state.selectedId)
              ? null
              : state.selectedId,
          selectedWheelMotorId: deletingFoundation
            ? null
            : state.selectedWheelMotorId === targetId
              ? null
              : state.selectedWheelMotorId,
          selectedElectricalConnectionId: state.selectedElectricalConnectionId,
          selectedElectricalPinId: state.selectedElectricalPinId,
        });

        return {
          ...sanitized,
          ...(deletingFoundation
            ? {
                stage: "foundation" as const,
                drivetrain: createEmptyDrivetrain(),
                transformMode: "select" as const,
                selectedMotorCatalogueId: null,
                selectedMountZoneId: null,
                selectedWheelCatalogueId: null,
                selectedWheelMotorId: null,
                selectedWheelDiameterCm: 22,
                selectedWheelWidthCm: 7,
                selectedBatteryCatalogueId: "standard-lipo",
                selectedControllerCatalogueId: "arduino-uno",
              }
            : {}),
        };
      });
    },

    deleteSelected: () => {
      const selectedId = get().selectedId;
      if (!selectedId) return;
      get().deletePartById(selectedId);
    },

    updatePartTransform: (id, position, rotation, size, options) =>
      set((state) => {
        const targetPart = state.parts.find((p) => p.id === id);
        if (!targetPart) return state;

        const updatedParts = state.parts.map((part) => {
          if (part.id !== id) return part;
          const synced = size ? syncGeometryFromSize(part, size) : {};
          const importedSynced =
            size && part.meshAssetId ? syncImportedPartFromSize(part, size) : {};
          const baseMeshTransform =
            importedSynced.meshTransform ?? part.meshTransform;
          const candidatePart: RobotPart = {
            ...part,
            position,
            rotation,
            ...synced,
            ...importedSynced,
            ...(baseMeshTransform ? { meshTransform: baseMeshTransform } : {}),
          };
          if (part.id === "foundation-chassis" && Boolean(part.meshAssetId)) {
            return applyImportedFoundationTransformState(
              candidatePart,
              rotation,
              state.foundation,
              position
            );
          }
          return {
            ...candidatePart,
            ...(part.meshAssetId && baseMeshTransform
              ? {
                  meshTransform: {
                    ...baseMeshTransform,
                    orientationRotation: [...rotation] as [
                      number,
                      number,
                      number,
                    ],
                  },
                }
              : {}),
          };
        });

        const updatedTargetPart = updatedParts.find((p) => p.id === id) ?? targetPart;

        let nextConnections = state.connections.map((conn) => {
          const childId = conn.childId ?? conn.targetId;
          if (childId !== id || conn.type === "Motor-Wheel") return conn;
          const parentPart = updatedParts.find(
            (p) => p.id === (conn.parentId ?? conn.sourceId)
          );
          if (!parentPart) return conn;
          const rel = computeRelativeTransformBetweenParts(
            parentPart,
            position,
            rotation
          );
          const nextParentMountPointId =
            options?.activeSurfaceId &&
            parentPart.id === "foundation-chassis" &&
            updatedTargetPart.type !== "Motor"
              ? resolveParentInterfaceIdForSurface({
                  parentPart,
                  activeSurfaceId: options.activeSurfaceId,
                  foundation: state.foundation,
                }) ?? conn.parentMountPointId
              : conn.parentMountPointId;
          return {
            ...conn,
            parentMountPointId: nextParentMountPointId,
            relativePosition: rel.relativePosition,
            relativeRotation: rel.relativeRotation,
          };
        });

        const updatedFoundation =
          id === "foundation-chassis"
            ? syncImportedFoundationConfig(
                state.foundation,
                updatedParts.find((p) => p.id === id)
              )
            : state.foundation;

        if (size || (id === "foundation-chassis" && updatedTargetPart.meshAssetId)) {
          nextConnections = reanchorMountedChildrenOnParentResize({
            prevParts: state.parts,
            nextParts: updatedParts,
            connections: nextConnections,
            resizedPartIds: [id],
            foundation: updatedFoundation,
          });
        }

        return {
          parts: syncAssemblyTransforms(updatedParts, nextConnections),
          connections: nextConnections,
          ...(updatedFoundation !== state.foundation
            ? { foundation: updatedFoundation }
            : {}),
        };
      }),

    resetPartTransform: (id) =>
      set((state) => {
        const targetPart = state.parts.find((p) => p.id === id);
        if (!targetPart) return state;
        const profile = resolveComponentPlacementProfile(
          targetPart,
          state.connections
        );
        if (!profile.isMovable && !profile.isRotatable) return state;

        const reset = resolveResetPartTransform({
          part: targetPart,
          connections: state.connections,
          parts: state.parts,
          foundation: state.foundation,
        });

        const updatedParts = state.parts.map((part) => {
          if (part.id !== id) return part;
          if (part.id === "foundation-chassis" && Boolean(part.meshAssetId)) {
            return applyImportedFoundationTransformState(
              part,
              reset.rotation,
              state.foundation,
              reset.position
            );
          }
          const nextMeshTransform =
            part.meshAssetId && part.meshTransform
              ? {
                  ...part.meshTransform,
                  orientationRotation: [...reset.rotation] as [
                    number,
                    number,
                    number,
                  ],
                }
              : part.meshTransform;
          return {
            ...part,
            position: reset.position,
            rotation: reset.rotation,
            ...(nextMeshTransform ? { meshTransform: nextMeshTransform } : {}),
          };
        });

        let nextConnections = state.connections.map((conn) => {
          const childId = conn.childId ?? conn.targetId;
          if (childId !== id || conn.type === "Motor-Wheel") return conn;
          if (reset.relativePosition && reset.relativeRotation) {
            return {
              ...conn,
              relativePosition: reset.relativePosition,
              relativeRotation: reset.relativeRotation,
            };
          }
          const parentPart = updatedParts.find(
            (p) => p.id === (conn.parentId ?? conn.sourceId)
          );
          if (!parentPart) return conn;
          const rel = computeRelativeTransformBetweenParts(
            parentPart,
            reset.position,
            reset.rotation
          );
          return {
            ...conn,
            relativePosition: rel.relativePosition,
            relativeRotation: rel.relativeRotation,
          };
        });

        const updatedFoundation =
          id === "foundation-chassis"
            ? syncImportedFoundationConfig(
                state.foundation,
                updatedParts.find((p) => p.id === id)
              )
            : state.foundation;

        if (id === "foundation-chassis" && Boolean(targetPart.meshAssetId)) {
          nextConnections = reanchorMountedChildrenOnParentResize({
            prevParts: state.parts,
            nextParts: updatedParts,
            connections: nextConnections,
            resizedPartIds: [id],
            foundation: updatedFoundation,
          });
        }

        return {
          parts: syncAssemblyTransforms(updatedParts, nextConnections),
          connections: nextConnections,
          ...(updatedFoundation !== state.foundation
            ? { foundation: updatedFoundation }
            : {}),
        };
      }),

    previewPartTransform: (id, position, rotation, size) =>
      trackedRawSet((state) => {
        const targetPart = state.parts.find((p) => p.id === id);
        if (!targetPart) return state;

        const activePreview =
          state.activeTransformPreview?.partId === id
            ? state.activeTransformPreview
            : {
                partId: id,
                baselineSnapshot: captureAssemblySnapshot(state),
              };

        const updatedParts = state.parts.map((part) => {
          if (part.id !== id) return part;
          const synced = size ? syncGeometryFromSize(part, size) : {};
          const importedSynced =
            size && part.meshAssetId ? syncImportedPartFromSize(part, size) : {};
          const baseMeshTransform =
            importedSynced.meshTransform ?? part.meshTransform;
          const candidatePart: RobotPart = {
            ...part,
            position,
            rotation,
            ...synced,
            ...importedSynced,
            ...(baseMeshTransform ? { meshTransform: baseMeshTransform } : {}),
          };
          if (part.id === "foundation-chassis" && Boolean(part.meshAssetId)) {
            return applyImportedFoundationTransformState(
              candidatePart,
              rotation,
              state.foundation,
              position
            );
          }
          return {
            ...candidatePart,
            ...(part.meshAssetId && baseMeshTransform
              ? {
                  meshTransform: {
                    ...baseMeshTransform,
                    orientationRotation: [...rotation] as [
                      number,
                      number,
                      number,
                    ],
                  },
                }
              : {}),
          };
        });

        let nextConnections = state.connections.map((conn) => {
          const childId = conn.childId ?? conn.targetId;
          if (childId !== id || conn.type === "Motor-Wheel") return conn;
          const parentPart = updatedParts.find(
            (p) => p.id === (conn.parentId ?? conn.sourceId)
          );
          if (!parentPart) return conn;
          const rel = computeRelativeTransformBetweenParts(
            parentPart,
            position,
            rotation
          );
          return {
            ...conn,
            relativePosition: rel.relativePosition,
            relativeRotation: rel.relativeRotation,
          };
        });

        const updatedTargetPart = updatedParts.find((p) => p.id === id);
        if (
          size ||
          (id === "foundation-chassis" && updatedTargetPart?.meshAssetId)
        ) {
          nextConnections = reanchorMountedChildrenOnParentResize({
            prevParts: state.parts,
            nextParts: updatedParts,
            connections: nextConnections,
            resizedPartIds: [id],
            foundation:
              id === "foundation-chassis" && updatedTargetPart?.meshAssetId
                ? syncImportedFoundationConfig(state.foundation, updatedTargetPart)
                : state.foundation,
          });
        }

        const syncedNextParts = syncAssemblyTransforms(updatedParts, nextConnections);
        const syncedTargetPart = syncedNextParts.find((p) => p.id === id);
        const nextFoundation =
          id === "foundation-chassis" && syncedTargetPart?.meshAssetId
            ? syncImportedFoundationConfig(state.foundation, syncedTargetPart)
            : state.foundation;
        const basePart = activePreview.baselineSnapshot.parts.find(
          (p) => p.id === id
        );
        const previewedPart = syncedTargetPart;
        const isBackAtBaseline =
          Boolean(basePart && previewedPart) &&
          tupleNearlyEqual(previewedPart!.position, basePart!.position) &&
          tupleNearlyEqual(
            previewedPart!.rotation ?? [0, 0, 0],
            basePart!.rotation ?? [0, 0, 0]
          ) &&
          tupleNearlyEqual(
            previewedPart!.meshTransform?.orientationRotation ?? [0, 0, 0],
            basePart!.meshTransform?.orientationRotation ?? [0, 0, 0]
          ) &&
          tupleNearlyEqual(previewedPart!.size, basePart!.size);

        return {
          parts: syncedNextParts,
          connections: nextConnections,
          ...(nextFoundation !== state.foundation
            ? { foundation: nextFoundation }
            : {}),
          activeTransformPreview: isBackAtBaseline ? null : activePreview,
        };
      }),

    updatePartPosition: (id, position) =>
      set((state) => {
        const targetPart = state.parts.find((p) => p.id === id);
        if (!targetPart) return state;

        const updatedParts = state.parts.map((part) =>
          part.id === id ? { ...part, position } : part
        );

        const nextConnections = state.connections.map((conn) => {
          const childId = conn.childId ?? conn.targetId;
          if (childId !== id || conn.type === "Motor-Wheel") return conn;
          const parentPart = updatedParts.find(
            (p) => p.id === (conn.parentId ?? conn.sourceId)
          );
          if (!parentPart) return conn;
          const rel = computeRelativeTransformBetweenParts(
            parentPart,
            position,
            targetPart.rotation
          );
          return {
            ...conn,
            relativePosition: rel.relativePosition,
          };
        });

        return {
          parts: syncAssemblyTransforms(updatedParts, nextConnections),
          connections: nextConnections,
        };
      }),

    updatePartSize: (id, size) =>
      set((state) => {
        const updatedParts = state.parts.map((part) => {
          if (part.id !== id) return part;
          const synced = syncGeometryFromSize(part, size);
          const importedSynced = part.meshAssetId
            ? syncImportedPartFromSize(part, size)
            : {};
          return { ...part, ...synced, ...importedSynced };
        });
        const nextConnections = reanchorMountedChildrenOnParentResize({
          prevParts: state.parts,
          nextParts: updatedParts,
          connections: state.connections,
          resizedPartIds: [id],
          foundation: state.foundation,
        });

        const updatedFoundation =
          id === "foundation-chassis"
            ? syncImportedFoundationConfig(
                state.foundation,
                updatedParts.find((p) => p.id === id)
              )
            : state.foundation;

        return {
          parts: syncAssemblyTransforms(updatedParts, nextConnections),
          connections: nextConnections,
          ...(updatedFoundation !== state.foundation
            ? { foundation: updatedFoundation }
            : {}),
        };
      }),

    updatePartRotation: (id, rotation) =>
      set((state) => {
        const targetPart = state.parts.find((p) => p.id === id);
        if (!targetPart) return state;

        const updatedParts = state.parts.map((part) => {
          if (part.id !== id) return part;
          if (part.id === "foundation-chassis" && Boolean(part.meshAssetId)) {
            return applyImportedFoundationTransformState(
              part,
              rotation,
              state.foundation,
              part.position
            );
          }
          return {
            ...part,
            rotation,
            ...(part.meshAssetId && part.meshTransform
              ? {
                  meshTransform: {
                    ...part.meshTransform,
                    orientationRotation: [...rotation] as [
                      number,
                      number,
                      number,
                    ],
                  },
                }
              : {}),
          };
        });

        let nextConnections = state.connections.map((conn) => {
          const childId = conn.childId ?? conn.targetId;
          if (childId !== id || conn.type === "Motor-Wheel") return conn;
          const parentPart = updatedParts.find(
            (p) => p.id === (conn.parentId ?? conn.sourceId)
          );
          if (!parentPart) return conn;
          const rel = computeRelativeTransformBetweenParts(
            parentPart,
            targetPart.position,
            rotation
          );
          return {
            ...conn,
            relativeRotation: rel.relativeRotation,
          };
        });

        const updatedFoundation =
          id === "foundation-chassis"
            ? syncImportedFoundationConfig(
                state.foundation,
                updatedParts.find((p) => p.id === id)
              )
            : state.foundation;

        if (id === "foundation-chassis" && Boolean(targetPart.meshAssetId)) {
          nextConnections = reanchorMountedChildrenOnParentResize({
            prevParts: state.parts,
            nextParts: updatedParts,
            connections: nextConnections,
            resizedPartIds: [id],
            foundation: updatedFoundation,
          });
        }

        return {
          parts: syncAssemblyTransforms(updatedParts, nextConnections),
          connections: nextConnections,
          ...(updatedFoundation !== state.foundation
            ? { foundation: updatedFoundation }
            : {}),
        };
      }),

    updatePartGeometry: (id, geometry) =>
      set((state) => {
        const updatedParts = state.parts.map((part) => {
          if (part.id !== id) return part;
          const synced = syncSizeFromGeometry(part, geometry);
          const importedSynced = part.meshAssetId
            ? syncImportedPartFromSize(part, synced.size)
            : {};
          return { ...part, ...synced, ...importedSynced };
        });
        const nextConnections = reanchorMountedChildrenOnParentResize({
          prevParts: state.parts,
          nextParts: updatedParts,
          connections: state.connections,
          resizedPartIds: [id],
          foundation: state.foundation,
        });

        const updatedFoundation =
          id === "foundation-chassis"
            ? syncImportedFoundationConfig(
                state.foundation,
                updatedParts.find((p) => p.id === id)
              )
            : state.foundation;

        return {
          parts: syncAssemblyTransforms(updatedParts, nextConnections),
          connections: nextConnections,
          ...(updatedFoundation !== state.foundation
            ? { foundation: updatedFoundation }
            : {}),
        };
      }),

    updatePartMass: (id, massKg) =>
      set((state) => {
        const updatedParts = state.parts.map((part) =>
          part.id === id ? { ...part, mass: massKg, massKg } : part
        );

        return {
          parts: updatedParts,
        };
      }),

    addPart: (type) => {
      if (type === "Battery" || type === "Controller") return;
      const matchingCount = get().parts.filter(
        (part) => part.type === type
      ).length;

      const findPlacement = (): [number, number, number] => {
        const existing = get().parts;
        const robotCenter = existing.find((part) => part.id === "chassis")?.position ??
          [0, 0.65, 0];
        const ringCandidates: [number, number, number][] = [];

        for (let ring = 0; ring <= 4; ring += 1) {
          for (let xIndex = -ring; xIndex <= ring; xIndex += 1) {
            for (let zIndex = -ring; zIndex <= ring; zIndex += 1) {
              if (ring > 0 && Math.abs(xIndex) !== ring && Math.abs(zIndex) !== ring) {
                continue;
              }

              ringCandidates.push([
                robotCenter[0] + xIndex * 1.35,
                robotCenter[1] + 0.75,
                robotCenter[2] + zIndex * 1.35,
              ]);
            }
          }
        }

        const typeOffset = matchingCount % 4;
        const candidates = [
          ...ringCandidates.slice(typeOffset),
          ...ringCandidates.slice(0, typeOffset),
        ];

        return candidates.find((candidate) =>
          existing.every((part) => {
            const dx = candidate[0] - part.position[0];
            const dy = candidate[1] - part.position[1];
            const dz = candidate[2] - part.position[2];
            return Math.sqrt(dx * dx + dy * dy + dz * dz) > 0.9;
          })
        ) ?? [
          robotCenter[0] + ((matchingCount % 5) - 2) * 1.35,
          robotCenter[1] + 0.75,
          robotCenter[2] + 3.3,
        ];
      };

      const size: [number, number, number] =
        type === "Armor Plate"
          ? [1.5, 0.12, 1]
          : type === "Front Bumper"
            ? [1.8, 0.22, 0.12]
            : type === "Wheel"
              ? [0.38, 0.28, 0.38]
              : type === "Motor"
                ? [0.35, 0.35, 0.6]
                : [0.5, 0.5, 0.5];

      const mass =
        type === "Armor Plate"
          ? 0.4
          : type === "Front Bumper"
            ? 0.3
            : type === "Wheel"
              ? 0.5
              : type === "Motor"
                ? 0.8
                : 0.5;

      const geometry: ComponentGeometry =
        type === "Wheel"
          ? {
              shape: "cylinder",
              diameter: size[0],
              axialWidth: size[1],
              axis: "x",
            }
          : {
              shape: "box",
              length: size[0],
              height: size[1],
              width: size[2],
            };

      const newPart: RobotPart = {
        id: crypto.randomUUID(),
        name: `${type} ${matchingCount + 1}`,
        type,
        position: findPlacement(),
        rotation: [0, 0, 0],
        size,
        color:
          type === "Armor Plate"
            ? "#64748b"
            : type === "Front Bumper"
              ? "#f59e0b"
              : type === "Wheel"
                ? "#171b22"
                : type === "Motor"
                  ? "#ef4444"
                  : "#38bdf8",
        mass,
        geometry,
        massKg: mass,
      };

      set((state) => ({
        parts: [...state.parts, newPart],
        selectedId: newPart.id,
        transformMode: "translate" as const,
        moveAxis: "free" as const,
      }));
    },

    connectParts: (sourceId, targetId) => {
      set((state) => {
        if (sourceId === targetId) return state;

        const source = state.parts.find((part) => part.id === sourceId);
        const target = state.parts.find((part) => part.id === targetId);

        if (!source || !target) return state;

        if (source.type !== "Motor" || target.type !== "Wheel") {
          return state;
        }
        if (!isMotorWheelCatalogueCompatible(source, target)) {
          return state;
        }

        const alreadyConnected = state.connections.some(
          (connection) =>
            (connection.parentId ?? connection.sourceId) === sourceId &&
            (connection.childId ?? connection.targetId) === targetId
        );

        if (alreadyConnected) return state;
        if (hasCircularAttachment(state.connections, sourceId, targetId)) {
          return state;
        }

        const rel = computeRelativeTransformBetweenParts(
          source,
          target.position,
          target.rotation ?? [0, 0, 0]
        );
        const connectionId = crypto.randomUUID();
        const connections = [
          ...state.connections.filter(
            (connection) =>
              (connection.childId ?? connection.targetId) !== targetId
          ),
          {
            id: connectionId,
            sourceId,
            targetId,
            parentId: sourceId,
            childId: targetId,
            parentMountPointId: "motor-shaft",
            childMountPointId: "wheel-hub",
            relativePosition: rel.relativePosition,
            relativeRotation: rel.relativeRotation,
            type: "Motor-Wheel" as const,
            wheelOffset: getMotorShaftMountOffset(source),
          },
        ];
        const nextParts = state.parts.map((part) =>
          part.id === targetId
            ? { ...part, parentAttachmentId: connectionId }
            : part
        );

        return {
          parts: nextParts,
          connections,
          drivetrain: retainValidDrivetrainAssignments(
            state.drivetrain,
            nextParts,
            connections,
            state.foundation
          ),
        };
      });
    },

    disconnectParts: (connectionId) => {
      set((state) => {
        const disconnected = state.connections.find(
          (connection) => connection.id === connectionId
        );
        if (!disconnected) return state;

        const childId = disconnected.childId ?? disconnected.targetId;
        const connections = state.connections.filter(
          (connection) => connection.id !== connectionId
        );
        const child = state.parts.find((part) => part.id === childId);
        if (!child) {
          return {
            connections,
            drivetrain: retainValidDrivetrainAssignments(
              state.drivetrain,
              state.parts,
              connections,
              state.foundation
            ),
          };
        }

        const validAttachments = connections.filter((connection) => {
          const connectionChildId = connection.childId ?? connection.targetId;
          const parentId = connection.parentId ?? connection.sourceId;
          return (
            connectionChildId === childId &&
            state.parts.some((part) => part.id === parentId)
          );
        });
        const attachment =
          validAttachments.find(
            (connection) => connection.id === child.parentAttachmentId
          ) ?? validAttachments[0];
        const parts = state.parts.map((part) =>
          part.id === childId
            ? { ...part, parentAttachmentId: attachment?.id }
            : part
        );

        return {
          connections,
          parts,
          drivetrain: retainValidDrivetrainAssignments(
            state.drivetrain,
            parts,
            connections,
            state.foundation
          ),
        };
      });
    },

    mountWheelToMotor: (motorId, wheelId) => {
      set((state) => {
        const motor = state.parts.find((part) => part.id === motorId);
        const wheel = state.parts.find((part) => part.id === wheelId);
        if (!motor || !wheel || motor.type !== "Motor" || wheel.type !== "Wheel") {
          return state;
        }
        if (!isMotorWheelCatalogueCompatible(motor, wheel)) {
          return state;
        }
        if (hasCircularAttachment(state.connections, motorId, wheelId)) {
          return state;
        }

        const wheelWidth = resolveWheelWidthForMount(wheel);
        const shaftOffset = getMotorShaftMountOffset(motor);
        const relativePosition = getWheelRelativeMountPositionForWidth(
          motor,
          wheelWidth
        );
        const mount = getWheelWorldMountTransform(motor, { width: wheelWidth });
        const relativeRotation: [number, number, number] = [0, 0, 0];

        const remainingConnections = state.connections.filter(
          (connection) =>
            (connection.childId ?? connection.targetId) !== wheelId
        );

        const connection: RobotConnection = {
          id: crypto.randomUUID(),
          sourceId: motorId,
          targetId: wheelId,
          parentId: motorId,
          childId: wheelId,
          parentMountPointId: "motor-shaft",
          childMountPointId: "wheel-hub",
          relativePosition,
          relativeRotation,
          type: "Motor-Wheel",
          wheelOffset: shaftOffset,
        };

        const mountedParts = state.parts.map((part) =>
          part.id === wheelId
            ? {
                ...part,
                position: mount.position,
                rotation: mount.rotation,
                parentAttachmentId: connection.id,
              }
            : part
        );
        const nextConnections = [...remainingConnections, connection];
        const synchronizedParts = syncAssemblyTransforms(
          mountedParts,
          nextConnections
        );

        return {
          parts: synchronizedParts,
          connections: nextConnections,
          drivetrain: retainValidDrivetrainAssignments(
            state.drivetrain,
            synchronizedParts,
            nextConnections,
            state.foundation
          ),
        };
      });
    },

    unmountPart: (childId) => {
      set((state) => {
        const child = state.parts.find((part) => part.id === childId);
        if (!child) return state;
        const parts = state.parts.map((part) =>
          part.id === childId
            ? { ...part, parentAttachmentId: undefined }
            : part
        );
        const connections = state.connections.filter(
          (connection) =>
            (connection.childId ?? connection.targetId) !== childId
        );

        return {
          parts,
          connections,
          drivetrain: retainValidDrivetrainAssignments(
            state.drivetrain,
            parts,
            connections,
            state.foundation
          ),
        };
      });
    },

    selectStructuralCatalogueItem: (structuralId) => {
      if (!getStructuralCatalogue().some((item) => item.id === structuralId)) return;
      set({ selectedStructuralCatalogueId: structuralId });
    },

    addStructuralPart: (structuralId, options) => {
      const definition = getStructuralCatalogue().find(
        (item) => item.id === structuralId
      );
      if (!definition) return null;

      const newId = crypto.randomUUID();
      set((state) => {
        const existingSameCount = state.parts.filter(
          (p) => p.structuralCatalogueId === structuralId
        ).length;
        const parentPart = options?.parentId
          ? state.parts.find((p) => p.id === options.parentId)
          : state.parts.find((p) => p.id === "foundation-chassis");

        let position: [number, number, number] = [0, 0.5, 0];
        let rotation: [number, number, number] = [0, 0, 0];
        const nextConnections = [...state.connections];
        let attachmentId: string | undefined;

        const draftPart = createStructuralPartFromDefinition(
          definition,
          newId,
          position,
          rotation
        );
        draftPart.name =
          existingSameCount > 0
            ? `${definition.name} ${existingSameCount + 1}`
            : definition.name;

        if (parentPart) {
          const parentInterfaces = resolvePartMountingInterfaces(
            parentPart,
            state.foundation
          );
          const childInterfaces = resolvePartMountingInterfaces(
            draftPart,
            state.foundation
          );
          const fallbackParentInterfaceId =
            definition.category === "bumper"
              ? "foundation-front-face"
              : definition.category === "rail"
                ? "foundation-left-rail"
                : "foundation-top-center";
          const parentIface =
            parentInterfaces.find((i) => i.id === options?.parentInterfaceId) ??
            parentInterfaces.find((i) => i.id === fallbackParentInterfaceId) ??
            parentInterfaces[0];
          const childIface =
            childInterfaces.find((i) => i.id === options?.childInterfaceId) ??
            childInterfaces[0];

          if (parentIface && childIface) {
            const attached = computeAttachedChildTransform(
              parentPart,
              parentIface,
              draftPart,
              childIface
            );
            position = attached.worldPosition;
            rotation = attached.worldRotation;
            attachmentId = crypto.randomUUID();
            nextConnections.push({
              id: attachmentId,
              sourceId: parentPart.id,
              targetId: newId,
              parentId: parentPart.id,
              childId: newId,
              parentMountPointId: parentIface.id,
              childMountPointId: childIface.id,
              relativePosition: attached.relativePosition,
              relativeRotation: attached.relativeRotation,
              type: "Mechanical",
            });
          }
        } else {
          const topY = definition.dimensions.height * 0.5 + 0.1;
          position = [(existingSameCount % 4) * 0.25, topY, 0];
        }

        const finalPart: RobotPart = {
          ...draftPart,
          position,
          rotation,
          parentAttachmentId: attachmentId,
        };
        const synchronizedParts = syncAssemblyTransforms(
          [...state.parts, finalPart],
          nextConnections
        );

        return {
          parts: synchronizedParts,
          connections: nextConnections,
          selectedId: newId,
          selectedStructuralCatalogueId: structuralId,
          transformMode: "translate" as const,
          moveAxis: "free" as const,
        };
      });

      return newId;
    },

    installHardwareComponent: (componentId, options) => {
      const mod = hardwareRegistry.get(componentId);
      if (!mod) return null;

      const storeState = get();

      if (mod.category === "structural-components") {
        if (mod.specs.foundationProfile) {
          storeState.selectFoundationModel(mod.id);
          return get().parts.some((p) => p.id === "foundation-chassis")
            ? "foundation-chassis"
            : null;
        }
        if (mod.specs.structuralProfile) {
          return storeState.addStructuralPart(mod.id, options);
        }
      }

      if (!storeState.foundation || !storeState.foundation.confirmed) {
        return null;
      }

      const mountViaParent = (params: {
        partType: RobotPart["type"];
        extraFields?: Partial<RobotPart>;
      }): string | null => {
        const newId = options?.id ?? crypto.randomUUID();
        let createdId: string | null = null;
        set((state) => {
          if (!state.foundation || !state.foundation.confirmed) return state;
          const dims: [number, number, number] = [
            mod.specs.dimensions.length,
            mod.specs.dimensions.height,
            mod.specs.dimensions.width,
          ];
          const existingCount = state.parts.filter(
            (p) =>
              p.electricalCatalogueId === mod.id ||
              p.electricalCatalogueId === mod.specs.electricalCatalogueProfile?.id ||
              p.batteryCatalogueId === mod.id ||
              p.controllerCatalogueId === mod.id ||
              p.sensorCatalogueId === mod.id ||
              p.motorCatalogueId === mod.id
          ).length;
          const offsetCol = (existingCount % 3) - 1;
          const offsetRow = (Math.floor(existingCount / 3) % 3) - 1;
          const deckBaseY =
            (state.foundation.rideHeightM ?? 0) +
            state.foundation.height +
            (state.foundation.includeTopPlate
              ? (state.foundation.topPlateThickness ?? 0.006)
              : 0) +
            dims[1] * 0.5 +
            0.005;
          const defaultPos: [number, number, number] = options?.position ?? [
            Number((offsetCol * 0.085).toFixed(3)),
            Number(deckBaseY.toFixed(4)),
            Number((offsetRow * 0.075).toFixed(3)),
          ];

          const basePart: RobotPart = {
            id: newId,
            name:
              options?.name ??
              (existingCount > 0 ? `${mod.name} #${existingCount + 1}` : mod.name),
            type: params.partType,
            position: [...defaultPos] as [number, number, number],
            rotation: [0, 0, 0],
            size: dims,
            color: mod.specs.color,
            mass: mod.specs.massKg,
            massKg: mod.specs.massKg,
            geometry: structuredClone(mod.specs.geometry),
            ...(mod.specs.engineeringSpec
              ? { engineeringSpec: structuredClone(mod.specs.engineeringSpec) }
              : {}),
            ...(mod.specs.electricalCatalogueProfile
              ? {
                  electricalCatalogueId: mod.specs.electricalCatalogueProfile.id,
                  electricalSpec: {
                    specId: `elec-${newId}`,
                    partId: newId,
                    ...structuredClone(
                      mod.specs.electricalCatalogueProfile.electricalSpecTemplate
                    ),
                  },
                }
              : {}),
            ...params.extraFields,
          };

          const draftPart = snapshotRemotePartMetadata(mod.id, basePart);
          const mounted = mountPartOnAssemblyParent({
            state,
            draftPart,
            parentId: options?.parentId,
            parentInterfaceId: options?.parentInterfaceId,
            childInterfaceId: options?.childInterfaceId,
            explicitPosition: options?.position,
          });
          createdId = mounted.mountedPartId;

          return {
            parts: mounted.parts,
            connections: mounted.connections,
            selectedId: mounted.mountedPartId,
            transformMode: "translate" as const,
            moveAxis: "free" as const,
          };
        });
        return createdId;
      };

      if (mod.category === "batteries" && mod.specs.batteryProfile) {
        if (
          (!options?.parentId || options.parentId === "foundation-chassis") &&
          !options?.allowMultiple &&
          !options?.position
        ) {
          storeState.installBattery(mod.id);
          return (
            get().parts.find(
              (p) => p.type === "Battery" && p.batteryCatalogueId === mod.id
            )?.id ?? null
          );
        }
        return mountViaParent({
          partType: "Battery",
          extraFields: {
            batteryCatalogueId: mod.id,
            electrical: { ...mod.specs.batteryProfile.workshopElectrical },
          },
        });
      }

      if (mod.category === "controllers" && mod.specs.controllerProfile) {
        if (
          (!options?.parentId || options.parentId === "foundation-chassis") &&
          !options?.allowMultiple &&
          !options?.position
        ) {
          storeState.installController(mod.id);
          return (
            get().parts.find(
              (p) => p.type === "Controller" && p.controllerCatalogueId === mod.id
            )?.id ?? null
          );
        }
        return mountViaParent({
          partType: "Controller",
          extraFields: {
            controllerCatalogueId: mod.id,
            electrical: { ...mod.specs.controllerProfile.workshopElectrical },
          },
        });
      }

      if (mod.category === "sensors" && mod.specs.sensorProfile) {
        if (
          (!options?.parentId || options.parentId === "foundation-chassis") &&
          !options?.parentInterfaceId &&
          !options?.position
        ) {
          const prevIds = new Set(get().parts.map((p) => p.id));
          storeState.installSensor(mod.id);
          return (
            get().parts.find(
              (p) =>
                !prevIds.has(p.id) &&
                p.type === "Sensor" &&
                p.sensorCatalogueId === mod.id
            )?.id ?? null
          );
        }
        return mountViaParent({
          partType: "Sensor",
          extraFields: {
            sensorCatalogueId: mod.id,
            electrical: { ...mod.specs.sensorProfile.workshopElectrical },
          },
        });
      }

      if (mod.category === "motors" && mod.specs.motorProfile) {
        if (mod.specs.motorProfile.isDrivetrainMotor !== false) {
          if (options?.parentId && options.parentId !== "foundation-chassis") {
            return storeState.mountMotorToParent(
              options.parentId,
              options.parentInterfaceId,
              mod.id
            );
          }
          const zones = generateMotorMountZones(storeState.foundation);
          const occupied = new Set(
            storeState.parts.map((p) => p.mountingZoneId).filter(Boolean)
          );
          const targetZoneId =
            options?.mountZoneId ??
            zones.find((z) => !occupied.has(z.id))?.id ??
            null;
          if (!targetZoneId) return null;
          const prevIds = new Set(get().parts.map((p) => p.id));
          storeState.selectMotorCatalogueItem(mod.id);
          storeState.selectMountZone(targetZoneId);
          storeState.placeMotor();
          return (
            get().parts.find(
              (p) => !prevIds.has(p.id) && p.type === "Motor"
            )?.id ?? null
          );
        }

        // Auxiliary actuators (servos, solenoids, non-drivetrain DC motors)
        const actuatorPartType =
          mod.specs.electricalCatalogueProfile?.partType ?? "Structural Block";
        return mountViaParent({
          partType: actuatorPartType,
          extraFields: {
            motorCatalogueId: mod.id,
            mechanical: { ...mod.specs.motorProfile.mechanical },
          },
        });
      }

      if (mod.category === "wheels" && mod.specs.wheelProfile) {
        storeState.selectWheelCatalogueItem(mod.id);
        if (options?.motorId) {
          const prevWheelId = get().connections.find(
            (c) => c.type === "Motor-Wheel" && c.parentId === options.motorId
          )?.childId;
          storeState.assignWheel(options.motorId);
          return (
            get().connections.find(
              (c) => c.type === "Motor-Wheel" && c.parentId === options.motorId
            )?.childId ??
            prevWheelId ??
            null
          );
        }
        if (options?.mountZoneId) {
          const mounted = storeState.mountPassiveWheel(options.mountZoneId);
          if (!mounted) return null;
          return (
            get().parts.find(
              (p) =>
                p.type === "Wheel" &&
                p.mountingZoneId === options.mountZoneId
            )?.id ?? null
          );
        }
        return null;
      }

      if (
        mod.category === "motor-drivers" ||
        mod.category === "communication-modules" ||
        mod.specs.powerModuleProfile ||
        mod.specs.electricalCatalogueProfile
      ) {
        const partType =
          mod.specs.electricalCatalogueProfile?.partType ?? "Structural Block";
        return mountViaParent({ partType });
      }

      return null;
    },

    replaceStructuralPart: (partId, structuralId) => {
      const definition = getStructuralCatalogue().find(
        (item) => item.id === structuralId
      );
      if (!definition) return false;

      let applied = false;
      set((state) => {
        const existing = state.parts.find((p) => p.id === partId);
        if (!existing) return state;
        if (
          partId === "foundation-chassis" ||
          partId.startsWith("foundation-") ||
          existing.type === "Motor" ||
          existing.type === "Wheel" ||
          existing.type === "Battery" ||
          existing.type === "Controller"
        ) {
          return state;
        }

        const plan = prepareStructuralPartReplacement({
          originalPart: existing,
          definition,
          parts: state.parts,
          connections: state.connections,
          foundation: state.foundation,
        });

        let warningMessage: string | null = null;
        if (plan.replacementImpact.brokenCount > 0) {
          const brokenNames = plan.replacementImpact.affectedChildren
            .filter((c) => c.evaluation.status === "incompatible")
            .map((c) => c.childName)
            .join(", ");
          warningMessage = `Replacing ${existing.name} with ${definition.name} breaks mount compatibility for: ${brokenNames}. Inspect attachment diagnostics.`;
        } else if (!plan.parentCompatible && plan.parentIssue) {
          warningMessage = `Replacing ${existing.name} with ${definition.name} has parent mount warning: ${plan.parentIssue}`;
        } else if (plan.replacementImpact.warningCount > 0) {
          warningMessage = `Replaced ${existing.name} with ${definition.name}; ${plan.replacementImpact.warningCount} child attachment(s) carry sizing/fit advisories.`;
        }

        const sanitized = sanitizeAssemblyGraph({
          parts: plan.parts,
          connections: plan.connections,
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

        applied = true;
        return {
          ...sanitized,
          parts: syncAssemblyTransforms(sanitized.parts, sanitized.connections),
          lastReplacementWarning: warningMessage,
        };
      });

      return applied;
    },

    duplicatePart: (partId) => {
      const source = get().parts.find((p) => p.id === partId);
      if (!source || source.id.startsWith("foundation-")) return null;
      if (source.type === "Battery" || source.type === "Controller") return null;
      if (source.type === "Motor" || source.type === "Wheel") return null;

      const newId = crypto.randomUUID();
      set((state) => {
        const target = state.parts.find((p) => p.id === partId);
        if (!target) return state;

        const cloned = structuredClone(target);
        const duplicate: RobotPart = {
          ...cloned,
          id: newId,
          name: `${target.name} Copy`,
          position: [
            target.position[0] + 0.18,
            target.position[1],
            target.position[2] + 0.18,
          ],
          parentAttachmentId: undefined,
          ...(cloned.electricalSpec
            ? {
                electricalSpec: {
                  ...cloned.electricalSpec,
                  specId: `elec-${newId}`,
                  partId: newId,
                },
              }
            : {}),
        };

        return {
          parts: [...state.parts, duplicate],
          selectedId: newId,
        };
      });

      return newId;
    },

    attachPart: (childId, parentId, parentInterfaceId, childInterfaceId) => {
      if (!childId || !parentId || childId === parentId) return false;
      if (childId === "foundation-chassis") return false;

      let attached = false;
      set((state) => {
        const childPart = state.parts.find((p) => p.id === childId);
        const parentPart = state.parts.find((p) => p.id === parentId);
        if (!childPart || !parentPart) return state;

        const filteredConnections = state.connections.filter(
          (conn) => (conn.childId ?? conn.targetId) !== childId
        );
        if (hasAttachmentCycle(filteredConnections, parentId, childId)) {
          return state;
        }

        const parentInterfaces = resolvePartMountingInterfaces(
          parentPart,
          state.foundation
        );
        const childInterfaces = resolvePartMountingInterfaces(
          childPart,
          state.foundation
        );
        const parentIface =
          parentInterfaces.find((i) => i.id === parentInterfaceId) ??
          parentInterfaces[0];
        const childIface =
          childInterfaces.find((i) => i.id === childInterfaceId) ??
          childInterfaces[0];

        const isMotorWheel =
          parentPart.type === "Motor" && childPart.type === "Wheel";
        if (isMotorWheel && !isMotorWheelCatalogueCompatible(parentPart, childPart)) {
          return state;
        }
        const connectionType: RobotConnection["type"] = isMotorWheel
          ? "Motor-Wheel"
          : "Mechanical";

        const attachmentId = crypto.randomUUID();
        let relPos: [number, number, number];
        let relRot: [number, number, number];

        if (isMotorWheel) {
          relPos = getWheelRelativeMountPositionForWidth(
            parentPart,
            resolveWheelWidthForMount(childPart)
          );
          relRot = [0, 0, 0];
        } else if (parentIface && childIface) {
          const result = computeAttachedChildTransform(
            parentPart,
            parentIface,
            childPart,
            childIface
          );
          const isHorizontalTopMount =
            (parentIface.kind === "foundation-deck" ||
              parentIface.id.includes("top")) &&
            Math.abs(parentIface.rotation[0]) < 0.1 &&
            Math.abs(parentIface.rotation[2]) < 0.1 &&
            Math.abs(parentPart.rotation?.[0] ?? 0) < 0.1 &&
            Math.abs(parentPart.rotation?.[2] ?? 0) < 0.1;
          if (isUprightElectronicsPart(childPart) && isHorizontalTopMount) {
            const rel = computeRelativeTransformBetweenParts(
              parentPart,
              result.worldPosition,
              [0, result.worldRotation[1], 0]
            );
            relPos = [...rel.relativePosition];
            relRot = [...rel.relativeRotation];
          } else {
            relPos = result.relativePosition;
            relRot = result.relativeRotation;
          }
        } else {
          const safeChildRot: [number, number, number] =
            isUprightElectronicsPart(childPart)
              ? [0, childPart.rotation?.[1] ?? 0, 0]
              : [...(childPart.rotation ?? [0, 0, 0])];
          const rel = computeRelativeTransformBetweenParts(
            parentPart,
            childPart.position,
            safeChildRot
          );
          relPos = [...rel.relativePosition];
          relRot = [...rel.relativeRotation];
        }

        const newConnection: RobotConnection = {
          id: attachmentId,
          sourceId: parentId,
          targetId: childId,
          parentId,
          childId,
          parentMountPointId: parentIface?.id ?? (isMotorWheel ? "motor-shaft" : "generic-mount"),
          childMountPointId: childIface?.id ?? (isMotorWheel ? "wheel-hub" : "generic-mount"),
          relativePosition: relPos,
          relativeRotation: relRot,
          type: connectionType,
          ...(isMotorWheel
            ? { wheelOffset: getMotorShaftMountOffset(parentPart) }
            : {}),
        };

        const nextConnections = [...filteredConnections, newConnection];
        const updatedParts = state.parts.map((part) =>
          part.id === childId
            ? { ...part, parentAttachmentId: attachmentId }
            : part
        );
        const synchronizedParts = syncAssemblyTransforms(
          updatedParts,
          nextConnections
        );
        attached = true;

        return {
          parts: synchronizedParts,
          connections: nextConnections,
          drivetrain: retainValidDrivetrainAssignments(
            state.drivetrain,
            synchronizedParts,
            nextConnections,
            state.foundation
          ),
        };
      });

      return attached;
    },

    detachPart: (childId) => {
      get().unmountPart(childId);
    },
  };
}
