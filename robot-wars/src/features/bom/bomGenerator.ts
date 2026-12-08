import type {
  ComponentType,
  FoundationConfig,
  RobotPart,
} from "../robot-builder/types/robot.types";
import { builtInHardwareComponents, hardwareRegistry } from "../../hardware";
import type { HardwarePricingSpec } from "../../hardware/contracts";

export interface BomLineItem {
  readonly key: string;
  readonly catalogueId?: string;
  readonly name: string;
  readonly category: string;
  readonly partType: ComponentType | "Foundation Chassis";
  readonly quantity: number;
  readonly totalMassKg: number;
  readonly unitPriceUsd: number | null;
  readonly extendedPriceUsd: number | null;
  readonly currency: string;
  readonly pricingStatus: "priced" | "unavailable";
  readonly sku?: string;
  readonly vendor?: string;
  readonly source: "hardware-library" | "built-in" | "custom";
}

export interface RobotBomReport {
  readonly projectName: string;
  readonly generatedAtIso: string;
  readonly items: readonly BomLineItem[];
  readonly totalQuantity: number;
  readonly totalMassKg: number;
  readonly knownCostUsd: number;
  readonly pricedLineCount: number;
  readonly unpricedLineCount: number;
  readonly hasCompletePricing: boolean;
  readonly currency: "USD";
}

const BUILT_IN_ID_SET = new Set(builtInHardwareComponents.map((m) => m.id));

const INTERNAL_FOUNDATION_SUBPART_IDS = new Set([
  "foundation-top-plate",
  "foundation-front-cover",
]);

function isFoundationInternalSubpart(part: RobotPart): boolean {
  return (
    INTERNAL_FOUNDATION_SUBPART_IDS.has(part.id) ||
    part.id.startsWith("foundation-member-")
  );
}

function resolveCatalogueIdForPart(
  part: RobotPart,
  foundation?: FoundationConfig | null
): string | undefined {
  if (part.id === "foundation-chassis") {
    return part.foundationModelId ?? foundation?.modelId;
  }
  return (
    part.electricalCatalogueId ??
    part.controllerCatalogueId ??
    part.motorCatalogueId ??
    part.wheelCatalogueId ??
    part.batteryCatalogueId ??
    part.sensorCatalogueId ??
    part.structuralCatalogueId ??
    part.foundationModelId
  );
}

function resolvePricingForPart(
  part: RobotPart,
  catalogueId: string | undefined
): HardwarePricingSpec | undefined {
  if (catalogueId) {
    const modPricing = hardwareRegistry.get(catalogueId)?.specs.pricing;
    if (modPricing) return modPricing;
  }
  return part.pricing;
}

function resolveCategoryLabel(
  part: RobotPart,
  catalogueId: string | undefined
): string {
  if (part.id === "foundation-chassis") return "Chassis / Foundation";
  if (catalogueId) {
    const mod = hardwareRegistry.get(catalogueId);
    if (mod) return mod.category;
  }
  if (part.electricalSpec?.componentType === "motor-driver") {
    return "motor-drivers";
  }
  return part.type;
}

function resolveSourceKind(
  catalogueId: string | undefined,
  remoteComponentIds?: ReadonlySet<string>
): BomLineItem["source"] {
  if (!catalogueId) return "custom";
  const mod = hardwareRegistry.get(catalogueId);
  if (mod) {
    if (remoteComponentIds?.has(mod.id) || !BUILT_IN_ID_SET.has(mod.id)) {
      return "hardware-library";
    }
    return "built-in";
  }
  return BUILT_IN_ID_SET.has(catalogueId) ? "built-in" : "hardware-library";
}

function normalizeDisplayName(part: RobotPart, catalogueId?: string): string {
  if (catalogueId) {
    const mod = hardwareRegistry.get(catalogueId);
    if (mod) return mod.name;
  }
  return part.name.replace(/\s*\(Passive\)\s*$/i, "").trim();
}

/**
 * Generates an itemized Bill of Materials from the active assembly without
 * fabricating missing component prices.
 */
export function generateRobotBom(params: {
  readonly projectName: string;
  readonly parts: readonly RobotPart[];
  readonly foundation?: FoundationConfig | null;
  readonly remoteComponentIds?: ReadonlySet<string>;
  readonly generatedAtIso?: string;
}): RobotBomReport {
  const {
    projectName,
    parts,
    foundation,
    remoteComponentIds,
    generatedAtIso = new Date().toISOString(),
  } = params;

  const grouped = new Map<
    string,
    {
      catalogueId?: string;
      name: string;
      category: string;
      partType: ComponentType | "Foundation Chassis";
      quantity: number;
      totalMassKg: number;
      pricing?: HardwarePricingSpec;
      source: BomLineItem["source"];
    }
  >();

  for (const part of parts) {
    if (isFoundationInternalSubpart(part)) continue;

    const catalogueId = resolveCatalogueIdForPart(part, foundation);
    const mod = catalogueId ? hardwareRegistry.get(catalogueId) : undefined;
    const canonicalId = mod?.id ?? catalogueId;
    const partType: BomLineItem["partType"] =
      part.id === "foundation-chassis" ? "Foundation Chassis" : part.type;
    const name = normalizeDisplayName(part, catalogueId);
    const key = canonicalId ? `cat:${canonicalId}` : `custom:${partType}:${name}`;
    const pricing = resolvePricingForPart(part, catalogueId);
    const massKg = Math.max(0, part.massKg ?? part.mass ?? 0);

    const existing = grouped.get(key);
    if (existing) {
      existing.quantity += 1;
      existing.totalMassKg += massKg;
      if (!existing.pricing && pricing) {
        existing.pricing = pricing;
      }
    } else {
      grouped.set(key, {
        catalogueId: canonicalId,
        name,
        category: resolveCategoryLabel(part, catalogueId),
        partType,
        quantity: 1,
        totalMassKg: massKg,
        pricing,
        source: resolveSourceKind(canonicalId ?? catalogueId, remoteComponentIds),
      });
    }
  }

  const items: BomLineItem[] = Array.from(grouped.entries()).map(([key, g]) => {
    const unitPriceUsd =
      g.pricing?.unitPriceUsd !== undefined &&
      Number.isFinite(g.pricing.unitPriceUsd)
        ? Number(g.pricing.unitPriceUsd.toFixed(2))
        : null;
    const extendedPriceUsd =
      unitPriceUsd !== null
        ? Number((unitPriceUsd * g.quantity).toFixed(2))
        : null;

    return {
      key,
      ...(g.catalogueId ? { catalogueId: g.catalogueId } : {}),
      name: g.name,
      category: g.category,
      partType: g.partType,
      quantity: g.quantity,
      totalMassKg: Number(g.totalMassKg.toFixed(4)),
      unitPriceUsd,
      extendedPriceUsd,
      currency: g.pricing?.currency ?? "USD",
      pricingStatus: unitPriceUsd !== null ? "priced" : "unavailable",
      ...(g.pricing?.sku ? { sku: g.pricing.sku } : {}),
      ...(g.pricing?.vendor ? { vendor: g.pricing.vendor } : {}),
      source: g.source,
    };
  });

  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalMassKg = Number(
    items.reduce((sum, item) => sum + item.totalMassKg, 0).toFixed(4)
  );
  const knownCostUsd = Number(
    items
      .reduce((sum, item) => sum + (item.extendedPriceUsd ?? 0), 0)
      .toFixed(2)
  );
  const pricedLineCount = items.filter(
    (item) => item.pricingStatus === "priced"
  ).length;
  const unpricedLineCount = items.length - pricedLineCount;

  return {
    projectName: projectName.trim() || "Untitled Robot",
    generatedAtIso,
    items,
    totalQuantity,
    totalMassKg,
    knownCostUsd,
    pricedLineCount,
    unpricedLineCount,
    hasCompletePricing: items.length > 0 && unpricedLineCount === 0,
    currency: "USD",
  };
}

function escapeCsvCell(value: string): string {
  if (
    value.includes(",") ||
    value.includes('"') ||
    value.includes("\n") ||
    value.includes("\r")
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Formats a RobotBomReport as RFC-4180 CSV text for spreadsheet export.
 */
export function formatBomAsCsv(bom: RobotBomReport): string {
  const header = [
    "Name",
    "Component ID",
    "Category",
    "Quantity",
    "Mass (kg)",
    "Unit Price (USD)",
    "Extended Price (USD)",
    "Pricing Status",
    "SKU",
    "Vendor",
    "Source",
  ].join(",");

  const rows = bom.items.map((item) =>
    [
      escapeCsvCell(item.name),
      escapeCsvCell(item.catalogueId ?? ""),
      escapeCsvCell(item.category),
      String(item.quantity),
      item.totalMassKg.toFixed(4),
      item.unitPriceUsd !== null ? item.unitPriceUsd.toFixed(2) : "",
      item.extendedPriceUsd !== null ? item.extendedPriceUsd.toFixed(2) : "",
      item.pricingStatus,
      escapeCsvCell(item.sku ?? ""),
      escapeCsvCell(item.vendor ?? ""),
      item.source,
    ].join(",")
  );

  return [header, ...rows].join("\n");
}

/**
 * Formats a RobotBomReport as formatted JSON for automated tooling or archiving.
 */
export function formatBomAsJson(bom: RobotBomReport): string {
  return JSON.stringify(bom, null, 2);
}
