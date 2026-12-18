import { useState } from "react";
import {
  HARDWARE_CATEGORY_LABELS,
  type HardwareComponentModule,
  type RemoteComponentMetadata,
} from "../../hardware";
import {
  getCategoryIcon,
  getModuleSpecStrip,
  handleCatalogueCardDetailsClick,
} from "./workshopHardwareFilters";

export interface WorkshopCatalogueCardProps {
  readonly module: HardwareComponentModule;
  readonly selected?: boolean;
  readonly installedCount?: number;
  readonly remoteMeta?: RemoteComponentMetadata;
  readonly actionLabel?: string;
  readonly actionDisabled?: boolean;
  readonly actionTitle?: string;
  readonly mountStatusText?: string;
  readonly onSelect?: () => void;
  readonly onQuickAdd?: () => void;
  readonly onViewDetails?: () => void;
}

export function WorkshopCatalogueCard({
  module: mod,
  selected = false,
  installedCount = 0,
  remoteMeta,
  actionLabel = "+ Add",
  actionDisabled = false,
  actionTitle,
  mountStatusText,
  onSelect,
  onQuickAdd,
  onViewDetails,
}: WorkshopCatalogueCardProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { specs } = mod;
  const specCells = getModuleSpecStrip(mod);
  const pinCount =
    specs.electricalCatalogueProfile?.electricalSpecTemplate.pins.length ?? 0;

  return (
    <article
      className={`ecp-card wcc-card ${selected ? "selected" : ""}`}
      data-component-id={mod.id}
    >
      <div
        role={onSelect ? "button" : undefined}
        tabIndex={onSelect ? 0 : undefined}
        aria-pressed={onSelect ? selected : undefined}
        className="wcc-select-region"
        onClick={onSelect}
        onKeyDown={
          onSelect
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect();
                }
              }
            : undefined
        }
      >
        <header className="ecp-card-header">
          <div className="ecp-card-title-row">
            <span
              className="wcc-icon"
              style={{ borderColor: specs.color }}
              aria-hidden="true"
            >
              {getCategoryIcon(mod.category)}
            </span>
            <h4 className="ecp-card-name" title={mod.name}>
              {mod.name}
            </h4>
            {installedCount > 0 && (
              <span className="workshop-installed-pill">×{installedCount}</span>
            )}
          </div>
          <div className="ecp-card-badges">
            <span className="ecp-pill">
              {HARDWARE_CATEGORY_LABELS[mod.category]}
            </span>
            <span
              className={`ecp-pill ${remoteMeta ? "wcc-pill-remote" : "ecp-pill-muted"}`}
            >
              {remoteMeta ? `Library v${remoteMeta.version}` : "Built-in"}
            </span>
            {pinCount > 0 && (
              <span className="ecp-pill ecp-pill-muted">{pinCount} pins</span>
            )}
          </div>
        </header>

        <dl className="ecp-spec-grid">
          {specCells.map((cell) => (
            <div className="ecp-spec-cell" key={cell.label}>
              <dt>{cell.label}</dt>
              <dd title={cell.value}>{cell.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {mountStatusText && (
        <div className="wcc-mount-hint" title={mountStatusText}>
          {mountStatusText}
        </div>
      )}

      <div className="ecp-card-actions">
        {onQuickAdd && (
          <button
            type="button"
            className="ecp-btn-install"
            disabled={actionDisabled}
            title={actionTitle}
            onClick={(e) => {
              e.stopPropagation();
              onQuickAdd();
            }}
          >
            {actionLabel}
          </button>
        )}
        <button
          type="button"
          className="ecp-btn-details"
          aria-expanded={onViewDetails ? undefined : detailsOpen}
          title={`View details for ${mod.name}`}
          onClick={(e) =>
            handleCatalogueCardDetailsClick(e, onViewDetails, () =>
              setDetailsOpen((prev) => !prev)
            )
          }
        >
          {onViewDetails ? "Details" : detailsOpen ? "Hide" : "Details"}
        </button>
      </div>

      {detailsOpen && (
        <div className="ecp-card-details">
          <p className="ecp-card-desc">{mod.description}</p>
          <div className="ecp-details-meta">
            <span>ID: {mod.id}</span>
            <span>Subcategory: {mod.subcategory}</span>
            <span>
              Dims: {(specs.dimensions.length * 1000).toFixed(0)}×
              {(specs.dimensions.width * 1000).toFixed(0)}×
              {(specs.dimensions.height * 1000).toFixed(0)} mm
            </span>
          </div>
          {specs.provenance && (
            <div className="ecp-details-meta">
              <span>Provenance: {specs.provenance.method}</span>
              {"verified" in specs.provenance && (
                <span>
                  {specs.provenance.verified ? "Verified" : "Unverified estimate"}
                </span>
              )}
            </div>
          )}
          {remoteMeta && remoteMeta.unsupportedCapabilities.length > 0 && (
            <div className="hwlib-capability-warning" role="note">
              {remoteMeta.unsupportedCapabilities.join(" ")}
            </div>
          )}
          {specs.datasheetUrl && (
            <a
              className="ecp-datasheet-link"
              href={specs.datasheetUrl}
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
}
