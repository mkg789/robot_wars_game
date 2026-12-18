import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { DisplayLengthUnit } from "../../features/robot-builder/logic/units";
import {
  hardwareRegistry,
  useHardwareLibraryStatus,
  useHardwareRegistryVersion,
} from "../../hardware";
import { HardwareViewerStage } from "./HardwareViewerStage";
import { buildHardwareDetailsViewModel } from "./hardwareDetailsModel";

const LENGTH_UNITS: readonly DisplayLengthUnit[] = ["cm", "mm", "m"];

export interface HardwareComponentDetailsModalProps {
  readonly componentId: string | null;
  readonly displayLengthUnit?: DisplayLengthUnit;
  readonly onClose: () => void;
  readonly onPrevious?: () => void;
  readonly onNext?: () => void;
  readonly hasPrevious?: boolean;
  readonly hasNext?: boolean;
  readonly previousLabel?: string;
  readonly nextLabel?: string;
  readonly onAddToRobot?: (componentId: string) => void;
  readonly addToRobotLabel?: string;
  readonly addToRobotDisabled?: boolean;
  readonly addToRobotDisabledReason?: string;
  readonly onAddToSchematic?: (componentId: string) => void;
  readonly addToSchematicDisabled?: boolean;
  readonly addToSchematicDisabledReason?: string;
  readonly activeWorkspaceMode?: "workshop" | "electrical" | "simulation";
  readonly usePortal?: boolean;
}

export function HardwareComponentDetailsModal({
  componentId,
  displayLengthUnit = "cm",
  onClose,
  onPrevious,
  onNext,
  hasPrevious = false,
  hasNext = false,
  previousLabel = "Previous component",
  nextLabel = "Next component",
  onAddToRobot,
  addToRobotLabel,
  addToRobotDisabled = false,
  addToRobotDisabledReason,
  onAddToSchematic,
  addToSchematicDisabled = false,
  addToSchematicDisabledReason,
  activeWorkspaceMode = "workshop",
  usePortal = true,
}: HardwareComponentDetailsModalProps) {
  useHardwareRegistryVersion();
  const libraryStatus = useHardwareLibraryStatus();
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const specsSectionRef = useRef<HTMLElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [unitOverride, setUnitOverride] = useState<{
    readonly baseUnit: DisplayLengthUnit;
    readonly currentUnit: DisplayLengthUnit;
  } | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    readonly componentId: string;
    readonly message: string;
  } | null>(null);

  const activeUnit =
    unitOverride && unitOverride.baseUnit === displayLengthUnit
      ? unitOverride.currentUnit
      : displayLengthUnit;

  const module = componentId ? hardwareRegistry.get(componentId) : undefined;
  const remoteMeta = module
    ? libraryStatus.remoteComponentsById[module.id]
    : undefined;

  const viewModel = useMemo(
    () =>
      module
        ? buildHardwareDetailsViewModel(module, activeUnit, remoteMeta)
        : null,
    [module, activeUnit, remoteMeta]
  );

  useEffect(() => {
    if (!componentId) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [componentId, onClose]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [componentId]);

  const activeFeedback =
    actionFeedback && actionFeedback.componentId === componentId
      ? actionFeedback.message
      : null;

  if (!componentId) return null;

  const scrollToSpecs = () => {
    specsSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const resolvedAddToRobotLabel =
    addToRobotLabel ??
    (module?.specs.foundationProfile ? "Use Chassis Preset" : "+ Add to Robot");
  const resolvedAddToSchematicDisabled =
    addToSchematicDisabled || !(viewModel?.supportsAddToSchematic ?? false);
  const resolvedAddToSchematicTitle =
    addToSchematicDisabledReason ??
    (!viewModel?.supportsAddToSchematic
      ? "This component has no electrical schematic profile."
      : undefined);

  const modalContent = (
    <div
      className="hw-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="hw-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="hw-modal-header">
          <div className="hw-modal-title-block">
            <div className="hw-modal-badges">
              {viewModel && (
                <>
                  <span className="ecp-pill">{viewModel.categoryLabel}</span>
                  <span className="ecp-pill ecp-pill-muted">
                    {viewModel.subcategory}
                  </span>
                  <span
                    className={`hw-prov-badge ${viewModel.provenanceBadge.tone}`}
                  >
                    {viewModel.provenanceBadge.label}
                  </span>
                  {viewModel.remoteMeta && (
                    <span className="ecp-pill wcc-pill-remote">
                      Library v{viewModel.remoteMeta.version}
                    </span>
                  )}
                </>
              )}
            </div>
            <h2 id={titleId} className="hw-modal-title">
              {viewModel ? viewModel.name : "Component Not Found"}
            </h2>
            {viewModel && (
              <p className="hw-modal-subtitle">
                ID: <code>{viewModel.id}</code> · {viewModel.description}
              </p>
            )}
          </div>

          <div className="hw-modal-header-actions">
            {(onPrevious || onNext) && (
              <div className="hw-modal-nav-group">
                <button
                  type="button"
                  className="ecp-btn-secondary"
                  disabled={!hasPrevious}
                  onClick={onPrevious}
                  aria-label={previousLabel}
                  title={previousLabel}
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  className="ecp-btn-secondary"
                  disabled={!hasNext}
                  onClick={onNext}
                  aria-label={nextLabel}
                  title={nextLabel}
                >
                  Next →
                </button>
              </div>
            )}
            <button
              ref={closeButtonRef}
              type="button"
              className="hw-modal-close-btn"
              aria-label="Close component details"
              onClick={onClose}
            >
              ✕
            </button>
          </div>
        </header>

        {!module || !viewModel ? (
          <div className="hw-modal-body hw-modal-not-found">
            <p>
              No hardware module matching ID <code>{componentId}</code> is
              currently registered.
            </p>
            <button type="button" className="primary-button" onClick={onClose}>
              Close
            </button>
          </div>
        ) : (
          <div ref={scrollContainerRef} className="hw-modal-body">
            <section
              className="hw-modal-hero"
              aria-label="Interactive 3D component preview"
            >
              <HardwareViewerStage
                module={module}
                dimensionsLabel={viewModel.dimensions.label}
                massLabel={viewModel.massLabel}
                categoryLabel={viewModel.categoryLabel}
              />

              <button
                type="button"
                className="hw-swipe-strip"
                onClick={scrollToSpecs}
              >
                <span>Swipe / scroll down for specifications</span>
                <span aria-hidden="true">↓</span>
              </button>
            </section>

            <section
              ref={specsSectionRef}
              className="hw-modal-specs"
              aria-label="Component specifications"
            >
              <div className="hw-specs-toolbar">
                <div className="section-label" style={{ margin: 0 }}>
                  ENGINEERING KPI SUMMARY
                </div>
                <div
                  className="workshop-filter-chips"
                  role="group"
                  aria-label="Specification dimension units"
                >
                  {LENGTH_UNITS.map((u) => (
                    <button
                      key={u}
                      type="button"
                      aria-pressed={activeUnit === u}
                      className={`workshop-chip ${activeUnit === u ? "active" : ""}`}
                      onClick={() =>
                        setUnitOverride({
                          baseUnit: displayLengthUnit,
                          currentUnit: u,
                        })
                      }
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <div className="hw-kpi-grid">
                <div className="hw-kpi-card">
                  <span className="hw-kpi-label">
                    Dimensions (L × H × W)
                  </span>
                  <strong className="hw-kpi-value">
                    {viewModel.dimensions.label}
                  </strong>
                </div>
                <div className="hw-kpi-card">
                  <span className="hw-kpi-label">Mass</span>
                  <strong className="hw-kpi-value">{viewModel.massLabel}</strong>
                </div>
                <div className="hw-kpi-card">
                  <span className="hw-kpi-label">
                    Voltage (Min / Nom / Max)
                  </span>
                  <strong className="hw-kpi-value">
                    {viewModel.voltageEnvelopeLabel}
                  </strong>
                </div>
                <div className="hw-kpi-card">
                  <span className="hw-kpi-label">
                    Current (Cont / Peak)
                  </span>
                  <strong className="hw-kpi-value">
                    {viewModel.currentEnvelopeLabel}
                  </strong>
                </div>
                <div className="hw-kpi-card">
                  <span className="hw-kpi-label">Provenance</span>
                  <strong
                    className={`hw-kpi-value hw-prov-text-${viewModel.provenanceBadge.tone}`}
                  >
                    {viewModel.provenanceBadge.label}
                  </strong>
                </div>
              </div>

              <div className="hw-spec-sections-grid">
                <div className="hw-spec-panel">
                  <h3 className="hw-spec-panel-title">
                    Mechanical &amp; Mounting
                  </h3>
                  <dl className="hw-spec-dl">
                    {viewModel.mechanicalRows.map((row) => (
                      <div key={row.label} className="hw-spec-row">
                        <dt>{row.label}</dt>
                        <dd>{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div className="hw-spec-panel">
                  <h3 className="hw-spec-panel-title">
                    Electrical Spec &amp; Limits
                  </h3>
                  {viewModel.electricalRows.length === 0 ? (
                    <p className="hw-spec-empty">
                      No dedicated electrical domain specifications (passive
                      mechanical component).
                    </p>
                  ) : (
                    <dl className="hw-spec-dl">
                      {viewModel.electricalRows.map((row) => (
                        <div key={row.label} className="hw-spec-row">
                          <dt>{row.label}</dt>
                          <dd>{row.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              </div>

              <div className="hw-spec-panel">
                <h3 className="hw-spec-panel-title">
                  Interfaces &amp; Pinout ({viewModel.interfaces.length}{" "}
                  interfaces · {viewModel.pins.length} pins)
                </h3>

                {viewModel.interfaces.length > 0 && (
                  <div className="hw-table-scroll">
                    <table className="hw-spec-table">
                      <thead>
                        <tr>
                          <th>Interface</th>
                          <th>Role</th>
                          <th>Voltage</th>
                          <th>Current</th>
                          <th>Signals</th>
                          <th>Rev. Polarity</th>
                          <th>Pins</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewModel.interfaces.map((iface) => (
                          <tr key={iface.interfaceId}>
                            <td>
                              <strong>{iface.name}</strong>
                              {iface.constraints !== "—" && (
                                <div className="hw-table-subnote">
                                  {iface.constraints}
                                </div>
                              )}
                            </td>
                            <td>{iface.role}</td>
                            <td>{iface.voltageRange}</td>
                            <td>{iface.currentRange}</td>
                            <td>{iface.supportedSignals}</td>
                            <td>{iface.reversiblePolarity}</td>
                            <td>{iface.pinCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {viewModel.pins.length > 0 ? (
                  <div className="hw-table-scroll" style={{ marginTop: 10 }}>
                    <table className="hw-spec-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Pin Name</th>
                          <th>Type</th>
                          <th>Role</th>
                          <th>Direction</th>
                          <th>Voltage Range</th>
                          <th>Current Limits</th>
                          <th>Signals / Protocol</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewModel.pins.map((pin) => (
                          <tr key={pin.pinId}>
                            <td>{pin.pinNumber}</td>
                            <td>
                              <strong>{pin.pinName}</strong>
                              {pin.constraints !== "—" && (
                                <div className="hw-table-subnote">
                                  {pin.constraints}
                                </div>
                              )}
                            </td>
                            <td>{pin.pinType}</td>
                            <td>{pin.role}</td>
                            <td>{pin.direction}</td>
                            <td>{pin.voltageRange}</td>
                            <td>{pin.currentLimits}</td>
                            <td>{pin.signalProtocols}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="hw-spec-empty">
                    No electrical pins defined for this component.
                  </p>
                )}

                {viewModel.connectors.length > 0 && (
                  <div className="hw-connector-row">
                    {viewModel.connectors.map((conn) => (
                      <span key={conn.connectorId} className="ecp-pill ecp-pill-muted">
                        Connector: {conn.name} ({conn.connectorType.toUpperCase()}, {conn.pinCount}p, {conn.ratedCurrent})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="hw-spec-panel">
                <h3 className="hw-spec-panel-title">
                  Assumptions, Compatibility Notes &amp; Provenance
                </h3>

                <div className="hw-prov-meta-row">
                  <span>
                    <strong>Method:</strong> {viewModel.provenanceBadge.methodLabel}
                  </span>
                  <span>
                    <strong>Source:</strong>{" "}
                    {viewModel.provenanceBadge.safeUrl ? (
                      <a
                        className="ecp-datasheet-link"
                        href={viewModel.provenanceBadge.safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {viewModel.provenanceBadge.sourceLabel} ↗
                      </a>
                    ) : (
                      viewModel.provenanceBadge.sourceLabel
                    )}
                  </span>
                </div>

                {viewModel.provenanceBadge.notes && (
                  <p className="hw-prov-notes">
                    {viewModel.provenanceBadge.notes}
                  </p>
                )}

                {viewModel.assumptions.length > 0 && (
                  <div className="hw-notes-block">
                    <div className="hw-notes-heading">Engineering Assumptions</div>
                    <ul>
                      {viewModel.assumptions.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {viewModel.compatibilityNotes.length > 0 && (
                  <div className="hw-notes-block">
                    <div className="hw-notes-heading">Compatibility &amp; Constraints</div>
                    <ul>
                      {viewModel.compatibilityNotes.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {viewModel.unknownFields.length > 0 && (
                  <div className="ecp-unspecified" style={{ marginTop: 8 }}>
                    <strong>Unknown / Unverified Fields:</strong>{" "}
                    {viewModel.unknownFields.join(", ")}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {module && viewModel && (
          <footer className="hw-modal-footer">
            <div className="hw-modal-footer-status">
              {activeFeedback ? (
                <span role="status" className="hw-footer-feedback">
                  {activeFeedback}
                </span>
              ) : (
                <span className="hw-footer-hint">
                  Mode:{" "}
                  {activeWorkspaceMode === "electrical"
                    ? "Electrical Schematic"
                    : "3D Robot Workshop"}
                </span>
              )}
            </div>
            <div className="hw-modal-footer-actions">
              {onAddToRobot && (
                <button
                  type="button"
                  className={
                    activeWorkspaceMode === "electrical"
                      ? "secondary-button"
                      : "primary-button"
                  }
                  disabled={addToRobotDisabled}
                  title={addToRobotDisabledReason}
                  onClick={() => {
                    onAddToRobot(module.id);
                    setActionFeedback({
                      componentId: module.id,
                      message: module.specs.foundationProfile
                        ? `Selected chassis preset "${module.name}".`
                        : `Added "${module.name}" to robot.`,
                    });
                  }}
                >
                  {resolvedAddToRobotLabel}
                </button>
              )}
              {onAddToSchematic && (
                <button
                  type="button"
                  className={
                    activeWorkspaceMode === "electrical"
                      ? "primary-button"
                      : "secondary-button"
                  }
                  disabled={resolvedAddToSchematicDisabled}
                  title={resolvedAddToSchematicTitle}
                  onClick={() => {
                    onAddToSchematic(module.id);
                    setActionFeedback({
                      componentId: module.id,
                      message: `Added "${module.name}" to electrical schematic.`,
                    });
                  }}
                >
                  + Add to Schematic
                </button>
              )}
              <button
                type="button"
                className="top-button"
                onClick={onClose}
              >
                Close
              </button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );

  if (usePortal && typeof document !== "undefined") {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
