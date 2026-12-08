import type {
  ComponentProjectDocument,
  ValidationIssue,
} from "../../contracts";

const KEBAB_CASE_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export function runIdentityValidationRules(
  doc: ComponentProjectDocument
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const { identity } = doc;
  const trimmedId = identity.id.trim();

  if (!trimmedId) {
    issues.push({
      code: "IDENTITY_ID_REQUIRED",
      severity: "error",
      domain: "identity",
      section: "identity",
      fieldPath: "identity.id",
      message: "Component ID is required.",
      hint: "Use a unique kebab-case identifier such as custom-sensor-v1.",
    });
  } else if (!KEBAB_CASE_ID_REGEX.test(trimmedId)) {
    issues.push({
      code: "IDENTITY_ID_FORMAT",
      severity: "error",
      domain: "identity",
      section: "identity",
      fieldPath: "identity.id",
      message: `Component ID "${identity.id}" must be lowercase kebab-case (a-z, 0-9, hyphens).`,
      hint: "Replace spaces or uppercase letters with lowercase hyphens.",
    });
  }

  if (!identity.name.trim()) {
    issues.push({
      code: "IDENTITY_NAME_REQUIRED",
      severity: "error",
      domain: "identity",
      section: "identity",
      fieldPath: "identity.name",
      message: "Display Name is required.",
    });
  }

  if (!identity.subcategory.trim()) {
    issues.push({
      code: "IDENTITY_SUBCATEGORY_REQUIRED",
      severity: "error",
      domain: "identity",
      section: "identity",
      fieldPath: "identity.subcategory",
      message: "Subcategory is required.",
    });
  }

  if (!SEMVER_REGEX.test(identity.version.trim())) {
    issues.push({
      code: "IDENTITY_VERSION_SEMVER",
      severity: "warning",
      domain: "identity",
      section: "identity",
      fieldPath: "identity.version",
      message: `Version "${identity.version}" does not match Semantic Versioning (e.g. 1.0.0).`,
    });
  }

  const seenLegacy = new Set<string>();
  for (const legacyId of identity.legacyIds) {
    const clean = legacyId.trim();
    if (!clean) {
      issues.push({
        code: "IDENTITY_LEGACY_EMPTY",
        severity: "error",
        domain: "identity",
        section: "identity",
        fieldPath: "identity.legacyIds",
        message: "Legacy ID entries cannot be empty.",
      });
      continue;
    }
    if (clean === trimmedId) {
      issues.push({
        code: "IDENTITY_LEGACY_SELF_COLLISION",
        severity: "error",
        domain: "identity",
        section: "identity",
        fieldPath: "identity.legacyIds",
        message: `Legacy ID "${clean}" duplicates the primary component ID.`,
      });
    }
    if (seenLegacy.has(clean)) {
      issues.push({
        code: "IDENTITY_LEGACY_DUPLICATE",
        severity: "error",
        domain: "identity",
        section: "identity",
        fieldPath: "identity.legacyIds",
        message: `Duplicate legacy ID "${clean}".`,
      });
    }
    seenLegacy.add(clean);
  }

  if (identity.description.trim().length < 10) {
    issues.push({
      code: "METADATA_DESCRIPTION_SHORT",
      severity: "warning",
      domain: "metadata",
      section: "identity",
      fieldPath: "identity.description",
      message: "Add a clear component description (at least 10 characters).",
    });
  }

  if (
    identity.provenance.method === "datasheet" &&
    !identity.datasheetUrl.trim() &&
    !identity.provenance.source?.trim()
  ) {
    issues.push({
      code: "METADATA_DATASHEET_SOURCE_MISSING",
      severity: "warning",
      domain: "metadata",
      section: "identity",
      fieldPath: "identity.datasheetUrl",
      message:
        'Provenance is marked "datasheet" without a Datasheet URL or source citation.',
    });
  }

  return issues;
}
