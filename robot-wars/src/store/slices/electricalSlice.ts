import type {
  RobotPart,
  ComponentType,
} from "../../features/robot-builder/mechanicalApi";
import {
  reanchorMountedChildrenOnParentResize,
  sanitizeAssemblyGraph,
  syncAssemblyTransforms,
} from "../../features/robot-builder/mechanicalApi";
import { clearCategorySpecificPartFields } from "../../features/robot-builder/logic/assemblyGraphSanitizer";
import {
  getFoundationGeometryDescriptor,
  resolveActiveDeckSurface,
} from "../../features/robot-builder/logic/geometryAdapters";
import {
  getElectricalCatalogueItem,
  resolvePartElectricalSpec,
  validateElectricalAssembly,
} from "../../features/electrical/electricalApi";
import type {
  ElectricalComponentSpec,
  ElectricalConnection,
} from "../../features/electrical/electricalApi";
import type {
  ElectricalSliceKeys,
  RobotStore,
  StoreGet,
  StoreSet,
} from "../robotStore.types";
import {
  mountPartOnAssemblyParent,
  snapshotRemotePartMetadata,
} from "../assemblyStoreHelpers";

export function createElectricalSlice(
  set: StoreSet,
  get: StoreGet
): Pick<RobotStore, ElectricalSliceKeys> {
  return {
    assignPartElectricalSpec: (partId, spec) => {
      set((state) => {
        if (!state.parts.some((p) => p.id === partId)) return state;
        return {
          parts: state.parts.map((part) =>
            part.id === partId
              ? {
                  ...part,
                  electricalSpec: structuredClone({ ...spec, partId }),
                }
              : part
          ),
        };
      });
    },

    addElectricalConnection: (conn) => {
      const newId = conn.id ?? crypto.randomUUID();
      let created = false;
      set((state) => {
        const srcExists = state.parts.some((p) => p.id === conn.sourcePartId);
        const dstExists = state.parts.some((p) => p.id === conn.targetPartId);
        if (!srcExists || !dstExists) return state;

        const nextConnection: ElectricalConnection = {
          ...structuredClone(conn),
          id: newId,
        };
        created = true;
        return {
          electricalConnections: [...state.electricalConnections, nextConnection],
        };
      });
      return created ? newId : null;
    },

    updateElectricalConnection: (connectionId, patch) => {
      set((state) => {
        if (!state.electricalConnections.some((c) => c.id === connectionId)) {
          return state;
        }
        return {
          electricalConnections: state.electricalConnections.map((conn) =>
            conn.id === connectionId ? { ...conn, ...patch, id: conn.id } : conn
          ),
        };
      });
    },

    removeElectricalConnection: (connectionId) => {
      set((state) => {
        const next = state.electricalConnections.filter((c) => c.id !== connectionId);
        if (next.length === state.electricalConnections.length) return state;
        const clearedSelectedConn = state.selectedElectricalConnectionId === connectionId;
        return {
          electricalConnections: next,
          selectedElectricalConnectionId: clearedSelectedConn
            ? null
            : state.selectedElectricalConnectionId,
          ...(clearedSelectedConn ? { selectedElectricalPinId: null } : {}),
        };
      });
    },

    assignConnectorToInterface: (partId, interfaceId, connector) => {
      set((state) => {
        const part = state.parts.find((p) => p.id === partId);
        if (!part) return state;
        const resolved = resolvePartElectricalSpec(part);
        if (!resolved) return state;

        const updatedConnectors = resolved.connectors.some(
          (c) => c.connectorId === connector.connectorId
        )
          ? resolved.connectors.map((c) =>
              c.connectorId === connector.connectorId ? connector : c
            )
          : [...resolved.connectors, connector];

        const updatedInterfaces = resolved.interfaces.map((iface) =>
          iface.interfaceId === interfaceId
            ? { ...iface, connectorId: connector.connectorId }
            : iface
        );

        const nextSpec: ElectricalComponentSpec = {
          ...resolved,
          interfaces: updatedInterfaces,
          connectors: updatedConnectors,
        };

        return {
          parts: state.parts.map((p) =>
            p.id === partId ? { ...p, electricalSpec: nextSpec } : p
          ),
        };
      });
    },

    assignPinToElectricalConnection: (connectionId, endpoint, pinId) => {
      set((state) => {
        const target = state.electricalConnections.find((c) => c.id === connectionId);
        if (!target) return state;
        return {
          electricalConnections: state.electricalConnections.map((conn) =>
            conn.id === connectionId
              ? endpoint === "source"
                ? { ...conn, sourcePinId: pinId }
                : { ...conn, targetPinId: pinId }
              : conn
          ),
        };
      });
    },

    updatePartElectricalProperties: (partId, patch) => {
      set((state) => {
        const target = state.parts.find((p) => p.id === partId);
        if (!target) return state;
        const resolved = resolvePartElectricalSpec(target);
        if (!resolved) return state;

        const clonedPatch = structuredClone(patch);
        let nextInterfaces = clonedPatch.interfaces ?? resolved.interfaces;
        let nextPins = clonedPatch.pins ?? resolved.pins;

        if (!clonedPatch.interfaces && clonedPatch.motorSpec) {
          const m = clonedPatch.motorSpec;
          nextInterfaces = nextInterfaces.map((iface) =>
            iface.role === "power-input"
              ? {
                  ...iface,
                  voltageSpec: {
                    ...(iface.voltageSpec ?? {}),
                    ...(m.nominalVoltageV !== undefined && { nominalV: m.nominalVoltageV }),
                    ...(m.minVoltageV !== undefined && { minV: m.minVoltageV }),
                    ...(m.maxVoltageV !== undefined && { maxV: m.maxVoltageV }),
                  },
                  currentSpec: {
                    ...(iface.currentSpec ?? {}),
                    ...(m.ratedCurrentA !== undefined && {
                      nominalA: m.ratedCurrentA,
                      maxContinuousA: m.ratedCurrentA,
                    }),
                    ...(m.stallCurrentA !== undefined && { peakOrStallA: m.stallCurrentA }),
                  },
                }
              : iface
          );
        }
        if (!clonedPatch.pins && clonedPatch.motorSpec) {
          const m = clonedPatch.motorSpec;
          nextPins = nextPins.map((pin) =>
            pin.role === "power-input"
              ? {
                  ...pin,
                  supportedVoltage: {
                    ...(pin.supportedVoltage ?? {}),
                    ...(m.nominalVoltageV !== undefined && { nominalV: m.nominalVoltageV }),
                    ...(m.minVoltageV !== undefined && { minV: m.minVoltageV }),
                    ...(m.maxVoltageV !== undefined && { maxV: m.maxVoltageV }),
                  },
                  currentLimits: {
                    ...(pin.currentLimits ?? {}),
                    ...(m.ratedCurrentA !== undefined && {
                      nominalA: m.ratedCurrentA,
                      maxContinuousA: m.ratedCurrentA,
                    }),
                    ...(m.stallCurrentA !== undefined && { peakOrStallA: m.stallCurrentA }),
                  },
                }
              : pin
          );
        }
        if (!clonedPatch.interfaces && clonedPatch.batterySpec) {
          const b = clonedPatch.batterySpec;
          nextInterfaces = nextInterfaces.map((iface) =>
            iface.role === "power-output"
              ? {
                  ...iface,
                  voltageSpec: {
                    ...(iface.voltageSpec ?? {}),
                    ...(b.nominalVoltageV !== undefined && { nominalV: b.nominalVoltageV }),
                    ...(b.minOperatingVoltageV !== undefined && { minV: b.minOperatingVoltageV }),
                    ...(b.maxVoltageV !== undefined && { maxV: b.maxVoltageV }),
                  },
                  currentSpec: {
                    ...(iface.currentSpec ?? {}),
                    ...(b.maxContinuousDischargeA !== undefined && {
                      maxContinuousA: b.maxContinuousDischargeA,
                    }),
                    ...(b.peakDischargeA !== undefined && { peakOrStallA: b.peakDischargeA }),
                  },
                }
              : iface
          );
        }
        if (!clonedPatch.pins && clonedPatch.batterySpec) {
          const b = clonedPatch.batterySpec;
          nextPins = nextPins.map((pin) =>
            pin.role === "power-output"
              ? {
                  ...pin,
                  supportedVoltage: {
                    ...(pin.supportedVoltage ?? {}),
                    ...(b.nominalVoltageV !== undefined && { nominalV: b.nominalVoltageV }),
                    ...(b.minOperatingVoltageV !== undefined && { minV: b.minOperatingVoltageV }),
                    ...(b.maxVoltageV !== undefined && { maxV: b.maxVoltageV }),
                  },
                  currentLimits: {
                    ...(pin.currentLimits ?? {}),
                    ...(b.maxContinuousDischargeA !== undefined && {
                      maxContinuousA: b.maxContinuousDischargeA,
                    }),
                    ...(b.peakDischargeA !== undefined && { peakOrStallA: b.peakDischargeA }),
                  },
                }
              : pin
          );
        }

        const nextSpec: ElectricalComponentSpec = {
          ...resolved,
          ...clonedPatch,
          partId,
          interfaces: nextInterfaces,
          pins: nextPins,
          connectors: clonedPatch.connectors ?? resolved.connectors,
          assumptions: clonedPatch.assumptions ?? resolved.assumptions,
          unknownFields: clonedPatch.unknownFields ?? resolved.unknownFields,
        };

        const syncEngineeringSpec = (
          existing: RobotPart["engineeringSpec"]
        ): RobotPart["engineeringSpec"] => {
          if (existing?.category === "motor" && clonedPatch.motorSpec) {
            const m = clonedPatch.motorSpec;
            return {
              ...existing,
              electrical: {
                ...(existing.electrical ?? {}),
                ...(m.nominalVoltageV !== undefined && { nominalVoltageV: m.nominalVoltageV }),
                ...(m.minVoltageV !== undefined && { minVoltageV: m.minVoltageV }),
                ...(m.maxVoltageV !== undefined && { maxVoltageV: m.maxVoltageV }),
                ...(m.ratedCurrentA !== undefined && { ratedCurrentA: m.ratedCurrentA }),
                ...(m.stallCurrentA !== undefined && { stallCurrentA: m.stallCurrentA }),
                ...(m.noLoadCurrentA !== undefined && { noLoadCurrentA: m.noLoadCurrentA }),
              },
            };
          }
          if (existing?.category === "battery" && clonedPatch.batterySpec) {
            const b = clonedPatch.batterySpec;
            return {
              ...existing,
              electrical: {
                ...(existing.electrical ?? {}),
                ...(b.nominalVoltageV !== undefined && { nominalVoltageV: b.nominalVoltageV }),
                ...(b.maxVoltageV !== undefined && { fullyChargedVoltageV: b.maxVoltageV }),
                ...(b.minOperatingVoltageV !== undefined && { cutoffVoltageV: b.minOperatingVoltageV }),
                ...(b.capacityMah !== undefined && { capacityMah: b.capacityMah }),
                ...(b.internalResistanceOhm !== undefined && {
                  internalResistanceOhm: b.internalResistanceOhm,
                }),
              },
            };
          }
          return existing;
        };

        return {
          parts: state.parts.map((part) =>
            part.id === partId
              ? {
                  ...part,
                  electricalSpec: nextSpec,
                  ...(part.engineeringSpec && {
                    engineeringSpec: syncEngineeringSpec(part.engineeringSpec),
                  }),
                }
              : part
          ),
        };
      });
    },

    setElectricalSwitchState: (partId, switchClosed) => {
      set((state) => {
        const target = state.parts.find((p) => p.id === partId);
        if (!target) return state;
        return {
          parts: state.parts.map((part) =>
            part.id === partId
              ? {
                  ...part,
                  electricalState: {
                    ...part.electricalState,
                    switchClosed,
                  },
                }
              : part
          ),
        };
      });
    },

    addElectricalComponent: ({
      id,
      name,
      partType,
      electricalSpec,
      position,
      size,
      color,
      massKg,
    }) => {
      const newId = id ?? crypto.randomUUID();
      const pos: [number, number, number] = position ?? [0, 0.08, 0];
      const dims: [number, number, number] = size ?? [0.06, 0.02, 0.04];
      const mass = massKg ?? 0.04;
      const resolvedType: ComponentType =
        partType ??
        (electricalSpec.componentType === "battery"
          ? "Battery"
          : electricalSpec.componentType === "motor"
            ? "Motor"
            : electricalSpec.componentType === "controller"
              ? "Controller"
              : "Structural Block");

      set((state) => {
        const nextPart: RobotPart = {
          id: newId,
          name,
          type: resolvedType,
          position: [...pos] as [number, number, number],
          rotation: [0, 0, 0],
          size: [...dims] as [number, number, number],
          color: color ?? "#3b82f6",
          mass,
          massKg: mass,
          geometry: {
            shape: "box",
            length: dims[0],
            height: dims[1],
            width: dims[2],
          },
          electricalSpec: structuredClone({
            ...electricalSpec,
            partId: newId,
          }),
        };

        const hasFoundationPart = state.parts.some(
          (part) => part.id === "foundation-chassis"
        );
        const nextConnections = hasFoundationPart
          ? [
              ...state.connections,
              {
                id: `conn-${newId}`,
                sourceId: "foundation-chassis",
                targetId: newId,
                type: "Mechanical" as const,
                parentId: "foundation-chassis",
                childId: newId,
                parentMountPointId: "foundation-top-center",
                childMountPointId: "component-base",
                relativePosition: [...pos] as [number, number, number],
                relativeRotation: [0, 0, 0] as [number, number, number],
              },
            ]
          : state.connections;

        return {
          parts: [...state.parts, nextPart],
          connections: nextConnections,
          selectedId: newId,
        };
      });

      return newId;
    },

    removeElectricalComponent: (partId) => {
      get().deletePartById(partId);
    },

    validateElectricalState: () => {
      const state = get();
      return validateElectricalAssembly({
        parts: state.parts,
        electricalConnections: state.electricalConnections,
      });
    },

    installElectricalCatalogueItem: (catalogueId, options) => {
      const item = getElectricalCatalogueItem(catalogueId);
      if (!item) return null;

      const newId = options?.id ?? crypto.randomUUID();
      const dims: [number, number, number] = [
        item.dimensions.length,
        item.dimensions.height,
        item.dimensions.width,
      ];

      const isAxialBrushlessMotor =
        item.partType === "Motor" &&
        (item.id === "elec-brushless-2212" ||
          item.electricalSpecTemplate.motorSpec?.phaseTopology ===
            "brushless-3phase");
      const defaultRotation: [number, number, number] = isAxialBrushlessMotor
        ? [0, 0, Math.PI / 2]
        : [0, 0, 0];

      set((state) => {
        const elecIdx = state.parts.filter(
          (p) => Boolean(p.electricalCatalogueId || p.electricalSpec)
        ).length;
        const offsetCol = (elecIdx % 3) - 1;
        const offsetRow = Math.floor(elecIdx / 3) % 3 - 1;
        const deckStandOffY = isAxialBrushlessMotor
          ? dims[0] * 0.5
          : dims[1] * 0.5;
        const footHalfX = (isAxialBrushlessMotor ? dims[1] : dims[0]) * 0.5;
        const footHalfZ = dims[2] * 0.5;
        let deckBaseY = deckStandOffY + 0.08;
        let stepX = 0.085;
        let stepZ = 0.075;
        if (state.foundation) {
          const activeDeck = resolveActiveDeckSurface(
            state.foundation,
            state.parts
          );
          const descriptor = getFoundationGeometryDescriptor(
            state.foundation,
            state.parts
          );
          deckBaseY = activeDeck.deckWorldY + deckStandOffY;
          const maxSafeX = state.foundation.includeTopPlate
            ? Math.max(
                0,
                descriptor.topPlateStandoffX -
                  descriptor.topPlateBoltRadius -
                  footHalfX -
                  0.004
              )
            : Math.max(0, activeDeck.halfSpanU - footHalfX - 0.004);
          const maxSafeZ = state.foundation.includeTopPlate
            ? Math.max(
                0,
                descriptor.topPlateStandoffZ -
                  descriptor.topPlateBoltRadius -
                  footHalfZ -
                  0.002
              )
            : Math.max(
                0,
                activeDeck.halfSpanV -
                  (descriptor.hasProceduralMembers
                    ? 0
                    : descriptor.baseDeckEdgeRail.width) -
                  footHalfZ -
                  0.002
              );
          stepX = Math.min(0.085, maxSafeX);
          stepZ = Math.min(0.075, maxSafeZ);
        }
        const defaultPos: [number, number, number] = options?.position ?? [
          Number((offsetCol * stepX).toFixed(3)),
          Number(deckBaseY.toFixed(4)),
          Number((offsetRow * stepZ).toFixed(3)),
        ];

        const draftPart: RobotPart = snapshotRemotePartMetadata(item.id, {
          id: newId,
          name: options?.name ?? item.name,
          type: item.partType,
          electricalCatalogueId: item.id,
          position: [...defaultPos] as [number, number, number],
          rotation: [...defaultRotation] as [number, number, number],
          size: dims,
          color: item.color,
          mass: item.massKg,
          massKg: item.massKg,
          geometry: {
            shape: "box",
            length: item.dimensions.length,
            height: item.dimensions.height,
            width: item.dimensions.width,
          },
          electricalSpec: {
            specId: `elec-${newId}`,
            partId: newId,
            ...structuredClone(item.electricalSpecTemplate),
          },
        });

        const mounted = mountPartOnAssemblyParent({
          state,
          draftPart,
          parentId: options?.parentId,
          parentInterfaceId: options?.parentInterfaceId,
          explicitPosition: options?.position,
        });

        return {
          parts: mounted.parts,
          connections: mounted.connections,
          selectedId: mounted.mountedPartId,
          transformMode: "translate" as const,
          moveAxis: "free" as const,
        };
      });

      return newId;
    },

    replaceElectricalComponent: (partId, catalogueId) => {
      const item = getElectricalCatalogueItem(catalogueId);
      if (!item) return false;

      let replaced = false;
      set((state) => {
        const existing = state.parts.find((p) => p.id === partId);
        if (!existing) return state;

        replaced = true;
        const newSpec: ElectricalComponentSpec = {
          specId: `elec-${partId}`,
          partId,
          ...structuredClone(item.electricalSpecTemplate),
        };
        const validIfaceIds = new Set(newSpec.interfaces.map((i) => i.interfaceId));
        const validPinIds = new Set(newSpec.pins.map((p) => p.pinId));

        const nextParts = state.parts.map((part) =>
          part.id === partId
            ? snapshotRemotePartMetadata(item.id, {
                ...part,
                ...clearCategorySpecificPartFields(),
                pricing: undefined,
                engineeringSpec: undefined,
                name: item.name,
                type: item.partType,
                electricalCatalogueId: item.id,
                size: [
                  item.dimensions.length,
                  item.dimensions.height,
                  item.dimensions.width,
                ] as [number, number, number],
                color: item.color,
                mass: item.massKg,
                massKg: item.massKg,
                geometry: {
                  shape: "box" as const,
                  length: item.dimensions.length,
                  height: item.dimensions.height,
                  width: item.dimensions.width,
                },
                electricalSpec: newSpec,
              })
            : part
        );

        let prunedCount = 0;
        const nextElectricalConnections: ElectricalConnection[] = [];
        for (const conn of state.electricalConnections) {
          const touchesSource = conn.sourcePartId === partId;
          const touchesTarget = conn.targetPartId === partId;
          if (!touchesSource && !touchesTarget) {
            nextElectricalConnections.push(conn);
            continue;
          }
          if (touchesSource && !validIfaceIds.has(conn.sourceInterfaceId)) {
            prunedCount += 1;
            continue;
          }
          if (touchesTarget && !validIfaceIds.has(conn.targetInterfaceId)) {
            prunedCount += 1;
            continue;
          }
          nextElectricalConnections.push({
            ...conn,
            sourcePinId:
              touchesSource && conn.sourcePinId && !validPinIds.has(conn.sourcePinId)
                ? undefined
                : conn.sourcePinId,
            targetPinId:
              touchesTarget && conn.targetPinId && !validPinIds.has(conn.targetPinId)
                ? undefined
                : conn.targetPinId,
          });
        }

        const reanchoredConnections = reanchorMountedChildrenOnParentResize({
          prevParts: state.parts,
          nextParts,
          connections: state.connections,
          resizedPartIds: [partId],
          foundation: state.foundation,
        });
        const sanitized = sanitizeAssemblyGraph({
          parts: nextParts,
          connections: reanchoredConnections,
          electricalConnections: nextElectricalConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId: state.selectedId,
          selectedWheelMotorId: state.selectedWheelMotorId,
          selectedElectricalConnectionId: nextElectricalConnections.some(
            (c) => c.id === state.selectedElectricalConnectionId
          )
            ? state.selectedElectricalConnectionId
            : null,
          selectedElectricalPinId: null,
        });

        return {
          ...sanitized,
          parts: syncAssemblyTransforms(sanitized.parts, sanitized.connections),
          selectedElectricalPinId: null,
          lastReplacementWarning:
            prunedCount > 0
              ? `Replaced ${existing.name} with ${item.name} and removed ${prunedCount} incompatible wire(s).`
              : null,
        };
      });

      return replaced;
    },

    applyElectricalTransaction: (transaction) => {
      let applied = false;
      set((state) => {
        let nextParts = state.parts;

        if (transaction.replacement) {
          const { partId, catalogueId } = transaction.replacement;
          const item = getElectricalCatalogueItem(catalogueId);
          const existing = state.parts.find((p) => p.id === partId);
          if (!item || !existing) {
            return state;
          }

          const newSpec: ElectricalComponentSpec = {
            specId: `elec-${partId}`,
            partId,
            ...structuredClone(item.electricalSpecTemplate),
          };
          nextParts = state.parts.map((part) =>
            part.id === partId
              ? snapshotRemotePartMetadata(item.id, {
                  ...part,
                  ...clearCategorySpecificPartFields(),
                  pricing: undefined,
                  engineeringSpec: undefined,
                  name: item.name,
                  type: item.partType,
                  electricalCatalogueId: item.id,
                  size: [
                    item.dimensions.length,
                    item.dimensions.height,
                    item.dimensions.width,
                  ] as [number, number, number],
                  color: item.color,
                  mass: item.massKg,
                  massKg: item.massKg,
                  geometry: {
                    shape: "box" as const,
                    length: item.dimensions.length,
                    height: item.dimensions.height,
                    width: item.dimensions.width,
                  },
                  electricalSpec: newSpec,
                })
              : part
          );
        }

        const removedSet = new Set(transaction.removedConnectionIds ?? []);
        const updatedMap = new Map(
          (transaction.updatedConnections ?? []).map((c) => [c.id, c])
        );
        const partsById = new Set(nextParts.map((p) => p.id));

        const nextConnections: ElectricalConnection[] = [];
        for (const conn of state.electricalConnections) {
          if (removedSet.has(conn.id)) continue;
          const replacementConn = updatedMap.get(conn.id);
          if (replacementConn) {
            if (
              !partsById.has(replacementConn.sourcePartId) ||
              !partsById.has(replacementConn.targetPartId)
            ) {
              return state;
            }
            nextConnections.push(structuredClone(replacementConn));
          } else {
            nextConnections.push(conn);
          }
        }

        for (const added of transaction.addedConnections ?? []) {
          if (
            !partsById.has(added.sourcePartId) ||
            !partsById.has(added.targetPartId)
          ) {
            return state;
          }
          nextConnections.push({
            ...structuredClone(added),
            id: added.id ?? crypto.randomUUID(),
          });
        }

        const reanchoredConnections = transaction.replacement
          ? reanchorMountedChildrenOnParentResize({
              prevParts: state.parts,
              nextParts,
              connections: state.connections,
              resizedPartIds: [transaction.replacement.partId],
              foundation: state.foundation,
            })
          : state.connections;
        const sanitized = sanitizeAssemblyGraph({
          parts: nextParts,
          connections: reanchoredConnections,
          electricalConnections: nextConnections,
          foundation: state.foundation,
          foundationId: state.foundationId,
          drivetrain: state.drivetrain,
          hiddenPartIds: state.hiddenPartIds,
          selectedId: state.selectedId,
          selectedWheelMotorId: state.selectedWheelMotorId,
          selectedElectricalConnectionId: nextConnections.some(
            (c) => c.id === state.selectedElectricalConnectionId
          )
            ? state.selectedElectricalConnectionId
            : null,
          selectedElectricalPinId: null,
        });

        applied = true;
        return {
          ...sanitized,
          parts: syncAssemblyTransforms(sanitized.parts, sanitized.connections),
          selectedElectricalPinId: null,
          lastReplacementWarning: null,
        };
      });

      return applied;
    },
  };
}
