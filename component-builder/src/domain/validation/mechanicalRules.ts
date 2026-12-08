import type {
  ComponentProjectDocument,
  ValidationIssue,
} from "../../contracts";

export function runMechanicalValidationRules(
  doc: ComponentProjectDocument
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const { dimensions, massKg, geometry, mountingHoles } = doc.specifications;

  if (dimensions.length <= 0 || dimensions.width <= 0 || dimensions.height <= 0) {
    issues.push({
      code: "MECHANICAL_DIMENSIONS_POSITIVE",
      severity: "error",
      domain: "mechanical",
      section: "specifications",
      fieldPath: "specifications.dimensions",
      message: "Length, width, and height must all be greater than 0 meters.",
    });
  } else if (
    dimensions.length > 2 ||
    dimensions.width > 2 ||
    dimensions.height > 2
  ) {
    issues.push({
      code: "MECHANICAL_DIMENSIONS_LARGE",
      severity: "warning",
      domain: "mechanical",
      section: "specifications",
      fieldPath: "specifications.dimensions",
      message:
        "One or more dimensions exceed 2.0 meters. Confirm units are entered in meters.",
    });
  }

  if (!(massKg > 0)) {
    issues.push({
      code: "MECHANICAL_MASS_POSITIVE",
      severity: "error",
      domain: "mechanical",
      section: "specifications",
      fieldPath: "specifications.massKg",
      message: "Component mass (kg) must be greater than 0.",
    });
  }

  if (geometry.shape === "cylinder") {
    if (geometry.radius <= 0 || geometry.length <= 0) {
      issues.push({
        code: "MECHANICAL_CYLINDER_POSITIVE",
        severity: "error",
        domain: "mechanical",
        section: "specifications",
        fieldPath: "specifications.geometry",
        message: "Cylinder radius and length must be greater than 0 meters.",
      });
    }
  } else if (
    Math.abs(geometry.length - dimensions.length) > 1e-6 ||
    Math.abs(geometry.width - dimensions.width) > 1e-6 ||
    Math.abs(geometry.height - dimensions.height) > 1e-6
  ) {
    issues.push({
      code: "MECHANICAL_BOX_ENVELOPE_MISMATCH",
      severity: "warning",
      domain: "mechanical",
      section: "specifications",
      fieldPath: "specifications.geometry",
      message: "Box bounding geometry differs from declared L/W/H dimensions.",
    });
  }

  const seenHoleIds = new Set<string>();
  const halfLen = dimensions.length / 2;
  const halfWid = dimensions.width / 2;

  for (const hole of mountingHoles) {
    if (!hole.holeId.trim()) {
      issues.push({
        code: "MECHANICAL_HOLE_ID_REQUIRED",
        severity: "error",
        domain: "mechanical",
        section: "specifications",
        fieldPath: "specifications.mountingHoles",
        message: "Every mounting hole requires a non-empty holeId.",
      });
    } else if (seenHoleIds.has(hole.holeId)) {
      issues.push({
        code: "MECHANICAL_HOLE_ID_DUPLICATE",
        severity: "error",
        domain: "mechanical",
        section: "specifications",
        fieldPath: "specifications.mountingHoles",
        message: `Duplicate mounting hole ID "${hole.holeId}".`,
      });
    }
    seenHoleIds.add(hole.holeId);

    if (hole.diameterM <= 0) {
      issues.push({
        code: "MECHANICAL_HOLE_DIAMETER_POSITIVE",
        severity: "error",
        domain: "mechanical",
        section: "specifications",
        fieldPath: "specifications.mountingHoles",
        message: `Mounting hole "${hole.label || hole.holeId}" diameter must be > 0 m.`,
      });
    }

    if (
      Math.abs(hole.positionM[0]) > halfLen + 1e-5 ||
      Math.abs(hole.positionM[1]) > halfWid + 1e-5
    ) {
      issues.push({
        code: "MECHANICAL_HOLE_OUT_OF_BOUNDS",
        severity: "warning",
        domain: "mechanical",
        section: "specifications",
        fieldPath: "specifications.mountingHoles",
        message: `Mounting hole "${hole.label || hole.holeId}" sits outside declared L×W footprint.`,
      });
    }
  }

  return issues;
}
