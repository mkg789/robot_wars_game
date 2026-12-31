import { useState } from "react";
import { useFoundationModels } from "../../hardware";
import { MOUNTING_PITCH_PRESETS } from "../../features/robot-builder/logic/mountingPatterns";
import {
  STARTER_DRONE_PRESETS,
  type StarterDronePresetId,
} from "../../features/robot-builder/logic/multirotorStarterPresets";
import {
  PROCEDURAL_ARCHITECTURES,
  RAIL_PROFILE_LABELS,
} from "../../features/robot-builder/logic/proceduralFoundation";
import {
  DEFAULT_STRUCTURAL_MATERIAL_ID,
  normalizeStructuralProfileId,
  STRUCTURAL_MATERIAL_PRESETS,
} from "../../features/robot-builder/logic/structuralMaterialsProfiles";
import { handleTabListKeyDown } from "../../features/robot-builder/logic/uiAccessibility";
import type {
  FoundationConfig,
  FoundationModelId,
  FoundationWorkflowMode,
  ProceduralFoundationArchitectureId,
  ProceduralFoundationConfig,
  RailProfileKind,
  StructuralMaterialId,
} from "../../features/robot-builder/types/robot.types";
import {
  lengthToMeters,
  metersToLength,
  roundLengthForDisplay,
  type DisplayLengthUnit,
} from "../../features/robot-builder/logic/units";
import StlImportPanel from "./StlImportPanel";

const DISPLAY_UNITS: readonly DisplayLengthUnit[] = ["cm", "mm", "m"];

interface FoundationStagePanelProps {
  readonly foundation: FoundationConfig | null;
  readonly onSelectFoundationModel: (modelId: FoundationModelId) => void;
  readonly onUpdateFoundationDimensions?: (dimensions: {
    length?: number;
    width?: number;
    height?: number;
  }) => void;
  readonly onConfigureProcedural: (
    patch: Partial<ProceduralFoundationConfig> & {
      architecture?: ProceduralFoundationArchitectureId;
    }
  ) => void;
  readonly onResetProcedural: (arch?: ProceduralFoundationArchitectureId) => void;
  readonly onLoadDronePreset?: (presetId: StarterDronePresetId) => void;
  readonly onImportFoundationStl: Parameters<typeof StlImportPanel>[0]["onConfirmImport"];
  readonly onInspectHardwareDetails?: (
    componentId: string,
    siblingIds?: readonly string[]
  ) => void;
}

const WORKFLOW_TABS: readonly FoundationWorkflowMode[] = ["procedural", "imported"];

export default function FoundationStagePanel({
  foundation,
  onSelectFoundationModel,
  onUpdateFoundationDimensions,
  onConfigureProcedural,
  onResetProcedural,
  onLoadDronePreset,
  onImportFoundationStl,
  onInspectHardwareDetails,
}: FoundationStagePanelProps) {
  const foundationModels = useFoundationModels();
  const [workflowTab, setWorkflowTab] = useState<FoundationWorkflowMode>(
    foundation?.mode === "imported" ? "imported" : "procedural"
  );
  const [displayUnit, setDisplayUnit] = useState<DisplayLengthUnit>("cm");

  const unitStep = displayUnit === "cm" ? 1 : displayUnit === "mm" ? 5 : 0.01;
  const formatUnitDims = (lM: number, wM: number, hM: number) =>
    `${roundLengthForDisplay(metersToLength(lM, displayUnit), displayUnit)} × ${roundLengthForDisplay(metersToLength(wM, displayUnit), displayUnit)} × ${roundLengthForDisplay(metersToLength(hM, displayUnit), displayUnit)} ${displayUnit}`;

  const activeArch = foundation?.procedural?.architecture;

  return (
    <>
      <div className="workshop-filter-chips" role="tablist" aria-label="Foundation workflow">
        <button
          type="button"
          role="tab"
          id="foundation-tab-procedural"
          aria-controls="foundation-tabpanel"
          aria-selected={workflowTab === "procedural"}
          tabIndex={workflowTab === "procedural" ? 0 : -1}
          className={`workshop-chip ${workflowTab === "procedural" ? "active" : ""}`}
          onClick={() => setWorkflowTab("procedural")}
          onKeyDown={(e) =>
            handleTabListKeyDown(e, WORKFLOW_TABS, workflowTab, setWorkflowTab)
          }
        >
          Build Foundation
        </button>
        <button
          type="button"
          role="tab"
          id="foundation-tab-imported"
          aria-controls="foundation-tabpanel"
          aria-selected={workflowTab === "imported"}
          tabIndex={workflowTab === "imported" ? 0 : -1}
          className={`workshop-chip ${workflowTab === "imported" ? "active" : ""}`}
          onClick={() => setWorkflowTab("imported")}
          onKeyDown={(e) =>
            handleTabListKeyDown(e, WORKFLOW_TABS, workflowTab, setWorkflowTab)
          }
        >
          Import Foundation (STL)
        </button>
      </div>

      <div
        id="foundation-tabpanel"
        role="tabpanel"
        aria-labelledby={`foundation-tab-${workflowTab}`}
      >

      {workflowTab === "imported" ? (
        <StlImportPanel
          targetKind="foundation"
          onConfirmImport={onImportFoundationStl}
        />
      ) : (
        <>
          <div className="section-label">PROCEDURAL ARCHITECTURES</div>
          <div className="foundation-list">
            {PROCEDURAL_ARCHITECTURES.map((arch) => (
              <button
                key={arch.id}
                type="button"
                className={`foundation-card ${activeArch === arch.id ? "selected" : ""}`}
                onClick={() => onResetProcedural(arch.id)}
              >
                <span className="foundation-card-icon">{arch.icon}</span>
                <span>
                  <strong>{arch.name}</strong>
                  <small>{arch.description}</small>
                </span>
              </button>
            ))}
          </div>

          {foundation?.procedural && (
            <div className="workshop-mount-target">
              <div className="section-label">STRUCTURAL PARAMETERS</div>
              <label className="sim-select-field">
                <span>Structural Material</span>
                <select
                  aria-label="Structural material"
                  value={
                    foundation.procedural.materialId ??
                    foundation.materialId ??
                    DEFAULT_STRUCTURAL_MATERIAL_ID
                  }
                  onChange={(e) =>
                    onConfigureProcedural({
                      materialId: e.target.value as StructuralMaterialId,
                    })
                  }
                >
                  {STRUCTURAL_MATERIAL_PRESETS.map((mat) => (
                    <option key={mat.id} value={mat.id}>
                      {mat.name} · {mat.densityKgM3} kg/m³
                    </option>
                  ))}
                </select>
              </label>
              {(foundation.procedural.architecture === "perimeter-frame" ||
                foundation.procedural.architecture === "t-slot-frame" ||
                foundation.procedural.architecture === "patterned-frame" ||
                foundation.procedural.architecture === "hybrid") && (
                <>
                  <label className="sim-select-field">
                    <span>Rail Profile</span>
                    <select
                      aria-label="Rail profile"
                      value={normalizeStructuralProfileId(foundation.procedural.railProfile)}
                      onChange={(e) =>
                        onConfigureProcedural({
                          railProfile: e.target.value as RailProfileKind,
                        })
                      }
                    >
                      {Object.entries(RAIL_PROFILE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="property-row">
                    <span>Crossmembers</span>
                    <input
                      type="number"
                      aria-label="Crossmember count"
                      min={0}
                      max={8}
                      step={1}
                      value={foundation.procedural.crossmemberCount}
                      onChange={(e) => {
                        const v = Math.round(Number(e.target.value));
                        if (Number.isFinite(v)) {
                          onConfigureProcedural({
                            crossmemberCount: Math.max(0, Math.min(8, v)),
                          });
                        }
                      }}
                    />
                  </div>
                </>
              )}

              <label className="sim-select-field">
                <span>Mounting Grid Pitch</span>
                <select
                  aria-label="Mounting pattern pitch"
                  value={String(foundation.procedural.mountingPatterns[0]?.spacingXM ?? 0.12)}
                  onChange={(e) => {
                    const pitch = Number(e.target.value);
                    const primary = foundation.procedural?.mountingPatterns[0];
                    if (
                      Number.isFinite(pitch) &&
                      pitch > 0 &&
                      foundation.procedural &&
                      primary
                    ) {
                      onConfigureProcedural({
                        mountingPatterns: [
                          {
                            ...primary,
                            spacingXM: pitch,
                            spacingZM: pitch,
                          },
                          ...foundation.procedural.mountingPatterns.slice(1),
                        ],
                      });
                    }
                  }}
                >
                  {MOUNTING_PITCH_PRESETS.map((preset) => (
                    <option key={preset.id} value={String(preset.pitchM)}>
                      {preset.label}
                    </option>
                  ))}
                  <option value="0.12">120 mm Standard Grid</option>
                </select>
              </label>

              <label className="foundation-option">
                <input
                  type="checkbox"
                  checked={Boolean(foundation.procedural.mountingPatterns[0]?.enabled)}
                  onChange={(e) => {
                    const primary = foundation.procedural?.mountingPatterns[0];
                    if (foundation.procedural && primary) {
                      onConfigureProcedural({
                        mountingPatterns: [
                          {
                            ...primary,
                            enabled: e.target.checked,
                          },
                          ...foundation.procedural.mountingPatterns.slice(1),
                        ],
                      });
                    }
                  }}
                />
                Enable Mounting Pattern Overlay
              </label>
            </div>
          )}

          <div className="sim-inspector-header-row" style={{ marginTop: 10 }}>
            <div className="section-label">FOUNDATION DIMENSIONS ({displayUnit.toUpperCase()})</div>
            <div className="workshop-filter-chips" role="group" aria-label="Foundation setup length unit">
              {DISPLAY_UNITS.map((u) => (
                <button
                  key={u}
                  type="button"
                  aria-pressed={displayUnit === u}
                  className={`workshop-chip ${displayUnit === u ? "active" : ""}`}
                  onClick={() => setDisplayUnit(u)}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>

          {foundation && foundation.mode !== "imported" && onUpdateFoundationDimensions && (
            <div className="workshop-mount-target">
              {(
                [
                  { key: "length", label: "Length (X)", val: foundation.length, minM: 0.08 },
                  { key: "width", label: "Width (Z)", val: foundation.width, minM: 0.08 },
                  { key: "height", label: "Height (Y)", val: foundation.height, minM: 0.02 },
                ] as const
              ).map(({ key, label, val, minM }) => (
                <div className="property-row" key={key}>
                  <span>{label} ({displayUnit})</span>
                  <input
                    type="number"
                    aria-label={`Foundation setup ${label}`}
                    min={roundLengthForDisplay(metersToLength(minM, displayUnit), displayUnit)}
                    step={unitStep}
                    value={roundLengthForDisplay(metersToLength(val, displayUnit), displayUnit)}
                    onChange={(e) => {
                      const nextDisplay = Number(e.target.value);
                      if (!Number.isFinite(nextDisplay)) return;
                      const nextMeters = lengthToMeters(nextDisplay, displayUnit);
                      if (nextMeters >= minM) {
                        onUpdateFoundationDimensions({ [key]: nextMeters });
                      }
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="section-label" style={{ marginTop: 10 }}>
            STARTER DRONE PRESETS (MULTIROTOR)
          </div>
          <div className="foundation-list" data-testid="starter-drone-presets">
            {STARTER_DRONE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="foundation-card"
                data-drone-preset-id={preset.id}
                onClick={() => onLoadDronePreset?.(preset.id)}
              >
                <span className="foundation-card-icon">✦</span>
                <span>
                  <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <strong>{preset.name}</strong>
                    <span
                      style={{
                        fontSize: 9,
                        fontWeight: 700,
                        padding: "1px 5px",
                        borderRadius: 4,
                        background: "rgba(56, 189, 248, 0.18)",
                        color: "#38bdf8",
                        border: "1px solid rgba(56, 189, 248, 0.45)",
                        textTransform: "uppercase",
                      }}
                    >
                      Multirotor
                    </span>
                  </span>
                  <small style={{ display: "block", color: "#93c5fd", marginTop: 1 }}>
                    {preset.specLine}
                  </small>
                  <small>{preset.description}</small>
                </span>
              </button>
            ))}
          </div>

          <div className="section-label" style={{ marginTop: 10 }}>
            QUICK PRESET ENVELOPES ({displayUnit.toUpperCase()})
          </div>
          <div className="foundation-list" data-testid="rover-preset-envelopes">
            {foundationModels.map((model) => (
              <div key={model.id} className="wcc-card-row-with-details">
                <button
                  type="button"
                  className={`foundation-card ${
                    foundation?.modelId === model.id && !activeArch ? "selected" : ""
                  }`}
                  onClick={() => onSelectFoundationModel(model.id)}
                >
                  <span className="foundation-card-icon">{model.icon}</span>
                  <span>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <strong>
                        {model.name} ({formatUnitDims(model.length, model.width, model.height)})
                      </strong>
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 700,
                          padding: "1px 5px",
                          borderRadius: 4,
                          background: "rgba(148, 163, 184, 0.16)",
                          color: "#cbd5e1",
                          border: "1px solid rgba(148, 163, 184, 0.35)",
                          textTransform: "uppercase",
                        }}
                      >
                        Rover
                      </span>
                    </span>
                    <small>{model.description}</small>
                  </span>
                </button>
                {onInspectHardwareDetails && (
                  <button
                    type="button"
                    className="ecp-btn-details hw-compact-details-btn"
                    title={`View details for ${model.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectHardwareDetails(
                        model.id,
                        foundationModels.map((m) => m.id)
                      );
                    }}
                  >
                    Details
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
      </div>
    </>
  );
}
