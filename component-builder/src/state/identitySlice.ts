import {
  HARDWARE_CATEGORY_SUBCATEGORIES,
  type ComponentSpecifications,
  type HardwareCategory,
} from "../contracts";
import { CATEGORY_TEMPLATE_REGISTRY } from "../domain/templates";
import {
  applyProjectMutation,
  type BuilderSliceCreator,
  type IdentitySlice,
} from "./storeTypes";

function ensureCategoryProfile(
  specifications: ComponentSpecifications,
  category: HardwareCategory
): ComponentSpecifications {
  const starterSpecs = CATEGORY_TEMPLATE_REGISTRY[category].specifications;
  switch (category) {
    case "controllers":
      return specifications.controllerProfile
        ? specifications
        : {
            ...specifications,
            controllerProfile: starterSpecs.controllerProfile,
          };
    case "sensors":
      return specifications.sensorProfile
        ? specifications
        : { ...specifications, sensorProfile: starterSpecs.sensorProfile };
    case "motors":
      return specifications.motorProfile
        ? specifications
        : { ...specifications, motorProfile: starterSpecs.motorProfile };
    case "wheels":
      return specifications.wheelProfile
        ? specifications
        : { ...specifications, wheelProfile: starterSpecs.wheelProfile };
    case "batteries":
      return specifications.batteryProfile
        ? specifications
        : { ...specifications, batteryProfile: starterSpecs.batteryProfile };
    case "motor-drivers":
      return specifications.motorDriverProfile
        ? specifications
        : {
            ...specifications,
            motorDriverProfile: starterSpecs.motorDriverProfile,
          };
    case "communication-modules":
      return specifications.communicationProfile
        ? specifications
        : {
            ...specifications,
            communicationProfile: starterSpecs.communicationProfile,
          };
    case "structural-components":
      return specifications.structuralProfile
        ? specifications
        : {
            ...specifications,
            structuralProfile: starterSpecs.structuralProfile,
          };
  }
}

export const createIdentitySlice: BuilderSliceCreator<IdentitySlice> = (set) => ({
  updateIdentity: (patch) =>
    set((state) =>
      applyProjectMutation(state, (project) => {
        const nextCategory = patch.category ?? project.identity.category;
        const categoryChanged = nextCategory !== project.identity.category;
        const defaultSub =
          HARDWARE_CATEGORY_SUBCATEGORIES[nextCategory][0] ?? "general";
        const nextSubcategory =
          patch.subcategory ??
          (categoryChanged ? defaultSub : project.identity.subcategory);

        return {
          ...project,
          identity: {
            ...project.identity,
            ...patch,
            category: nextCategory,
            subcategory: nextSubcategory,
          },
          specifications: categoryChanged
            ? ensureCategoryProfile(project.specifications, nextCategory)
            : project.specifications,
        };
      })
    ),

  addLegacyId: (legacyId) =>
    set((state) => {
      const normalized = legacyId.trim();
      if (!normalized || state.project.identity.legacyIds.includes(normalized)) {
        return {};
      }
      return applyProjectMutation(state, (project) => ({
        ...project,
        identity: {
          ...project.identity,
          legacyIds: [...project.identity.legacyIds, normalized],
        },
      }));
    }),

  removeLegacyId: (legacyId) =>
    set((state) => {
      if (!state.project.identity.legacyIds.includes(legacyId)) {
        return {};
      }
      return applyProjectMutation(state, (project) => ({
        ...project,
        identity: {
          ...project.identity,
          legacyIds: project.identity.legacyIds.filter((id) => id !== legacyId),
        },
      }));
    }),
});
