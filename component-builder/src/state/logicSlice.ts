import {
  applyProjectMutation,
  type BuilderSliceCreator,
  type LogicSlice,
} from "./storeTypes";

export const createLogicSlice: BuilderSliceCreator<LogicSlice> = (set) => ({
  setLogicConfig: (config) =>
    set((state) =>
      applyProjectMutation(state, (project) => ({
        ...project,
        logic: {
          ...project.logic,
          config,
        },
      }))
    ),

  setSimulationSupported: (simulationSupported) =>
    set((state) =>
      applyProjectMutation(state, (project) => ({
        ...project,
        logic: {
          ...project.logic,
          simulationSupported,
        },
      }))
    ),

  setElectricalSupported: (electricalSupported) =>
    set((state) =>
      applyProjectMutation(state, (project) => ({
        ...project,
        logic: {
          ...project.logic,
          electricalSupported,
        },
      }))
    ),

  setLogicNotes: (notes) =>
    set((state) =>
      applyProjectMutation(state, (project) => ({
        ...project,
        logic: {
          ...project.logic,
          notes,
        },
      }))
    ),
});
