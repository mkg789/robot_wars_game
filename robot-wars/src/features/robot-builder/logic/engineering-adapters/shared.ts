import type { ElectricalProvenance } from "../../../electrical/types/electrical.types";
import type {
  FieldProvenanceMap,
  ProvenanceMeta,
} from "../../types/robot.types";

/**
 * Adapts an Electrical subsystem provenance descriptor into canonical ProvenanceMeta.
 */
export function adaptElectricalSpecProvenance(
  provenance: ElectricalProvenance | undefined,
  fallbackBasis: string,
  fallbackSource = "electricalSpec"
): ProvenanceMeta | undefined {
  if (!provenance) return undefined;

  if (provenance.method === "datasheet") {
    return {
      method: "datasheet",
      verified: "verified" in provenance ? Boolean(provenance.verified) : false,
      source:
        "source" in provenance && provenance.source
          ? provenance.source
          : fallbackSource,
      ...(provenance.notes ? { notes: provenance.notes } : {}),
    };
  }

  if (provenance.method === "estimated") {
    return {
      method: "estimated",
      basis:
        "basis" in provenance && provenance.basis
          ? provenance.basis
          : fallbackBasis,
      ...(provenance.notes ? { notes: provenance.notes } : {}),
    };
  }

  if (provenance.method === "user-supplied") {
    return {
      method: "measured",
      verified: false,
      source: "user-supplied",
      ...(provenance.notes ? { notes: provenance.notes } : {}),
    };
  }

  if (provenance.method === "measured") {
    return {
      method: "measured",
      verified:
        "verified" in provenance ? Boolean(provenance.verified) : false,
      source:
        "source" in provenance && provenance.source
          ? provenance.source
          : fallbackSource,
      ...(provenance.notes ? { notes: provenance.notes } : {}),
    };
  }

  if (provenance.method === "user-authored") {
    return {
      method: "user-authored",
      source:
        "source" in provenance && provenance.source
          ? provenance.source
          : fallbackSource,
      ...(provenance.notes ? { notes: provenance.notes } : {}),
    };
  }

  return {
    method: "unknown",
    ...(provenance.notes ? { notes: provenance.notes } : {}),
  };
}

/**
 * Merges catalogue and runtime field-level provenance maps when at least one exists.
 */
export function mergeFieldProvenance(
  catalogueProv?: FieldProvenanceMap,
  runtimeProv?: FieldProvenanceMap
): FieldProvenanceMap | undefined {
  if (!catalogueProv && !runtimeProv) return undefined;
  return {
    ...(catalogueProv ?? {}),
    ...(runtimeProv ?? {}),
  };
}

/**
 * Extracts a single numeric voltage from compact voltage strings like `"5V"` or `"3.3V"`.
 */
export function parseDiscreteVoltageLabel(voltageStr?: string): number | undefined {
  if (!voltageStr) return undefined;
  const trimmed = voltageStr.trim();
  const match = /^(\d+(?:\.\d+)?)\s*V$/i.exec(trimmed);
  if (!match) return undefined;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : undefined;
}
