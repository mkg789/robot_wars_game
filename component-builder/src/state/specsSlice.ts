import type { ComponentSpecifications } from "../contracts";
import {
  applyProjectMutation,
  type BuilderSliceCreator,
  type SpecsSlice,
} from "./storeTypes";

function mutateSpecifications(
  updater: (specs: ComponentSpecifications) => ComponentSpecifications
) {
  return (state: Parameters<typeof applyProjectMutation>[0]) =>
    applyProjectMutation(state, (project) => ({
      ...project,
      specifications: updater(project.specifications),
    }));
}

export const createSpecsSlice: BuilderSliceCreator<SpecsSlice> = (set) => ({
  updateDimensions: (dimensions) =>
    set(
      mutateSpecifications((specs) => ({
        ...specs,
        dimensions: { ...dimensions },
        geometry:
          specs.geometry.shape === "box"
            ? {
                shape: "box",
                length: dimensions.length,
                width: dimensions.width,
                height: dimensions.height,
              }
            : specs.geometry,
      }))
    ),

  updateMassKg: (massKg) =>
    set(
      mutateSpecifications((specs) => ({
        ...specs,
        massKg,
      }))
    ),

  updateGeometry: (geometry) =>
    set(
      mutateSpecifications((specs) => ({
        ...specs,
        geometry: { ...geometry },
      }))
    ),

  updateElectricalRatings: (ratings) =>
    set(
      mutateSpecifications((specs) => ({
        ...specs,
        ...ratings,
      }))
    ),

  addConnector: (connector) =>
    set((state) => {
      if (
        state.project.specifications.connectors.some(
          (item) => item.connectorId === connector.connectorId
        )
      ) {
        return {};
      }
      return mutateSpecifications((specs) => ({
        ...specs,
        connectors: [...specs.connectors, connector],
      }))(state);
    }),

  updateConnector: (connectorId, patch) =>
    set(
      mutateSpecifications((specs) => ({
        ...specs,
        connectors: specs.connectors.map((connector) =>
          connector.connectorId === connectorId
            ? { ...connector, ...patch }
            : connector
        ),
      }))
    ),

  removeConnector: (connectorId) =>
    set(
      mutateSpecifications((specs) => ({
        ...specs,
        connectors: specs.connectors.filter(
          (connector) => connector.connectorId !== connectorId
        ),
      }))
    ),

  addElectricalPin: (pin) =>
    set((state) => {
      if (state.project.specifications.pins.some((p) => p.pinId === pin.pinId)) {
        return {};
      }
      return mutateSpecifications((specs) => ({
        ...specs,
        pins: [...specs.pins, pin],
      }))(state);
    }),

  updateElectricalPin: (pinId, patch) =>
    set(
      mutateSpecifications((specs) => ({
        ...specs,
        pins: specs.pins.map((pin) =>
          pin.pinId === pinId ? { ...pin, ...patch } : pin
        ),
      }))
    ),

  removeElectricalPin: (pinId) =>
    set(
      mutateSpecifications((specs) => ({
        ...specs,
        pins: specs.pins.filter((pin) => pin.pinId !== pinId),
      }))
    ),

  addMountingHole: (hole) =>
    set((state) => {
      if (
        state.project.specifications.mountingHoles.some(
          (existing) => existing.holeId === hole.holeId
        )
      ) {
        return {};
      }
      return mutateSpecifications((specs) => ({
        ...specs,
        mountingHoles: [...specs.mountingHoles, hole],
      }))(state);
    }),

  updateMountingHole: (holeId, patch) =>
    set(
      mutateSpecifications((specs) => ({
        ...specs,
        mountingHoles: specs.mountingHoles.map((hole) =>
          hole.holeId === holeId ? { ...hole, ...patch } : hole
        ),
      }))
    ),

  removeMountingHole: (holeId) =>
    set(
      mutateSpecifications((specs) => ({
        ...specs,
        mountingHoles: specs.mountingHoles.filter(
          (hole) => hole.holeId !== holeId
        ),
      }))
    ),

  updateControllerProfile: (patch) =>
    set((state) => {
      const existing = state.project.specifications.controllerProfile;
      if (!existing) return {};
      return mutateSpecifications((specs) => ({
        ...specs,
        controllerProfile: { ...existing, ...patch },
      }))(state);
    }),

  updateSensorProfile: (patch) =>
    set((state) => {
      const existing = state.project.specifications.sensorProfile;
      if (!existing) return {};
      return mutateSpecifications((specs) => ({
        ...specs,
        sensorProfile: { ...existing, ...patch },
      }))(state);
    }),

  updateMotorProfile: (patch) =>
    set((state) => {
      const existing = state.project.specifications.motorProfile;
      if (!existing) return {};
      return mutateSpecifications((specs) => ({
        ...specs,
        motorProfile: { ...existing, ...patch },
      }))(state);
    }),

  updateWheelProfile: (patch) =>
    set((state) => {
      const existing = state.project.specifications.wheelProfile;
      if (!existing) return {};
      return mutateSpecifications((specs) => ({
        ...specs,
        wheelProfile: { ...existing, ...patch },
      }))(state);
    }),

  updateBatteryProfile: (patch) =>
    set((state) => {
      const existing = state.project.specifications.batteryProfile;
      if (!existing) return {};
      return mutateSpecifications((specs) => ({
        ...specs,
        batteryProfile: { ...existing, ...patch },
      }))(state);
    }),

  updateMotorDriverProfile: (patch) =>
    set((state) => {
      const existing = state.project.specifications.motorDriverProfile;
      if (!existing) return {};
      return mutateSpecifications((specs) => ({
        ...specs,
        motorDriverProfile: { ...existing, ...patch },
      }))(state);
    }),

  updateCommunicationProfile: (patch) =>
    set((state) => {
      const existing = state.project.specifications.communicationProfile;
      if (!existing) return {};
      return mutateSpecifications((specs) => ({
        ...specs,
        communicationProfile: { ...existing, ...patch },
      }))(state);
    }),

  updateStructuralProfile: (patch) =>
    set((state) => {
      const existing = state.project.specifications.structuralProfile;
      if (!existing) return {};
      return mutateSpecifications((specs) => ({
        ...specs,
        structuralProfile: { ...existing, ...patch },
      }))(state);
    }),
});
