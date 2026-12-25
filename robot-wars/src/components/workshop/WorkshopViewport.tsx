import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import type { MountCandidate } from "../../features/robot-builder/logic/mounting";
import {
  evaluateLiveComponentPlacement,
  isScalableComponent,
  resolveComponentPlacementProfile,
} from "../../features/robot-builder/logic/componentPlacement3D";
import {
  getAssemblyFocusFrame,
  getComponentFocusFrame,
  getPresetCameraFocusFrame,
  type CameraFocusFrame,
  type CameraFocusRequest,
  type CameraViewPreset,
} from "../../features/robot-builder/logic/viewportFocus";
import type {
  FoundationConfig,
  MoveAxisConstraint,
  RobotConnection,
  RobotPart,
  TransformMode,
} from "../../features/robot-builder/types/robot.types";
import type { ElectricalConnection } from "../../features/electrical/types/electrical.types";
import type { WireDisplayMode } from "../../features/electrical/logic/wireRouting";
import RobotScene from "../viewport/RobotScene";

export interface WorkshopViewportProps {
  readonly parts: RobotPart[];
  readonly connections?: RobotConnection[];
  readonly electricalConnections?: readonly ElectricalConnection[];
  readonly selectedElectricalConnectionId?: string | null;
  readonly selectedElectricalPinId?: string | null;
  readonly wireDisplayMode?: WireDisplayMode;
  readonly onSetWireDisplayMode?: (mode: WireDisplayMode) => void;
  readonly onSelectElectricalConnection?: (connectionId: string | null) => void;
  readonly visibleParts: RobotPart[];
  readonly foundation: FoundationConfig | null;
  readonly selectedId: string | null;
  readonly selectedPart: RobotPart | null;
  readonly focusableSelectedPart: RobotPart | null;
  readonly selectedPartIsHidden: boolean;
  readonly transformMode: TransformMode;
  readonly moveAxis?: MoveAxisConstraint;
  readonly placementSnapEnabled?: boolean;
  readonly mountCandidate: MountCandidate | null;
  readonly cameraFocusRequest: CameraFocusRequest;
  readonly onSetSelectedId: (id: string | null) => void;
  readonly onSetMountCandidate: (candidate: MountCandidate | null) => void;
  readonly onMountWheelToMotor: (motorId: string, wheelId: string) => void;
  readonly onRequestCameraFocus: (frame: CameraFocusFrame | null) => void;
  readonly onSetTransformMode: (mode: TransformMode) => void;
  readonly onSetMoveAxis?: (axis: MoveAxisConstraint) => void;
  readonly onTogglePlacementSnap?: () => void;
  readonly onResetTransform?: (id: string) => void;
  readonly onStartNewBuild: () => void;
}

const RAD_TO_DEG = 180 / Math.PI;

export function WorkshopViewport({
  parts,
  connections = [],
  electricalConnections = [],
  selectedElectricalConnectionId = null,
  selectedElectricalPinId = null,
  wireDisplayMode = "realistic",
  onSetWireDisplayMode,
  onSelectElectricalConnection,
  visibleParts,
  foundation,
  selectedId,
  selectedPart,
  focusableSelectedPart,
  selectedPartIsHidden,
  transformMode,
  moveAxis = "free",
  placementSnapEnabled = true,
  mountCandidate,
  cameraFocusRequest,
  onSetSelectedId,
  onSetMountCandidate,
  onMountWheelToMotor,
  onRequestCameraFocus,
  onSetTransformMode,
  onSetMoveAxis,
  onTogglePlacementSnap,
  onResetTransform,
  onStartNewBuild,
}: WorkshopViewportProps) {
  const suppressMissUntilRef = useRef(0);
  const [isManipulating, setIsManipulating] = useState(false);
  const [isHoveringControl, setIsHoveringControl] = useState(false);
  const [showOpenPins, setShowOpenPins] = useState(true);
  const [activeSurfaceId, setActiveSurfaceId] = useState<string | undefined>();
  const [blockedNotice, setBlockedNotice] = useState<{
    partId: string | null;
    reason: string;
  } | null>(null);
  const blockedReason =
    blockedNotice && blockedNotice.partId === selectedId
      ? blockedNotice.reason
      : null;

  useEffect(() => {
    if (!mountCandidate) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onSetMountCandidate(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mountCandidate, onSetMountCandidate]);

  const componentLiveEval = useMemo(() => {
    if (!selectedPart) return null;
    const profile = resolveComponentPlacementProfile(selectedPart, connections);
    if (!profile.isMovable) return null;
    return evaluateLiveComponentPlacement({
      part: selectedPart,
      parts,
      connections,
      foundation,
      activeSurfaceId,
    });
  }, [selectedPart, parts, connections, foundation, activeSurfaceId]);

  const activeModeLabel = (() => {
    if (transformMode === "select") return "Select Only";
    if (transformMode === "rotate") {
      return `Rotate Rings${placementSnapEnabled ? " (15° Snap)" : " (Smooth)"}`;
    }
    if (transformMode === "scale") return "Scale";
    if (moveAxis === "x") return "Move X-Axis";
    if (moveAxis === "y") return "Move Y-Axis";
    if (moveAxis === "z") return "Move Z-Axis";
    return `Free Drag${placementSnapEnabled ? " (Snap ON)" : " (Free)"}`;
  })();

  const activeInstructionHint = (() => {
    if (transformMode === "translate" && moveAxis === "free") {
      return "Click & drag any component across chassis surfaces · Esc to cancel";
    }
    if (transformMode === "translate") {
      return `Drag component along ${moveAxis.toUpperCase()} axis · Esc to cancel`;
    }
    if (transformMode === "rotate") {
      return "Drag X (Red), Y (Green), or Z (Blue) rings around selected component · Esc to cancel";
    }
    if (transformMode === "scale") {
      return "Drag scale handles to resize structural component";
    }
    return "Click any component to inspect · Switch to Free Drag to position parts";
  })();

  const canResetSelected = Boolean(
    selectedPart &&
      resolveComponentPlacementProfile(selectedPart, connections).isMovable &&
      onResetTransform
  );
  const canScaleSelected = Boolean(isScalableComponent(selectedPart));

  return (
    <main
      className="viewport"
      style={{
        cursor: isManipulating
          ? "grabbing"
          : isHoveringControl
            ? "grab"
            : undefined,
      }}
    >
      <Canvas
        shadows
        camera={{ position: [4.5, 4.2, 6], fov: 44 }}
        gl={{ antialias: true }}
        onPointerMissed={() => {
          if (performance.now() < suppressMissUntilRef.current) return;
          onSetSelectedId(null);
        }}
      >
        <color attach="background" args={["#10151d"]} />

        <RobotScene
          parts={parts}
          foundation={foundation}
          electricalConnections={electricalConnections}
          selectedElectricalConnectionId={selectedElectricalConnectionId}
          selectedElectricalPinId={selectedElectricalPinId}
          wireDisplayMode={wireDisplayMode}
          showOpenPins={showOpenPins}
          onSelectElectricalConnection={onSelectElectricalConnection}
          selectedId={selectedId}
          setSelectedId={onSetSelectedId}
          transformMode={transformMode}
          moveAxis={moveAxis}
          snapEnabled={placementSnapEnabled}
          mountCandidate={mountCandidate}
          onMountCandidateChange={onSetMountCandidate}
          onInteractionFinished={() => {
            suppressMissUntilRef.current = performance.now() + 180;
          }}
          onManipulationActiveChange={setIsManipulating}
          onHoverInteractiveChange={setIsHoveringControl}
          onActiveSurfaceChange={setActiveSurfaceId}
          liveEvaluation={componentLiveEval}
          onPlacementBlocked={(reason) =>
            setBlockedNotice(
              reason ? { partId: selectedId, reason } : null
            )
          }
          cameraFocusRequest={cameraFocusRequest}
        />
      </Canvas>

      {/* VIEWPORT OVERLAY */}
      <div className="viewport-overlay viewport-top-left">
        <div className="overlay-title">
          3D WORKSPACE · <span className="viewport-mode-pill">{activeModeLabel}</span>
        </div>

        <div className="overlay-subtitle">{activeInstructionHint}</div>

        {selectedPart && componentLiveEval && (
          <div
            className={`viewport-placement-feedback status-${componentLiveEval.status}`}
            role="status"
          >
            <div className="placement-feedback-header">
              <span className="placement-status-badge">
                {componentLiveEval.status === "valid"
                  ? "VALID"
                  : componentLiveEval.status === "warning"
                    ? "WARNING"
                    : "INVALID"}
              </span>
              <span
                className={`placement-attachment-badge state-${componentLiveEval.attachmentState}`}
              >
                {componentLiveEval.attachmentState === "mounted"
                  ? "MOUNTED"
                  : componentLiveEval.attachmentState === "floating"
                    ? "FLOATING"
                    : "UNATTACHED"}
              </span>
              <span className="placement-coords">
                {selectedPart.name}: X {selectedPart.position[0].toFixed(2)}m · Y{" "}
                {selectedPart.position[1].toFixed(2)}m · Z{" "}
                {selectedPart.position[2].toFixed(2)}m | Rot{" "}
                {Math.round((selectedPart.rotation?.[0] ?? 0) * RAD_TO_DEG)}°,{" "}
                {Math.round((selectedPart.rotation?.[1] ?? 0) * RAD_TO_DEG)}°,{" "}
                {Math.round((selectedPart.rotation?.[2] ?? 0) * RAD_TO_DEG)}°
              </span>
            </div>
            <div className="placement-feedback-reason">{componentLiveEval.summary}</div>
          </div>
        )}

        {blockedReason && (
          <div className="placement-hard-block" role="alert">
            <span>Drop blocked (hard constraint): {blockedReason}</span>
            <button
              type="button"
              className="placement-hard-block-dismiss"
              onClick={() => setBlockedNotice(null)}
              aria-label="Dismiss placement notice"
            >
              ×
            </button>
          </div>
        )}
      </div>

      <div className="viewport-overlay viewport-bottom">
        <span>Orbit: Left Drag (Background)</span>
        <span>Zoom: Scroll</span>
        <span>Pan: Right Drag</span>
      </div>

      <div className="viewport-focus">
        <div className="viewport-focus-actions">
          <button
            type="button"
            onClick={() =>
              onRequestCameraFocus(getAssemblyFocusFrame(visibleParts))
            }
            disabled={!foundation || visibleParts.length === 0}
            title="Center and frame the visible robot"
          >
            Focus Robot
          </button>
          <button
            type="button"
            onClick={() => {
              if (focusableSelectedPart) {
                onRequestCameraFocus(
                  getComponentFocusFrame(focusableSelectedPart)
                );
              }
            }}
            disabled={!focusableSelectedPart}
            title={
              selectedPartIsHidden
                ? "Show this component in the Assembly tree before focusing"
                : selectedPart
                  ? "Center and frame the selected component"
                  : "Select a component before focusing"
            }
          >
            Focus Component
          </button>
          {(
            [
              { id: "iso", label: "Iso" },
              { id: "top", label: "Top" },
              { id: "bottom", label: "Bottom" },
              { id: "front", label: "Front" },
              { id: "rear", label: "Rear" },
              { id: "side", label: "Side" },
            ] as readonly { id: CameraViewPreset; label: string }[]
          ).map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={!foundation || visibleParts.length === 0}
              onClick={() =>
                onRequestCameraFocus(
                  getPresetCameraFocusFrame(visibleParts, preset.id)
                )
              }
              title={`Switch camera to ${preset.label} view`}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {selectedPartIsHidden && selectedPart && (
          <div className="viewport-focus-note" role="status">
            {selectedPart.name} is hidden. Show it in the Assembly tree before focusing.
          </div>
        )}
        {foundation &&
          visibleParts.length === 0 &&
          !selectedPartIsHidden && (
            <div className="viewport-focus-note" role="status">
              Show a component to focus the robot.
            </div>
          )}
      </div>

      <div
        className="view-controls workshop-gizmo-bar"
        role="group"
        aria-label="Movement and placement toolbar"
      >
        <button
          type="button"
          aria-pressed={transformMode === "select"}
          className={transformMode === "select" ? "tool-active" : ""}
          onClick={() => onSetTransformMode("select")}
          title="Select tool: click to inspect parts without moving them"
        >
          Select
        </button>
        <button
          type="button"
          aria-pressed={transformMode === "translate" && moveAxis === "free"}
          className={
            transformMode === "translate" && moveAxis === "free"
              ? "tool-active"
              : ""
          }
          onClick={() => {
            onSetTransformMode("translate");
            onSetMoveAxis?.("free");
          }}
          title="Free Drag: click and drag any component directly onto chassis top, bottom, or side surfaces"
        >
          Free Drag
        </button>
        {(["x", "y", "z"] as const).map((axis) => {
          const isActive = transformMode === "translate" && moveAxis === axis;
          return (
            <button
              key={axis}
              type="button"
              aria-pressed={isActive}
              className={`axis-tool axis-${axis} ${isActive ? "tool-active" : ""}`}
              onClick={() => {
                onSetTransformMode("translate");
                onSetMoveAxis?.(axis);
              }}
              title={`Constrain movement strictly along ${axis.toUpperCase()} axis`}
            >
              {axis.toUpperCase()}
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={transformMode === "rotate"}
          className={transformMode === "rotate" ? "tool-active" : ""}
          onClick={() => onSetTransformMode("rotate")}
          title="Rotate tool: drag Red (X), Green (Y), or Blue (Z) rings around the selected component"
        >
          Rotate
        </button>
        <button
          type="button"
          disabled={!canScaleSelected}
          aria-pressed={transformMode === "scale" && canScaleSelected}
          className={
            transformMode === "scale" && canScaleSelected ? "tool-active" : ""
          }
          onClick={() => onSetTransformMode("scale")}
          title={
            canScaleSelected
              ? "Scale resizable structural parts"
              : "Fixed-specification catalogue components and primary plates cannot be resized"
          }
        >
          Scale
        </button>
        <button
          type="button"
          aria-pressed={placementSnapEnabled}
          className={placementSnapEnabled ? "tool-snap-active" : ""}
          onClick={() => onTogglePlacementSnap?.()}
          title="Toggle magnetic snapping to chassis mounting points, 5 cm grid, and 15° angles"
        >
          Snap: {placementSnapEnabled ? "ON" : "OFF"}
        </button>
        <button
          type="button"
          disabled={!canResetSelected}
          onClick={() => {
            if (selectedPart && onResetTransform) {
              onResetTransform(selectedPart.id);
            }
          }}
          title={
            canResetSelected
              ? `Reset ${selectedPart?.name} position and rotation`
              : "Select a component to reset its transform"
          }
        >
          Reset Transform
        </button>
        {onSetWireDisplayMode && (
          <div
            role="group"
            aria-label="3D wire display mode"
            style={{ display: "inline-flex", gap: 2, marginLeft: 6 }}
          >
            {(
              [
                { id: "realistic", label: "Wires: Real" },
                { id: "diagnostic", label: "Diag" },
                { id: "hidden", label: "Off" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={wireDisplayMode === opt.id}
                className={wireDisplayMode === opt.id ? "tool-active" : ""}
                onClick={() => onSetWireDisplayMode(opt.id)}
                title={`3D wire display: ${opt.id}`}
              >
                {opt.label}
              </button>
            ))}
            {wireDisplayMode === "diagnostic" && (
              <button
                type="button"
                aria-pressed={showOpenPins}
                className={showOpenPins ? "tool-active" : ""}
                onClick={() => setShowOpenPins((prev) => !prev)}
                title="Show or hide unconnected pin hint dots in diagnostic mode"
              >
                Open Pins
              </button>
            )}
          </div>
        )}
      </div>

      {!foundation && (
        <div className="foundation-start">
          <span className="foundation-start-icon" aria-hidden="true">▣</span>
          <h2>Start a new robot</h2>
          <p>Step 1 begins with choosing and configuring your foundation.</p>
          <button type="button" onClick={onStartNewBuild}>Start Foundation Build</button>
        </div>
      )}

      {mountCandidate && (
        <div
          className="mount-confirmation"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm wheel attachment"
        >
          <div>Mount this wheel to the motor?</div>
          <div className="mount-actions">
            <button
              type="button"
              onClick={() => {
                onMountWheelToMotor(
                  mountCandidate.motorId,
                  mountCandidate.wheelId
                );
                onSetMountCandidate(null);
              }}
            >
              Mount
            </button>
            <button
              type="button"
              className="mount-cancel"
              onClick={() => onSetMountCandidate(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
