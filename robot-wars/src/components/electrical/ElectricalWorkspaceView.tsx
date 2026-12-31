import { useMemo, useState } from "react";
import { resolvePartElectricalSpec } from "../../features/electrical/logic/electricalComponentAdapters";
import { handleTabListKeyDown } from "../../features/robot-builder/logic/uiAccessibility";
import type { AssemblyValidationReport } from "../../features/robot-builder/logic/assemblyValidation";
import type {
  ElectricalComponentSpec,
  ElectricalConnection,
  ElectricalConnectionKind,
  ElectricalConnectorSpec,
  ElectricalDiagnostic,
  ElectricalDiagnosticSeverity,
  ElectricalSignalType,
} from "../../features/electrical/types/electrical.types";
import type {
  AttachmentInterface,
  CustomCollisionConfig,
  FoundationConfig,
  FoundationMeshTransform,
  ImportedEngineeringProperties,
  RobotConnection,
  RobotPart,
  StructuralCatalogueId,
} from "../../features/robot-builder/types/robot.types";
import type {
  EngineeringAction,
  EngineeringActionProposal,
  EngineeringActionResult,
  EngineeringConversationState,
  EngineeringFindingSolution,
} from "../../features/engineering-actions/engineeringActionsApi";
import type {
  EngineeringFinding,
  EngineeringGuideReport,
} from "../../features/engineering-guide/engineeringGuideApi";
import { EngineeringGuidePanel } from "../engineering-guide/EngineeringGuidePanel";
import PartInspectorPanel from "../workshop/PartInspectorPanel";
import ElectricalCataloguePanel from "./ElectricalCataloguePanel";
import ElectricalSchematicCanvas, {
  type DraftPinSelection,
} from "./ElectricalSchematicCanvas";
import ElectricalWiringPanel, {
  type WiringDraftState,
} from "./ElectricalWiringPanel";

interface ElectricalWorkspaceViewProps {
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly foundation: FoundationConfig | null;
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly validationReport: AssemblyValidationReport;
  readonly selectedId: string | null;
  readonly selectedElectricalConnectionId: string | null;
  readonly selectedElectricalPinId: string | null;
  readonly onSelectPart: (partId: string | null) => void;
  readonly onSelectConnection: (connectionId: string | null) => void;
  readonly onFocusDiagnostic: (
    diag: Pick<ElectricalDiagnostic, "partId" | "connectionId" | "pinId">
  ) => void;
  readonly onInstallCatalogueItem: (
    catalogueId: string,
    options?: { parentId?: string }
  ) => string | null;
  readonly onReplaceElectricalComponent: (
    partId: string,
    catalogueId: string
  ) => boolean;
  readonly onDeletePart: (partId: string) => void;
  readonly onCreateConnection: (
    conn: Omit<ElectricalConnection, "id">
  ) => string | null;
  readonly onUpdateConnection: (
    connectionId: string,
    patch: Partial<ElectricalConnection>
  ) => void;
  readonly onAssignPin: (
    connectionId: string,
    endpoint: "source" | "target",
    pinId: string | undefined
  ) => void;
  readonly onAssignConnector: (
    partId: string,
    interfaceId: string,
    connector: ElectricalConnectorSpec
  ) => void;
  readonly onRemoveConnection: (connectionId: string) => void;
  readonly onPreviewTransform: (
    id: string,
    position: [number, number, number],
    rotation: [number, number, number],
    size?: [number, number, number]
  ) => void;
  readonly onApplyTransform: (
    id: string,
    position: [number, number, number],
    rotation: [number, number, number],
    size?: [number, number, number]
  ) => void;
  readonly onReplaceStructuralPart: (
    partId: string,
    catalogueId: StructuralCatalogueId
  ) => void;
  readonly onDuplicatePart: (partId: string) => void;
  readonly onAttachPart: (
    childId: string,
    parentId: string,
    parentInterfaceId?: string,
    childInterfaceId?: string
  ) => void;
  readonly onDetachPart: (childId: string) => void;
  readonly onUpdateImportedConfig?: (
    partId: string,
    patch: {
      transform?: Partial<FoundationMeshTransform>;
      engineering?: Partial<ImportedEngineeringProperties>;
      collision?: CustomCollisionConfig;
    }
  ) => void;
  readonly onAddCustomInterface?: (
    partId: string,
    iface: AttachmentInterface
  ) => void;
  readonly onRemoveCustomInterface?: (partId: string, ifaceId: string) => void;
  readonly rightTab?: "wiring" | "inspector" | "diagnostics" | "guide";
  readonly onRightTabChange?: (
    tab: "wiring" | "inspector" | "diagnostics" | "guide"
  ) => void;
  readonly engineeringGuideReport?: EngineeringGuideReport | null;
  readonly engineeringGuideIsAnalyzing?: boolean;
  readonly engineeringGuideError?: string | null;
  readonly onRefreshEngineeringGuide?: () => void;
  readonly onInspectEngineeringFinding?: (finding: EngineeringFinding) => void;
  readonly engineeringActionsByFindingId?: Readonly<
    Record<string, readonly EngineeringAction[]>
  >;
  readonly activeEngineeringSolution?: EngineeringFindingSolution | null;
  readonly activeEngineeringConversation?: EngineeringConversationState | null;
  readonly activeEngineeringActionProposal?: EngineeringActionProposal | null;
  readonly lastEngineeringActionResult?: EngineeringActionResult | null;
  readonly isActiveEngineeringActionStale?: boolean;
  readonly onRequestEngineeringSolution?: (finding: EngineeringFinding) => void;
  readonly onDismissEngineeringSolution?: () => void;
  readonly onOpenEngineeringConversation?: (finding: EngineeringFinding) => void;
  readonly onCloseEngineeringConversation?: () => void;
  readonly onSendEngineeringConversationMessage?: (
    finding: EngineeringFinding,
    question: string
  ) => void;
  readonly onRefreshEngineeringConversationContext?: (
    finding: EngineeringFinding
  ) => void;
  readonly onRequestEngineeringActionPreview?: (
    finding: EngineeringFinding,
    actionId: string
  ) => void;
  readonly onApproveEngineeringAction?: () => void;
  readonly onCancelEngineeringAction?: () => void;
  readonly onDismissEngineeringActionResult?: () => void;
  readonly onInspectHardwareDetails?: (
    componentId: string,
    siblingIds?: readonly string[]
  ) => void;
}

const ELECTRICAL_RIGHT_TABS = [
  "wiring",
  "inspector",
  "diagnostics",
  "guide",
] as const;

const BUS_PROTOCOLS: ReadonlySet<ElectricalSignalType> = new Set([
  "i2c",
  "spi",
  "can",
  "uart",
]);

function inferPortConnectionDefaults(
  srcSpec: ElectricalComponentSpec | null,
  srcIfaceId: string,
  dstSpec?: ElectricalComponentSpec | null,
  dstIfaceId?: string
): {
  connectionType: ElectricalConnectionKind;
  signalProtocol: string;
} {
  const srcIface = srcSpec?.interfaces.find((i) => i.interfaceId === srcIfaceId);
  const dstIface = dstSpec?.interfaces.find((i) => i.interfaceId === dstIfaceId);

  if (srcIface?.role === "ground" || dstIface?.role === "ground") {
    return { connectionType: "ground", signalProtocol: "" };
  }
  if (
    srcIface?.role.startsWith("power") ||
    dstIface?.role.startsWith("power")
  ) {
    return { connectionType: "power", signalProtocol: "" };
  }

  const srcSigs = srcIface?.supportedSignals ?? [];
  const dstSigs = dstIface?.supportedSignals ?? [];
  const shared =
    srcSigs.length > 0 && dstSigs.length > 0
      ? srcSigs.filter((s) => dstSigs.includes(s))
      : [];
  const signals =
    shared.length > 0
      ? shared
      : srcSigs.length > 0
        ? srcSigs
        : dstSigs;

  const autoProtocol = shared.length === 1 ? shared[0] : "";

  if (signals.some((s) => BUS_PROTOCOLS.has(s))) {
    return { connectionType: "bus", signalProtocol: autoProtocol };
  }
  if (signals.includes("pwm")) {
    return { connectionType: "pwm", signalProtocol: autoProtocol };
  }
  return { connectionType: "signal", signalProtocol: autoProtocol };
}

function formatRailVoltage(voltageV?: {
  readonly minV?: number;
  readonly maxV?: number;
}): string {
  if (!voltageV) return "Voltage unknown";
  const { minV, maxV } = voltageV;
  if (
    minV !== undefined &&
    maxV !== undefined &&
    Math.abs(maxV - minV) < 1e-6
  ) {
    return `${minV}V`;
  }
  return `${minV ?? "?"}–${maxV ?? "?"}V`;
}

export default function ElectricalWorkspaceView({
  parts,
  connections,
  foundation,
  electricalConnections,
  validationReport,
  selectedId,
  selectedElectricalConnectionId,
  selectedElectricalPinId,
  onSelectPart,
  onSelectConnection,
  onFocusDiagnostic,
  onInstallCatalogueItem,
  onReplaceElectricalComponent,
  onDeletePart,
  onCreateConnection,
  onUpdateConnection,
  onAssignPin,
  onAssignConnector,
  onRemoveConnection,
  onPreviewTransform,
  onApplyTransform,
  onReplaceStructuralPart,
  onDuplicatePart,
  onAttachPart,
  onDetachPart,
  onUpdateImportedConfig,
  onAddCustomInterface,
  onRemoveCustomInterface,
  rightTab: controlledRightTab,
  onRightTabChange,
  engineeringGuideReport = null,
  engineeringGuideIsAnalyzing = false,
  engineeringGuideError = null,
  onRefreshEngineeringGuide,
  onInspectEngineeringFinding,
  engineeringActionsByFindingId = {},
  activeEngineeringSolution = null,
  activeEngineeringConversation = null,
  activeEngineeringActionProposal = null,
  lastEngineeringActionResult = null,
  isActiveEngineeringActionStale = false,
  onRequestEngineeringSolution,
  onDismissEngineeringSolution,
  onOpenEngineeringConversation,
  onCloseEngineeringConversation,
  onSendEngineeringConversationMessage,
  onRefreshEngineeringConversationContext,
  onRequestEngineeringActionPreview,
  onApproveEngineeringAction,
  onCancelEngineeringAction,
  onDismissEngineeringActionResult,
  onInspectHardwareDetails,
}: ElectricalWorkspaceViewProps) {
  const [localRightTab, setLocalRightTab] = useState<
    "wiring" | "inspector" | "diagnostics" | "guide"
  >("wiring");
  const rightTab = controlledRightTab ?? localRightTab;
  const setRightTab = (
    tab: "wiring" | "inspector" | "diagnostics" | "guide"
  ) => {
    setLocalRightTab(tab);
    onRightTabChange?.(tab);
  };
  const [diagFilter, setDiagFilter] = useState<
    "all" | ElectricalDiagnosticSeverity
  >("all");
  const [draftSourcePort, setDraftSourcePort] =
    useState<DraftPinSelection | null>(null);

  const partsById = useMemo(
    () => new Map(parts.map((part) => [part.id, part])),
    [parts]
  );

  const electricalSpecsByPartId = useMemo(() => {
    const map = new Map<string, ElectricalComponentSpec>();
    for (const part of parts) {
      const spec = resolvePartElectricalSpec(part);
      if (spec) map.set(part.id, spec);
    }
    return map;
  }, [parts]);

  const [draft, setDraft] = useState<WiringDraftState>(() => {
    const entries = Array.from(electricalSpecsByPartId.entries());
    const [firstId, firstSpec] = entries[0] ?? ["", undefined];
    const [secondId, secondSpec] = entries[1] ?? ["", undefined];
    const firstIface = firstSpec?.interfaces[0];
    const secondIface = secondSpec?.interfaces[0];
    const inferred = inferPortConnectionDefaults(
      firstSpec ?? null,
      firstIface?.interfaceId ?? "",
      secondSpec ?? null,
      secondIface?.interfaceId ?? ""
    );
    return {
      sourcePartId: firstId,
      sourceInterfaceId: firstIface?.interfaceId ?? "",
      sourcePinId: firstIface?.pinIds[0] ?? "",
      targetPartId: secondId,
      targetInterfaceId: secondIface?.interfaceId ?? "",
      targetPinId: secondIface?.pinIds[0] ?? "",
      connectionType: inferred.connectionType,
      signalProtocol: inferred.signalProtocol,
      wireGaugeAwg: "",
      wireColor: "",
      notes: "",
    };
  });

  // Sanitize draft endpoints if a referenced part, interface, or pin was deleted/replaced
  const effectiveDraft = useMemo<WiringDraftState>(() => {
    const isEndpointValid = (
      partId: string,
      interfaceId: string,
      pinId: string
    ): boolean => {
      if (!partId) return false;
      const spec = electricalSpecsByPartId.get(partId);
      if (!spec) return false;
      if (
        interfaceId &&
        !spec.interfaces.some((iface) => iface.interfaceId === interfaceId)
      ) {
        return false;
      }
      if (pinId && !spec.pins.some((pin) => pin.pinId === pinId)) {
        return false;
      }
      return true;
    };

    const hasSource = isEndpointValid(
      draft.sourcePartId,
      draft.sourceInterfaceId,
      draft.sourcePinId
    );
    const hasTarget = isEndpointValid(
      draft.targetPartId,
      draft.targetInterfaceId,
      draft.targetPinId
    );
    if (
      (hasSource || !draft.sourcePartId) &&
      (hasTarget || !draft.targetPartId)
    ) {
      return draft;
    }
    return {
      ...draft,
      sourcePartId: hasSource ? draft.sourcePartId : "",
      sourceInterfaceId: hasSource ? draft.sourceInterfaceId : "",
      sourcePinId: hasSource ? draft.sourcePinId : "",
      targetPartId: hasTarget ? draft.targetPartId : "",
      targetInterfaceId: hasTarget ? draft.targetInterfaceId : "",
      targetPinId: hasTarget ? draft.targetPinId : "",
    };
  }, [draft, electricalSpecsByPartId]);

  const effectiveDraftSourcePort = useMemo(() => {
    if (!draftSourcePort) return null;
    const spec = electricalSpecsByPartId.get(draftSourcePort.partId);
    if (!spec) return null;
    if (
      !spec.interfaces.some(
        (iface) => iface.interfaceId === draftSourcePort.interfaceId
      )
    ) {
      return null;
    }
    if (
      draftSourcePort.pinId &&
      !spec.pins.some((pin) => pin.pinId === draftSourcePort.pinId)
    ) {
      return null;
    }
    return draftSourcePort;
  }, [draftSourcePort, electricalSpecsByPartId]);

  const electricalReport = validationReport.electricalReport ?? {
    isValid: true,
    healthStatus: "healthy" as const,
    diagnostics: [],
    errorCount: 0,
    warningCount: 0,
    unknownCount: 0,
    connectionResults: {},
  };

  const filteredDiagnostics = useMemo(
    () =>
      electricalReport.diagnostics.filter(
        (d) => diagFilter === "all" || d.severity === diagFilter
      ),
    [electricalReport.diagnostics, diagFilter]
  );

  const selectedPart = selectedId ? (partsById.get(selectedId) ?? null) : null;
  const selectedPartDiagnostics = selectedPart
    ? (validationReport.diagnosticsByPartId[selectedPart.id] ?? [])
    : [];

  const handlePortClick = (port: DraftPinSelection) => {
    const clickedSpec = electricalSpecsByPartId.get(port.partId) ?? null;

    if (!effectiveDraftSourcePort) {
      setDraftSourcePort(port);
      const inferred = inferPortConnectionDefaults(
        clickedSpec,
        port.interfaceId
      );
      setDraft((prev) => ({
        ...prev,
        ...effectiveDraft,
        sourcePartId: port.partId,
        sourceInterfaceId: port.interfaceId,
        sourcePinId: port.pinId ?? "",
        connectionType: inferred.connectionType,
        signalProtocol: inferred.signalProtocol,
      }));
      onSelectPart(port.partId);
      setRightTab("wiring");
      return;
    }

    if (
      effectiveDraftSourcePort.partId === port.partId &&
      effectiveDraftSourcePort.interfaceId === port.interfaceId &&
      effectiveDraftSourcePort.pinId === port.pinId
    ) {
      setDraftSourcePort(null);
      return;
    }

    const srcSpec =
      electricalSpecsByPartId.get(effectiveDraftSourcePort.partId) ?? null;
    const inferred = inferPortConnectionDefaults(
      srcSpec,
      effectiveDraftSourcePort.interfaceId,
      clickedSpec,
      port.interfaceId
    );

    setDraft((prev) => ({
      ...prev,
      ...effectiveDraft,
      sourcePartId: effectiveDraftSourcePort.partId,
      sourceInterfaceId: effectiveDraftSourcePort.interfaceId,
      sourcePinId: effectiveDraftSourcePort.pinId ?? "",
      targetPartId: port.partId,
      targetInterfaceId: port.interfaceId,
      targetPinId: port.pinId ?? "",
      connectionType: inferred.connectionType,
      signalProtocol: inferred.signalProtocol,
    }));
    setDraftSourcePort(null);
    setRightTab("wiring");
  };

  return (
    <div className="main-layout">
      <ElectricalCataloguePanel
        parts={parts}
        electricalConnections={electricalConnections}
        diagnostics={electricalReport.diagnostics}
        selectedId={selectedId}
        onSelectPart={(id) => {
          onSelectPart(id);
          setRightTab("inspector");
        }}
        onInstallCatalogueItem={onInstallCatalogueItem}
        onReplaceElectricalComponent={onReplaceElectricalComponent}
        onRemovePart={onDeletePart}
        onViewDetails={onInspectHardwareDetails}
      />

      <ElectricalSchematicCanvas
        parts={parts}
        electricalConnections={electricalConnections}
        connectionResults={electricalReport.connectionResults}
        diagnostics={electricalReport.diagnostics}
        powerAnalysis={electricalReport.powerAnalysis}
        selectedPartId={selectedId}
        selectedConnectionId={selectedElectricalConnectionId}
        selectedPinId={selectedElectricalPinId}
        draftSourcePort={effectiveDraftSourcePort}
        onSelectPart={(id) => {
          onSelectPart(id);
          setRightTab("inspector");
        }}
        onSelectConnection={(connId) => {
          onSelectConnection(connId);
          if (connId) setRightTab("wiring");
        }}
        onPortClick={handlePortClick}
        onClearDraftSource={() => setDraftSourcePort(null)}
      />

      <aside className="right-panel">
        <div className="panel-heading">WIRING &amp; ELECTRICAL DIAGNOSTICS</div>

        <div
          className="workshop-right-tabs"
          role="tablist"
          aria-label="Electrical workspace tabs"
        >
          <button
            id="electrical-tab-wiring"
            type="button"
            role="tab"
            aria-selected={rightTab === "wiring"}
            aria-controls="electrical-tabpanel-wiring"
            tabIndex={rightTab === "wiring" ? 0 : -1}
            className={`sim-tab-btn ${rightTab === "wiring" ? "active" : ""}`}
            onClick={() => setRightTab("wiring")}
            onKeyDown={(event) =>
              handleTabListKeyDown(
                event,
                ELECTRICAL_RIGHT_TABS,
                rightTab,
                setRightTab
              )
            }
          >
            Wire ({electricalConnections.length})
          </button>
          <button
            id="electrical-tab-inspector"
            type="button"
            role="tab"
            aria-selected={rightTab === "inspector"}
            aria-controls="electrical-tabpanel-inspector"
            tabIndex={rightTab === "inspector" ? 0 : -1}
            className={`sim-tab-btn ${rightTab === "inspector" ? "active" : ""}`}
            onClick={() => setRightTab("inspector")}
            onKeyDown={(event) =>
              handleTabListKeyDown(
                event,
                ELECTRICAL_RIGHT_TABS,
                rightTab,
                setRightTab
              )
            }
          >
            Part
          </button>
          <button
            id="electrical-tab-diagnostics"
            type="button"
            role="tab"
            aria-selected={rightTab === "diagnostics"}
            aria-controls="electrical-tabpanel-diagnostics"
            tabIndex={rightTab === "diagnostics" ? 0 : -1}
            className={`sim-tab-btn ${rightTab === "diagnostics" ? "active" : ""}`}
            onClick={() => setRightTab("diagnostics")}
            onKeyDown={(event) =>
              handleTabListKeyDown(
                event,
                ELECTRICAL_RIGHT_TABS,
                rightTab,
                setRightTab
              )
            }
          >
            Validate ({electricalReport.diagnostics.length})
          </button>
          <button
            id="electrical-tab-guide"
            type="button"
            role="tab"
            aria-selected={rightTab === "guide"}
            aria-controls="electrical-tabpanel-guide"
            tabIndex={rightTab === "guide" ? 0 : -1}
            className={`sim-tab-btn ${rightTab === "guide" ? "active" : ""}`}
            onClick={() => setRightTab("guide")}
            onKeyDown={(event) =>
              handleTabListKeyDown(
                event,
                ELECTRICAL_RIGHT_TABS,
                rightTab,
                setRightTab
              )
            }
          >
            Guide
          </button>
        </div>

        <div
          id={`electrical-tabpanel-${rightTab}`}
          role="tabpanel"
          aria-labelledby={`electrical-tab-${rightTab}`}
          className="panel-content"
        >
          {rightTab === "wiring" ? (
            <ElectricalWiringPanel
              foundation={foundation}
              parts={parts}
              electricalConnections={electricalConnections}
              connectionResults={electricalReport.connectionResults}
              selectedConnectionId={selectedElectricalConnectionId}
              draft={effectiveDraft}
              onDraftChange={(patch) =>
                setDraft((prev) => ({ ...prev, ...effectiveDraft, ...patch }))
              }
              onCreateConnection={onCreateConnection}
              onUpdateConnection={onUpdateConnection}
              onAssignPin={onAssignPin}
              onAssignConnector={onAssignConnector}
              onRemoveConnection={onRemoveConnection}
              onSelectConnection={(connId) => onSelectConnection(connId)}
              onSelectPart={(partId) => {
                onSelectPart(partId);
                setRightTab("inspector");
              }}
            />
          ) : rightTab === "inspector" ? (
            selectedPart ? (
              <PartInspectorPanel
                key={selectedPart.id}
                part={selectedPart}
                parts={parts}
                connections={connections}
                foundation={foundation}
                diagnostics={selectedPartDiagnostics}
                onPreviewTransform={onPreviewTransform}
                onApplyTransform={onApplyTransform}
                onReplaceStructuralPart={onReplaceStructuralPart}
                onDuplicatePart={onDuplicatePart}
                onAttachPart={onAttachPart}
                onDetachPart={onDetachPart}
                onDeletePart={onDeletePart}
                onUpdateImportedConfig={onUpdateImportedConfig}
                onAddCustomInterface={onAddCustomInterface}
                onRemoveCustomInterface={onRemoveCustomInterface}
                electricalConnections={electricalConnections}
                onRemoveElectricalConnection={onRemoveConnection}
                onViewComponentDetails={
                  onInspectHardwareDetails
                    ? (componentId) => onInspectHardwareDetails(componentId)
                    : undefined
                }
              />
            ) : (
              <div className="placeholder-content">
                <div className="placeholder-icon">⚡</div>
                <p>
                  Select any installed electrical component in the list or
                  schematic to inspect pins, ratings, or mechanical attachment.
                </p>
              </div>
            )
          ) : rightTab === "diagnostics" ? (
            <div className="workshop-validation-panel">
              <div className="section-label">
                ELECTRICAL ARCHITECTURE VALIDATION
              </div>
              <div
                className={`workshop-subsystem-card ${electricalReport.healthStatus}`}
              >
                <strong>
                  Health: {electricalReport.healthStatus.toUpperCase()}
                </strong>
                <small>
                  {electricalReport.errorCount} err ·{" "}
                  {electricalReport.warningCount} warn ·{" "}
                  {electricalReport.unknownCount} unknown
                </small>
              </div>

              {electricalReport.powerAnalysis &&
                electricalReport.powerAnalysis.rails.length > 0 && (
                  <div className="workshop-mount-target" style={{ marginTop: 8 }}>
                    <div className="section-label">
                      POWER RAILS ({electricalReport.powerAnalysis.rails.length})
                    </div>
                    <div className="workshop-compat-checks">
                      {electricalReport.powerAnalysis.rails.map((rail) => (
                        <button
                          key={rail.railId}
                          type="button"
                          className={`workshop-diag-item ${
                            rail.status === "unknown"
                              ? "info"
                              : rail.status === "healthy"
                                ? ""
                                : rail.status
                          }`}
                          onClick={() => {
                            onSelectPart(rail.sourcePartId);
                            setRightTab("inspector");
                          }}
                        >
                          <strong>{rail.label}</strong>
                          <small className="workshop-compat-hint">
                            {formatRailVoltage(rail.voltageV)} · Load:{" "}
                            {rail.totalKnownLoadA.toFixed(2)}A
                            {rail.maxContinuousCurrentA !== undefined
                              ? ` / ${rail.maxContinuousCurrentA}A`
                              : ""}
                            {rail.hasUnknownLoadCurrent ? " (+unverified)" : ""}{" "}
                            · {rail.groundVerified ? "GND OK" : "Missing GND"}
                          </small>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              <div className="workshop-filter-chips">
                {(
                  [
                    {
                      id: "all",
                      label: `All (${electricalReport.diagnostics.length})`,
                    },
                    {
                      id: "error",
                      label: `Errors (${electricalReport.errorCount})`,
                    },
                    {
                      id: "warning",
                      label: `Warnings (${electricalReport.warningCount})`,
                    },
                    {
                      id: "unknown",
                      label: `Unknown (${electricalReport.unknownCount})`,
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={diagFilter === item.id}
                    className={`workshop-chip ${diagFilter === item.id ? "active" : ""}`}
                    onClick={() => setDiagFilter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {filteredDiagnostics.length === 0 ? (
                <p className="builder-intro">
                  No electrical diagnostics in this category.
                </p>
              ) : (
                <div className="workshop-diag-list">
                  {filteredDiagnostics.map((diag) => (
                    <button
                      key={diag.id}
                      type="button"
                      className={`workshop-diag-item ${
                        diag.severity === "unknown" ? "info" : diag.severity
                      }`}
                      onClick={() => {
                        onFocusDiagnostic(diag);
                        if (diag.connectionId) {
                          setRightTab("wiring");
                        } else if (diag.partId) {
                          setRightTab("inspector");
                        }
                      }}
                    >
                      <strong>
                        {diag.title} · {diag.severity.toUpperCase()}
                      </strong>
                      <span>{diag.reason}</span>
                      {diag.correctiveAction && (
                        <small className="workshop-diag-action">
                          Fix: {diag.correctiveAction}
                        </small>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <EngineeringGuidePanel
              report={engineeringGuideReport}
              isAnalyzing={engineeringGuideIsAnalyzing}
              error={engineeringGuideError}
              onRefresh={onRefreshEngineeringGuide}
              onInspectTarget={onInspectEngineeringFinding}
              actionsByFindingId={engineeringActionsByFindingId}
              activeSolution={activeEngineeringSolution}
              activeConversation={activeEngineeringConversation}
              activeProposal={activeEngineeringActionProposal}
              lastActionResult={lastEngineeringActionResult}
              isActiveProposalStale={isActiveEngineeringActionStale}
              onRequestSolution={onRequestEngineeringSolution}
              onDismissSolution={onDismissEngineeringSolution}
              onOpenConversation={onOpenEngineeringConversation}
              onCloseConversation={onCloseEngineeringConversation}
              onSendConversationMessage={onSendEngineeringConversationMessage}
              onRefreshConversationContext={
                onRefreshEngineeringConversationContext
              }
              onRequestActionPreview={onRequestEngineeringActionPreview}
              onApproveAction={onApproveEngineeringAction}
              onCancelAction={onCancelEngineeringAction}
              onDismissActionResult={onDismissEngineeringActionResult}
            />
          )}
        </div>
      </aside>
    </div>
  );
}