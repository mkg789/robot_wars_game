/**
 * Method or source by which an engineering specification was acquired.
 */
export type ProvenanceMethod =
  | "datasheet" // Directly extracted from manufacturer datasheet
  | "measured" // Empirically measured in physical bench testing or teardown
  | "estimated" // Calculated via physical formulas, heuristics, or developer estimation
  | "user-authored" // Explicitly entered or authored via Component Builder / user input
  | "unknown"; // Unspecified, unavailable, or awaiting test

/**
 * Provenance descriptor detailing the veracity, citation, and verification status
 * of an engineering specification group or field.
 *
 * Implemented as a discriminated union on `method` to eliminate contradictory states
 * (e.g. method: 'unknown' cannot carry verified: true).
 */
export type ProvenanceMeta =
  | {
      readonly method: "datasheet";
      /** Whether the specification is verified against an authoritative source */
      readonly verified: boolean;
      /** Primary citation (datasheet URL, document reference, etc.) */
      readonly source: string;
      /** Test conditions or qualification notes */
      readonly notes?: string;
    }
  | {
      readonly method: "measured";
      /** Whether the measurement is verified against a calibrated test procedure */
      readonly verified: boolean;
      /** Laboratory or bench test citation */
      readonly source: string;
      /** Test conditions or qualification notes */
      readonly notes?: string;
    }
  | {
      readonly method: "estimated";
      /** Technical rationale or formula used for estimation */
      readonly basis: string;
      /** Estimation assumptions or context notes */
      readonly notes?: string;
    }
  | {
      readonly method: "user-authored";
      /** Component Builder or user-supplied origin identifier */
      readonly source?: string;
      /** Authored qualification notes or assumptions */
      readonly notes?: string;
    }
  | {
      readonly method: "unknown";
      /** Clarification or reason why the value is unknown or unverified */
      readonly notes?: string;
    };

/**
 * Field-level provenance map allowing distinct properties on the same component
 * to carry independent provenance records.
 */
export type FieldProvenanceMap<TKeys extends string = string> = {
  readonly [K in TKeys]?: ProvenanceMeta;
};
