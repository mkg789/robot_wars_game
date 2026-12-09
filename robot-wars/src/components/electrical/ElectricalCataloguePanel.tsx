import { useMemo, useState } from "react";
import {
  ELECTRICAL_CATALOGUE_CATEGORY_LABELS,
  hardwareRegistry,
  useElectricalCatalogue,
  useHardwareLibraryStatus,
} from "../../hardware";
import { HardwareLibraryStatusBadge } from "../workshop/HardwareLibraryStatusBadge";
import { resolvePartElectricalSpec } from "../../features/electrical/logic/electricalComponentAdapters";
import type {
  ElectricalCatalogueCategory,
  ElectricalCatalogueItem,
  ElectricalConnection,
  ElectricalDiagnostic,
} from "../../features/electrical/types/electrical.types";
import type { RobotPart } from "../../features/robot-builder/types/robot.types";

interface ElectricalCataloguePanelProps {
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly diagnostics: readonly ElectricalDiagnostic[];
  readonly selectedId: string | null;
  readonly onSelectPart: (partId: string) => void;
  readonly onInstallCatalogueItem: (
    catalogueId: string,
    options?: { parentId?: string }
  ) => string | null;
  readonly onReplaceElectricalComponent: (
    partId: string,
    catalogueId: string
  ) => boolean;
  readonly onRemovePart: (partId: string) => void;
}

const FOUNDATION_CHASSIS_ID = "foundation-chassis";
const MOUNTABLE_PARENT_TYPES: ReadonlySet<RobotPart["type"]> = new Set([
  "Structural Block",
  "Armor Plate",
]);

const CATEGORIES: readonly ("all" | ElectricalCatalogueCategory)[] = [
  "all",
  ...(Object.keys(
    ELECTRICAL_CATALOGUE_CATEGORY_LABELS
  ) as ElectricalCatalogueCategory[]),
];

function formatNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : Number(n.toFixed(2)).toString();
}

function formatVoltageSpec(item: ElectricalCatalogueItem): string {
  const tpl = item.electricalSpecTemplate;

  if (tpl.batterySpec?.nominalVoltageV !== undefined) {
    return `${formatNumber(tpl.batterySpec.nominalVoltageV)}V nom`;
  }
  if (tpl.controllerSpec?.inputVoltageRangeV) {
    const { minV, maxV } = tpl.controllerSpec.inputVoltageRangeV;
    const logic = tpl.controllerSpec.logicLevelV;
    return logic !== undefined
      ? `${formatNumber(minV)}–${formatNumber(maxV)}V (${formatNumber(logic)}V)`
      : `${formatNumber(minV)}–${formatNumber(maxV)}V`;
  }
  if (tpl.driverOrRegulatorSpec?.outputVoltageRangeV) {
    const out = tpl.driverOrRegulatorSpec.outputVoltageRangeV;
    const inp = tpl.driverOrRegulatorSpec.inputVoltageRangeV;
    if (
      tpl.driverOrRegulatorSpec.powerRole === "buck" ||
      tpl.driverOrRegulatorSpec.powerRole === "boost" ||
      tpl.driverOrRegulatorSpec.powerRole === "linear"
    ) {
      const outMid = (out.minV + out.maxV) / 2;
      return inp
        ? `${formatNumber(inp.minV)}–${formatNumber(inp.maxV)}V → ${formatNumber(outMid)}V`
        : `${formatNumber(outMid)}V out`;
    }
    return `${formatNumber(out.minV)}–${formatNumber(out.maxV)}V`;
  }
  if (tpl.motorSpec) {
    const { minVoltageV, maxVoltageV, nominalVoltageV } = tpl.motorSpec;
    if (minVoltageV !== undefined && maxVoltageV !== undefined) {
      return `${formatNumber(minVoltageV)}–${formatNumber(maxVoltageV)}V`;
    }
    if (nominalVoltageV !== undefined) {
      return `${formatNumber(nominalVoltageV)}V`;
    }
  }

  const primaryIface =
    tpl.interfaces.find((i) => i.role === "power-input" && i.voltageSpec) ??
    tpl.interfaces.find((i) => i.voltageSpec);
  const v = primaryIface?.voltageSpec;
  if (v?.minV !== undefined && v?.maxV !== undefined) {
    return `${formatNumber(v.minV)}–${formatNumber(v.maxV)}V`;
  }
  if (v?.nominalV !== undefined) {
    return `${formatNumber(v.nominalV)}V`;
  }
  return "—";
}

function formatCurrentSpec(item: ElectricalCatalogueItem): string {
  const tpl = item.electricalSpecTemplate;

  if (tpl.batterySpec?.maxContinuousDischargeA !== undefined) {
    return `${formatNumber(tpl.batterySpec.maxContinuousDischargeA)}A`;
  }
  if (tpl.motorSpec?.ratedCurrentA !== undefined) {
    return tpl.motorSpec.stallCurrentA !== undefined
      ? `${formatNumber(tpl.motorSpec.ratedCurrentA)}A (${formatNumber(tpl.motorSpec.stallCurrentA)}A stall)`
      : `${formatNumber(tpl.motorSpec.ratedCurrentA)}A`;
  }
  if (tpl.driverOrRegulatorSpec?.continuousCurrentPerChannelA !== undefined) {
    const ch = tpl.driverOrRegulatorSpec.channelCount;
    const base = `${formatNumber(tpl.driverOrRegulatorSpec.continuousCurrentPerChannelA)}A`;
    return ch && ch > 1 ? `${base}/ch` : base;
  }
  if (tpl.controllerSpec?.maxLogicRailCurrentA !== undefined) {
    return `${formatNumber(tpl.controllerSpec.maxLogicRailCurrentA)}A rail`;
  }

  const currentIface = tpl.interfaces.find((i) => i.currentSpec);
  const c = currentIface?.currentSpec;
  if (c?.maxContinuousA !== undefined) return `${formatNumber(c.maxContinuousA)}A`;
  if (c?.nominalA !== undefined) {
    return c.nominalA < 0.1
      ? `${Math.round(c.nominalA * 1000)}mA`
      : `${formatNumber(c.nominalA)}A`;
  }
  if (c?.peakOrStallA !== undefined) return `${formatNumber(c.peakOrStallA)}A pk`;
  return "Unspecified";
}

function formatMass(massKg: number): string {
  return massKg >= 1
    ? `${massKg.toFixed(2)}kg`
    : `${Math.round(massKg * 1000)}g`;
}

export default function ElectricalCataloguePanel({
  parts,
  electricalConnections,
  diagnostics,
  selectedId,
  onSelectPart,
  onInstallCatalogueItem,
  onReplaceElectricalComponent,
  onRemovePart,
}: ElectricalCataloguePanelProps) {
  const electricalCatalogue = useElectricalCatalogue();
  const libraryStatus = useHardwareLibraryStatus();
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | ElectricalCatalogueCategory
  >("all");
  const [expandedDetailsId, setExpandedDetailsId] = useState<string>("");
  const [mountParentId, setMountParentId] = useState<string>(
    FOUNDATION_CHASSIS_ID
  );
  const [actionError, setActionError] = useState<string | null>(null);

  const installedElectricalParts = useMemo(
    () =>
      parts
        .map((part) => ({ part, spec: resolvePartElectricalSpec(part) }))
        .filter(
          (
            entry
          ): entry is { part: RobotPart; spec: NonNullable<typeof entry.spec> } =>
            Boolean(entry.spec)
        ),
    [parts]
  );

  const connectionsByPart = useMemo(() => {
    const map = new Map<string, ElectricalConnection[]>();
    for (const c of electricalConnections) {
      const sourceList = map.get(c.sourcePartId);
      if (sourceList) sourceList.push(c);
      else map.set(c.sourcePartId, [c]);

      if (c.targetPartId !== c.sourcePartId) {
        const targetList = map.get(c.targetPartId);
        if (targetList) targetList.push(c);
        else map.set(c.targetPartId, [c]);
      }
    }
    return map;
  }, [electricalConnections]);

  const diagnosticsByPart = useMemo(() => {
    const map = new Map<string, ElectricalDiagnostic[]>();
    for (const d of diagnostics) {
      if (d.partId) {
        const list = map.get(d.partId);
        if (list) list.push(d);
        else map.set(d.partId, [d]);
      }
      if (d.relatedPartId && d.relatedPartId !== d.partId) {
        const list = map.get(d.relatedPartId);
        if (list) list.push(d);
        else map.set(d.relatedPartId, [d]);
      }
    }
    return map;
  }, [diagnostics]);

  const selectedIsElectrical = useMemo(
    () => installedElectricalParts.some((entry) => entry.part.id === selectedId),
    [installedElectricalParts, selectedId]
  );

  const mechanicalParents = useMemo(
    () =>
      parts.filter(
        (p) =>
          p.id === FOUNDATION_CHASSIS_ID || MOUNTABLE_PARENT_TYPES.has(p.type)
      ),
    [parts]
  );

  const filteredCatalogue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return electricalCatalogue.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.componentType.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [electricalCatalogue, searchQuery, categoryFilter]);

  const effectiveParentId = mechanicalParents.some((p) => p.id === mountParentId)
    ? mountParentId
    : mechanicalParents[0]?.id;

  const handleInstall = (catalogueId: string) => {
    const newPartId = onInstallCatalogueItem(catalogueId, {
      parentId: effectiveParentId,
    });
    if (newPartId) {
      setActionError(null);
      onSelectPart(newPartId);
    } else {
      setActionError("Could not install component on the selected mount target.");
    }
  };

  const handleReplace = (targetPartId: string, catalogueId: string) => {
    const replaced = onReplaceElectricalComponent(targetPartId, catalogueId);
    setActionError(
      replaced ? null : "Could not replace the selected component with this item."
    );
  };

  const clearFilters = () => {
    setSearchQuery("");
    setCategoryFilter("all");
  };

  return (
    <aside className="left-panel electrical-left-panel ecp-panel">
      <div className="panel-heading">
        <span>INSTALLED ELECTRONICS</span>
        <span className="ecp-count">{installedElectricalParts.length}</span>
      </div>
      <div className="panel-content ecp-installed-section">
        {installedElectricalParts.length === 0 ? (
          <p className="ecp-empty-hint">
            No electrical components installed yet. Add a battery, controller,
            driver, or sensor below.
          </p>
        ) : (
          <div className="ecp-installed-list">
            {installedElectricalParts.map(({ part, spec }) => {
              const partConns = connectionsByPart.get(part.id) ?? [];
              const validPinIds = new Set(spec.pins.map((p) => p.pinId));
              const interfacePinMap = new Map(
                spec.interfaces.map((iface) => [iface.interfaceId, iface.pinIds])
              );

              const connectedPins = new Set<string>();
              for (const c of partConns) {
                if (c.sourcePartId === part.id) {
                  if (c.sourcePinId && validPinIds.has(c.sourcePinId)) {
                    connectedPins.add(c.sourcePinId);
                  } else {
                    for (const pid of interfacePinMap.get(c.sourceInterfaceId) ?? []) {
                      if (validPinIds.has(pid)) connectedPins.add(pid);
                    }
                  }
                }
                if (c.targetPartId === part.id) {
                  if (c.targetPinId && validPinIds.has(c.targetPinId)) {
                    connectedPins.add(c.targetPinId);
                  } else {
                    for (const pid of interfacePinMap.get(c.targetInterfaceId) ?? []) {
                      if (validPinIds.has(pid)) connectedPins.add(pid);
                    }
                  }
                }
              }

              const partDiags = diagnosticsByPart.get(part.id) ?? [];
              const hasError = partDiags.some((d) => d.severity === "error");
              const hasWarn = partDiags.some((d) => d.severity === "warning");
              const unpowered = partDiags.some(
                (d) => d.code === "missing-power-connection"
              );
              const isSelected = selectedId === part.id;

              return (
                <div
                  key={part.id}
                  className={`ecp-installed-item ${isSelected ? "selected" : ""} ${
                    hasError ? "error" : hasWarn ? "warning" : ""
                  }`}
                >
                  <button
                    type="button"
                    className="ecp-installed-select"
                    onClick={() => onSelectPart(part.id)}
                  >
                    <div className="ecp-installed-top">
                      <strong className="ecp-installed-name">{part.name}</strong>
                      <span
                        className={`ecp-status-badge ${
                          hasError ? "error" : hasWarn ? "warning" : "ok"
                        }`}
                      >
                        {hasError ? "ERR" : hasWarn ? "WARN" : "OK"}
                      </span>
                    </div>
                    <small className="ecp-installed-meta">
                      {spec.componentType} · {connectedPins.size}/{spec.pins.length} pins ·{" "}
                      {partConns.length} wire{partConns.length === 1 ? "" : "s"}
                      {unpowered ? " · Unpowered" : ""}
                    </small>
                  </button>
                  <button
                    type="button"
                    className="ecp-remove-btn"
                    onClick={() => onRemovePart(part.id)}
                    title={`Remove ${part.name}`}
                    aria-label={`Remove ${part.name}`}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="panel-heading">
        <span>ELECTRICAL CATALOGUE</span>
        <span className="ecp-count">{filteredCatalogue.length}</span>
      </div>
      <div className="panel-content ecp-catalogue-section">
        <div className="ecp-controls">
          <HardwareLibraryStatusBadge compact />
          <input
            type="search"
            aria-label="Search electrical catalogue"
            className="ecp-search-input"
            placeholder="Search batteries, drivers, MCUs, sensors..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          <div className="ecp-filter-chips">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={categoryFilter === cat}
                className={`ecp-chip ${categoryFilter === cat ? "active" : ""}`}
                onClick={() => setCategoryFilter(cat)}
              >
                {cat === "all" ? "All" : ELECTRICAL_CATALOGUE_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          {mechanicalParents.length > 0 && (
            <label className="ecp-mount-field">
              <span>Mount Target</span>
              <select
                aria-label="Mechanical mount parent"
                value={effectiveParentId ?? ""}
                onChange={(e) => setMountParentId(e.target.value)}
              >
                {mechanicalParents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {actionError && (
            <p role="alert" className="ecp-error-banner">
              {actionError}
            </p>
          )}
        </div>

        <div className="ecp-card-list">
          {filteredCatalogue.length === 0 ? (
            <div className="ecp-empty-state">
              <p>No electrical components match your current filter.</p>
              <button
                type="button"
                className="ecp-btn-secondary"
                onClick={clearFilters}
              >
                Clear filters
              </button>
            </div>
          ) : (
            filteredCatalogue.map((item) => {
              const isDetailsOpen = expandedDetailsId === item.id;
              const tpl = item.electricalSpecTemplate;
              const registeredModule = hardwareRegistry.get(item.id);
              const remoteMeta = registeredModule
                ? libraryStatus.remoteComponentsById[registeredModule.id]
                : undefined;

              return (
                <article key={item.id} className="ecp-card">
                  <header className="ecp-card-header">
                    <div className="ecp-card-title-row">
                      <span
                        className="ecp-swatch"
                        style={{ backgroundColor: item.color }}
                      />
                      <h4 className="ecp-card-name" title={item.name}>
                        {item.name}
                      </h4>
                    </div>
                    <div className="ecp-card-badges">
                      <span className="ecp-pill">
                        {ELECTRICAL_CATALOGUE_CATEGORY_LABELS[item.category]}
                      </span>
                      <span className="ecp-pill ecp-pill-muted">
                        {tpl.pins.length} pins
                      </span>
                      {remoteMeta && (
                        <span className="ecp-pill ecp-pill-muted">
                          v{remoteMeta.version}
                        </span>
                      )}
                    </div>
                  </header>

                  <dl className="ecp-spec-grid">
                    <div className="ecp-spec-cell">
                      <dt>Voltage</dt>
                      <dd title={formatVoltageSpec(item)}>
                        {formatVoltageSpec(item)}
                      </dd>
                    </div>
                    <div className="ecp-spec-cell">
                      <dt>Current</dt>
                      <dd title={formatCurrentSpec(item)}>
                        {formatCurrentSpec(item)}
                      </dd>
                    </div>
                    <div className="ecp-spec-cell">
                      <dt>Mass</dt>
                      <dd>{formatMass(item.massKg)}</dd>
                    </div>
                  </dl>

                  <div className="ecp-card-actions">
                    <button
                      type="button"
                      className="ecp-btn-install"
                      onClick={() => handleInstall(item.id)}
                    >
                      + Install
                    </button>
                    {selectedIsElectrical && selectedId && (
                      <button
                        type="button"
                        className="ecp-btn-secondary"
                        onClick={() => handleReplace(selectedId, item.id)}
                        title="Replace currently selected electrical component"
                      >
                        Replace
                      </button>
                    )}
                    <button
                      type="button"
                      className="ecp-btn-details"
                      aria-expanded={isDetailsOpen}
                      onClick={() =>
                        setExpandedDetailsId((prev) =>
                          prev === item.id ? "" : item.id
                        )
                      }
                    >
                      {isDetailsOpen ? "Hide" : "Details"}
                    </button>
                  </div>

                  {isDetailsOpen && (
                    <div className="ecp-card-details">
                      <p className="ecp-card-desc">{item.description}</p>
                      <div className="ecp-details-meta">
                        <span>Interfaces: {tpl.interfaces.length}</span>
                        <span>Connectors: {tpl.connectors.length}</span>
                        <span>Source: {item.provenance.method}</span>
                      </div>
                      {tpl.unknownFields.length > 0 && (
                        <div className="ecp-unspecified">
                          <strong>Unspecified:</strong>{" "}
                          {tpl.unknownFields.join(", ")}
                        </div>
                      )}
                      {remoteMeta &&
                        remoteMeta.unsupportedCapabilities.length > 0 && (
                          <div className="hwlib-capability-warning" role="note">
                            {remoteMeta.unsupportedCapabilities.join(" ")}
                          </div>
                        )}
                      {item.datasheetUrl && (
                        <a
                          className="ecp-datasheet-link"
                          href={item.datasheetUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Official Datasheet ↗
                        </a>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}