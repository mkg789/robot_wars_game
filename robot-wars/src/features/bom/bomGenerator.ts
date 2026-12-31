import type { ElectricalConnection } from "../electrical/types/electrical.types";
import type {
  ComponentType,
  FoundationConfig,
  RobotPart,
} from "../robot-builder/types/robot.types";
import { builtInHardwareComponents, hardwareRegistry } from "../../hardware";
import type { HardwarePricingSpec } from "../../hardware/contracts";

export interface BomConnectorSummary {
  readonly xt60MatedPairs: number;
  readonly bullet35Pairs: number;
  readonly jstShLeads: number;
  readonly dupontLeads: number;
  readonly solderJoints: number;
  readonly solderPads: number;
  readonly directLinks: number;
  readonly phaseReversedWires: number;
  readonly becCutCount: number;
  readonly heatShrinkNotes: readonly string[];
}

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
  readonly connectorSummary?: BomConnectorSummary;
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

function computeBomConnectorSummary(
  electricalConnections?: readonly ElectricalConnection[]
): BomConnectorSummary | undefined {
  if (!electricalConnections || electricalConnections.length === 0) {
    return undefined;
  }
  const hasMetadata = electricalConnections.some(
    (c) =>
      c.terminationType !== undefined ||
      c.motorPhaseOrder !== undefined ||
      c.becCut !== undefined
  );
  if (!hasMetadata) {
    return undefined;
  }

  let xt60MatedPairs = 0;
  let bullet35Pairs = 0;
  let jstShLeads = 0;
  let dupontLeads = 0;
  let solderJoints = 0;
  let directLinks = 0;
  let phaseReversedWires = 0;
  let becCutCount = 0;

  for (const conn of electricalConnections) {
    switch (conn.terminationType) {
      case "xt60":
        xt60MatedPairs += 1;
        break;
      case "bullet-35":
        bullet35Pairs += 1;
        break;
      case "jst-sh":
        jstShLeads += 1;
        break;
      case "dupont":
        dupontLeads += 1;
        break;
      case "solder":
        solderJoints += 1;
        break;
      case "direct":
        directLinks += 1;
        break;
      default:
        break;
    }
    if (conn.motorPhaseOrder === "acb") {
      phaseReversedWires += 1;
    }
    if (conn.becCut === true) {
      becCutCount += 1;
    }
  }

  const heatShrinkNotes: string[] = [];
  if (bullet35Pairs > 0) {
    heatShrinkNotes.push(
      `Sleeve ${bullet35Pairs} 3.5 mm gold bullet joint(s) with 4–6 mm heat-shrink.`
    );
  }
  if (solderJoints > 0) {
    heatShrinkNotes.push(
      `Strain-relieve ${solderJoints} soldered wire joint(s) (${solderJoints * 2} pads) and inspect for cold joints/bridges.`
    );
  }
  if (becCutCount > 0) {
    heatShrinkNotes.push(
      `Insulate ${becCutCount} cut/depinned 5 V BEC red wire(s) with heat-shrink to prevent shorts.`
    );
  }
  if (phaseReversedWires > 0) {
    heatShrinkNotes.push(
      `${phaseReversedWires} wire(s) use swapped phase order (ACB) for reversed motor rotation.`
    );
  }

  return {
    xt60MatedPairs,
    bullet35Pairs,
    jstShLeads,
    dupontLeads,
    solderJoints,
    solderPads: solderJoints * 2,
    directLinks,
    phaseReversedWires,
    becCutCount,
    heatShrinkNotes,
  };
}

/**
 * Generates an itemized Bill of Materials from the active assembly without
 * fabricating missing component prices.
 */
export function generateRobotBom(params: {
  readonly projectName: string;
  readonly parts: readonly RobotPart[];
  readonly foundation?: FoundationConfig | null;
  readonly electricalConnections?: readonly ElectricalConnection[];
  readonly remoteComponentIds?: ReadonlySet<string>;
  readonly generatedAtIso?: string;
}): RobotBomReport {
  const {
    projectName,
    parts,
    foundation,
    electricalConnections,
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

  const connectorSummary = computeBomConnectorSummary(electricalConnections);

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
    ...(connectorSummary ? { connectorSummary } : {}),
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

  if (bom.connectorSummary) {
    const cs = bom.connectorSummary;
    const summaryRows: string[] = [
      "",
      "Connectors & Terminations,Count,Notes",
    ];
    if (cs.xt60MatedPairs > 0) {
      summaryRows.push(`XT60 mated pairs,${cs.xt60MatedPairs},Main battery power feed`);
    }
    if (cs.bullet35Pairs > 0) {
      summaryRows.push(`3.5 mm gold bullet pairs,${cs.bullet35Pairs},ESC-to-motor phase couplers`);
    }
    if (cs.jstShLeads > 0) {
      summaryRows.push(`JST-SH leads,${cs.jstShLeads},Signal/telemetry harness`);
    }
    if (cs.dupontLeads > 0) {
      summaryRows.push(`DuPont leads,${cs.dupontLeads},PWM/BEC/sensor jumpers`);
    }
    if (cs.solderJoints > 0) {
      summaryRows.push(`Solder joints,${cs.solderJoints},${cs.solderPads} pads total`);
    }
    if (cs.directLinks > 0) {
      summaryRows.push(`Direct links,${cs.directLinks},Direct terminal connections`);
    }
    if (cs.becCutCount > 0) {
      summaryRows.push(`BEC 5 V wires cut,${cs.becCutCount},Insulate with heat-shrink`);
    }
    if (cs.phaseReversedWires > 0) {
      summaryRows.push(`Phase-reversed wires (ACB),${cs.phaseReversedWires},Reversed brushless spin`);
    }
    return [header, ...rows, ...summaryRows].join("\n");
  }

  return [header, ...rows].join("\n");
}

/**
 * Formats a RobotBomReport as formatted JSON for automated tooling or archiving.
 */
export function formatBomAsJson(bom: RobotBomReport): string {
  return JSON.stringify(bom, null, 2);
}
