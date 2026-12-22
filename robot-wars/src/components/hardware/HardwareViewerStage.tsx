import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ErrorInfo,
  type ReactNode,
  type RefObject,
} from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Grid, OrbitControls } from "@react-three/drei";
import type { HardwareComponentModule } from "../../hardware";
import {
  computeHardwareViewerFraming,
  getPresetCameraPosition,
  type HardwareViewerFraming,
  type HardwareViewerPreset,
} from "./hardwareDetailsModel";

type OrbitControlsHandle = ComponentRef<typeof OrbitControls>;

interface ViewerErrorBoundaryProps {
  readonly componentId: string;
  readonly fallback: ReactNode;
  readonly children: ReactNode;
}

interface ViewerErrorBoundaryState {
  readonly hasError: boolean;
}

class ViewerErrorBoundary extends Component<
  ViewerErrorBoundaryProps,
  ViewerErrorBoundaryState
> {
  state: ViewerErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ViewerErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn("Hardware 3D preview failed to render:", error, info);
  }

  componentDidUpdate(prevProps: ViewerErrorBoundaryProps): void {
    if (prevProps.componentId !== this.props.componentId && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface CameraPresetRequest {
  readonly preset: HardwareViewerPreset;
  readonly key: number;
}

interface CameraZoomRequest {
  readonly factor: number;
  readonly key: number;
}

function CameraRigController({
  componentId,
  framing,
  controlsRef,
  presetRequest,
  zoomRequest,
}: {
  readonly componentId: string;
  readonly framing: HardwareViewerFraming;
  readonly controlsRef: RefObject<OrbitControlsHandle | null>;
  readonly presetRequest: CameraPresetRequest;
  readonly zoomRequest: CameraZoomRequest;
}) {
  const { camera } = useThree();

  useEffect(() => {
    const pos = getPresetCameraPosition(
      presetRequest.preset,
      framing.defaultDistance
    );
    camera.position.set(pos[0], pos[1], pos[2]);
    const controls = controlsRef.current;
    if (controls) {
      controls.target.set(0, 0, 0);
      controls.update();
    } else {
      camera.lookAt(0, 0, 0);
    }
  }, [
    componentId,
    presetRequest.key,
    presetRequest.preset,
    framing.defaultDistance,
    camera,
    controlsRef,
  ]);

  useEffect(() => {
    if (zoomRequest.key === 0) return;
    const controls = controlsRef.current;
    const target = controls ? controls.target : null;
    const offset = camera.position.clone();
    if (target) {
      offset.sub(target);
    }
    const currentDist = Math.max(1e-4, offset.length());
    const nextDist = Math.max(
      framing.minDistance,
      Math.min(framing.maxDistance, currentDist * zoomRequest.factor)
    );
    offset.setLength(nextDist);
    if (target) {
      camera.position.copy(target).add(offset);
      controls?.update();
    } else {
      camera.position.copy(offset);
    }
  }, [
    zoomRequest.key,
    zoomRequest.factor,
    framing.minDistance,
    framing.maxDistance,
    camera,
    controlsRef,
  ]);

  return null;
}

export interface HardwareViewerStageProps {
  readonly module: HardwareComponentModule;
  readonly dimensionsLabel: string;
  readonly massLabel: string;
  readonly categoryLabel: string;
}

export function HardwareViewerStage({
  module,
  dimensionsLabel,
  massLabel,
  categoryLabel,
}: HardwareViewerStageProps) {
  const { specs } = module;
  const framing = useMemo(
    () =>
      computeHardwareViewerFraming(
        module.viewerDimensions ?? specs.dimensions,
        40
      ),
    [module.viewerDimensions, specs.dimensions]
  );

  const sizeTuple = useMemo<[number, number, number]>(
    () => [
      specs.dimensions.length,
      specs.dimensions.height,
      specs.dimensions.width,
    ],
    [specs.dimensions.length, specs.dimensions.height, specs.dimensions.width]
  );

  const initialCameraPos = useMemo(
    () => getPresetCameraPosition("iso", framing.defaultDistance),
    [framing.defaultDistance]
  );

  const controlsRef = useRef<OrbitControlsHandle | null>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const activeComponentIdRef = useRef(module.id);
  useEffect(() => {
    activeComponentIdRef.current = module.id;
  }, [module.id]);

  const [autoRotate, setAutoRotate] = useState(true);
  const [presetState, setPresetState] = useState<{
    readonly componentId: string;
    readonly preset: HardwareViewerPreset;
    readonly key: number;
  }>({
    componentId: module.id,
    preset: "iso",
    key: 0,
  });
  const [zoomRequest, setZoomRequest] = useState<CameraZoomRequest>({
    factor: 1,
    key: 0,
  });
  const [modifierZoomEnabled, setModifierZoomEnabled] = useState(false);
  const [contextLostComponentId, setContextLostComponentId] = useState<
    string | null
  >(null);

  const activePreset =
    presetState.componentId === module.id ? presetState.preset : "iso";
  const presetRequest: CameraPresetRequest = useMemo(
    () => ({
      preset: activePreset,
      key: presetState.componentId === module.id ? presetState.key : 0,
    }),
    [activePreset, presetState.componentId, presetState.key, module.id]
  );
  const contextLost = contextLostComponentId === module.id;

  const handleContextLost = useCallback((event: Event) => {
    event.preventDefault();
    setContextLostComponentId(activeComponentIdRef.current);
  }, []);

  const handleContextRestored = useCallback(() => {
    setContextLostComponentId(null);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        setModifierZoomEnabled(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey) {
        setModifierZoomEnabled(false);
      }
    };
    const onBlur = () => setModifierZoomEnabled(false);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useEffect(() => {
    return () => {
      const el = canvasElRef.current;
      if (el) {
        el.removeEventListener("webglcontextlost", handleContextLost);
        el.removeEventListener("webglcontextrestored", handleContextRestored);
        canvasElRef.current = null;
      }
    };
  }, [handleContextLost, handleContextRestored]);

  const applyPreset = (preset: HardwareViewerPreset) => {
    setPresetState((prev) => ({
      componentId: module.id,
      preset,
      key: prev.key + 1,
    }));
  };

  const applyZoom = (factor: number) => {
    setZoomRequest((prev) => ({ factor, key: prev.key + 1 }));
  };

  const fallbackCard = (
    <div className="hw-viewer-fallback" role="status">
      <div
        className="hw-viewer-fallback-swatch"
        style={{ backgroundColor: specs.color }}
        aria-hidden="true"
      />
      <strong>{module.name}</strong>
      <p>
        {contextLost
          ? "3D WebGL context was lost. Displaying hardware dimensions and metadata."
          : "3D preview unavailable for this component. Displaying engineering metadata."}
      </p>
      <div className="hw-viewer-fallback-meta">
        <span>{categoryLabel}</span>
        <span>{dimensionsLabel}</span>
        <span>{massLabel}</span>
      </div>
    </div>
  );

  const keyLightPos: [number, number, number] = [
    framing.defaultDistance * 2.1,
    framing.defaultDistance * 2.7,
    framing.defaultDistance * 1.9,
  ];
  const rimLightPos: [number, number, number] = [
    -framing.defaultDistance * 2.0,
    framing.defaultDistance * 1.4,
    -framing.defaultDistance * 2.1,
  ];

  return (
    <div className="hw-viewer-stage">
      <div className="hw-viewer-canvas-wrap">
        {contextLost ? (
          fallbackCard
        ) : (
          <ViewerErrorBoundary componentId={module.id} fallback={fallbackCard}>
            <Canvas
              shadows
              dpr={[1, 2]}
              camera={{
                near: framing.near,
                far: framing.far,
                fov: framing.fov,
                position: initialCameraPos,
              }}
              gl={{ antialias: true, powerPreference: "high-performance" }}
              onCreated={({ gl }) => {
                const el = gl.domElement;
                if (canvasElRef.current && canvasElRef.current !== el) {
                  canvasElRef.current.removeEventListener(
                    "webglcontextlost",
                    handleContextLost
                  );
                  canvasElRef.current.removeEventListener(
                    "webglcontextrestored",
                    handleContextRestored
                  );
                }
                canvasElRef.current = el;
                el.addEventListener("webglcontextlost", handleContextLost);
                el.addEventListener("webglcontextrestored", handleContextRestored);
              }}
            >
              <color attach="background" args={["#0b111a"]} />
              <ambientLight intensity={0.8} />
              <hemisphereLight args={["#e2e8f0", "#1e293b", 0.65]} />
              <directionalLight
                position={keyLightPos}
                intensity={1.6}
                castShadow
              />
              <directionalLight
                position={rimLightPos}
                intensity={0.9}
                color="#93c5fd"
              />

              <Grid
                position={[0, framing.floorY, 0]}
                args={[framing.gridSize, framing.gridSize]}
                cellSize={framing.cellSize}
                cellThickness={0.55}
                cellColor="#2b3748"
                sectionSize={framing.sectionSize}
                sectionThickness={1}
                sectionColor="#4c607a"
                fadeDistance={framing.gridSize * 1.25}
                fadeStrength={0.9}
              />

              <group key={module.id}>
                <module.Graphics
                  size={sizeTuple}
                  color={specs.color}
                  preview={false}
                  selected={false}
                  specs={specs}
                />
              </group>

              <CameraRigController
                componentId={module.id}
                framing={framing}
                controlsRef={controlsRef}
                presetRequest={presetRequest}
                zoomRequest={zoomRequest}
              />

              <OrbitControls
                ref={controlsRef}
                makeDefault
                enableDamping
                dampingFactor={0.08}
                enableZoom={modifierZoomEnabled}
                enablePan={false}
                autoRotate={autoRotate}
                autoRotateSpeed={2.2}
                minDistance={framing.minDistance}
                maxDistance={framing.maxDistance}
                minPolarAngle={0.08}
                maxPolarAngle={Math.PI - 0.08}
                zoomSpeed={0.85}
              />
            </Canvas>
          </ViewerErrorBoundary>
        )}

        <div className="hw-viewer-hint" aria-hidden="true">
          Drag to orbit · Ctrl/⌘ + wheel or +/− to zoom
        </div>
      </div>

      <div
        className="hw-viewer-toolbar"
        role="toolbar"
        aria-label="3D viewer controls"
      >
        <div className="hw-viewer-toolbar-group">
          <button
            type="button"
            aria-pressed={autoRotate}
            className={`hw-viewer-btn ${autoRotate ? "active" : ""}`}
            onClick={() => setAutoRotate((prev) => !prev)}
          >
            {autoRotate ? "Auto-Rotate: On" : "Auto-Rotate: Off"}
          </button>
        </div>

        <div className="hw-viewer-toolbar-group" aria-label="Camera angle presets">
          {(["iso", "front", "side", "top"] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={activePreset === preset}
              className={`hw-viewer-btn ${activePreset === preset ? "active" : ""}`}
              onClick={() => applyPreset(preset)}
            >
              {preset.charAt(0).toUpperCase() + preset.slice(1)}
            </button>
          ))}
        </div>

        <div className="hw-viewer-toolbar-group" aria-label="Zoom controls">
          <button
            type="button"
            className="hw-viewer-btn"
            aria-label="Zoom in"
            onClick={() => applyZoom(0.78)}
          >
            +
          </button>
          <button
            type="button"
            className="hw-viewer-btn"
            aria-label="Zoom out"
            onClick={() => applyZoom(1.28)}
          >
            −
          </button>
        </div>
      </div>
    </div>
  );
}
