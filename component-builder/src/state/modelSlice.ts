import type { ComponentModelState } from "../contracts";
import {
  applyProjectMutation,
  type BuilderSliceCreator,
  type ModelSlice,
} from "./storeTypes";

function mutateModel(updater: (model: ComponentModelState) => ComponentModelState) {
  return (state: Parameters<typeof applyProjectMutation>[0]) =>
    applyProjectMutation(state, (project) => ({
      ...project,
      model: updater(project.model),
    }));
}

export const createModelSlice: BuilderSliceCreator<ModelSlice> = (set) => ({
  setModelKind: (modelKind) =>
    set(
      mutateModel((model) => ({
        ...model,
        modelKind,
      }))
    ),

  updatePrimaryColor: (primaryColor) =>
    set(
      mutateModel((model) => ({
        ...model,
        primaryColor,
      }))
    ),

  addProceduralPrimitive: (node) =>
    set(
      mutateModel((model) => ({
        ...model,
        primitives: [...model.primitives, node],
      }))
    ),

  updateProceduralPrimitive: (nodeId, patch) =>
    set(
      mutateModel((model) => ({
        ...model,
        primitives: model.primitives.map((node) =>
          node.nodeId === nodeId ? { ...node, ...patch } : node
        ),
      }))
    ),

  removeProceduralPrimitive: (nodeId) =>
    set(
      mutateModel((model) => ({
        ...model,
        primitives: model.primitives.filter((node) => node.nodeId !== nodeId),
      }))
    ),

  setImportedMeshAsset: (importedMeshAssetId) =>
    set(
      mutateModel((model) => ({
        ...model,
        importedMeshAssetId,
      }))
    ),

  updateMeshUnit: (meshUnit) =>
    set(
      mutateModel((model) => ({
        ...model,
        meshUnit,
      }))
    ),

  updateMeshTransform: (patch) =>
    set(
      mutateModel((model) => ({
        ...model,
        meshTransform: {
          ...model.meshTransform,
          ...patch,
        },
      }))
    ),

  registerAssetEntry: (asset) =>
    set(
      mutateModel((model) => ({
        ...model,
        assets: [
          ...model.assets.filter((existing) => existing.assetId !== asset.assetId),
          asset,
        ],
      }))
    ),

  removeAssetEntry: (assetId) =>
    set(
      mutateModel((model) => ({
        ...model,
        importedMeshAssetId:
          model.importedMeshAssetId === assetId
            ? undefined
            : model.importedMeshAssetId,
        assets: model.assets.filter((existing) => existing.assetId !== assetId),
      }))
    ),
});
