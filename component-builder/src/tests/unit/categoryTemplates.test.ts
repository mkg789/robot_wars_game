import { describe, expect, it } from "vitest";
import {
  HARDWARE_CATEGORIES,
  toComponentPackageBundle,
} from "../../contracts";
import {
  CATEGORY_TEMPLATE_REGISTRY,
  createComponentProjectFromCategory,
  listCategoryTemplates,
} from "../../domain/templates";

describe("Category Starter Templates", () => {
  it("provides starter templates for all eight hardware categories", () => {
    const templates = listCategoryTemplates();
    expect(templates).toHaveLength(8);
    expect(templates.map((item) => item.category).sort()).toEqual(
      [...HARDWARE_CATEGORIES].sort()
    );
  });

  it("ensures every category template produces valid dimensions, geometry, specs, and .rwcomp output", () => {
    for (const category of HARDWARE_CATEGORIES) {
      const template = CATEGORY_TEMPLATE_REGISTRY[category];
      const project = createComponentProjectFromCategory(category);

      expect(project.templateCategory).toBe(category);
      expect(project.identity.category).toBe(category);
      expect(project.identity.id.length).toBeGreaterThan(0);
      expect(project.identity.id).not.toContain("arduino-mega");
      expect(project.specifications.dimensions.length).toBeGreaterThan(0);
      expect(project.specifications.dimensions.width).toBeGreaterThan(0);
      expect(project.specifications.dimensions.height).toBeGreaterThan(0);
      expect(project.specifications.massKg).toBeGreaterThan(0);
      expect(project.model.primitives.length).toBeGreaterThanOrEqual(1);
      expect(template.templateLabel.length).toBeGreaterThan(0);

      const bundle = toComponentPackageBundle(project);
      expect(bundle.manifest.category).toBe(category);
      expect(bundle.specs.category).toBe(category);
    }
  });
});
