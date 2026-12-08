import { Component, type ReactNode } from "react";
import { Grid, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type {
  ComponentEnvelopeGeometry,
  MountingHoleSpec,
} from "../../contracts";
import { useBuilderStore } from "../../state";

class StagePreviewErrorBoundary extends Component<
  { readonly children: ReactNode },
  { readonly hasError: boolean }
> {
  constructor(props: { readonly children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="viewport-fallback">
          <strong>3D Preview unavailable in this browser context.</strong>
          <p>
            Three.js / React Three Fiber canvas is configured and active when WebGL
            is available.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

function PreviewEnvelopeMesh({
  geometry,
  color,
  mountingHoles,
  envelopeHeight,
}: {
  readonly geometry: ComponentEnvelopeGeometry;
  readonly color: string;
  readonly mountingHoles: readonly MountingHoleSpec[];
  readonly envelopeHeight: number;
}) {
  return (
    <group>
      {geometry.shape === "cylinder" ? (
        <mesh
          position={[0, geometry.radius, 0]}
          rotation={
            geometry.axis === "x"
              ? [0, 0, Math.PI / 2]
              : geometry.axis === "z"
                ? [Math.PI / 2, 0, 0]
                : [0, 0, 0]
          }
          castShadow
        >
          <cylinderGeometry
            args={[geometry.radius, geometry.radius, geometry.length, 28]}
          />
          <meshStandardMaterial color={color} roughness={0.5} metalness={0.25} />
        </mesh>
      ) : (
        <mesh position={[0, geometry.height / 2, 0]} castShadow>
          <boxGeometry
            args={[geometry.length, geometry.height, geometry.width]}
          />
          <meshStandardMaterial color={color} roughness={0.55} metalness={0.2} />
        </mesh>
      )}

      {mountingHoles.map((hole) => (
        <mesh
          key={hole.holeId}
          position={[
            hole.positionM[0],
            envelopeHeight + 0.0005,
            hole.positionM[1],
          ]}
        >
          <cylinderGeometry
            args={[
              Math.max(0.0008, hole.diameterM / 2),
              Math.max(0.0008, hole.diameterM / 2),
              0.0015,
              16,
            ]}
          />
          <meshStandardMaterial color="#f59e0b" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

export function StagePreview3D() {
  const project = useBuilderStore((s) => s.project);
  const { dimensions, geometry, mountingHoles } = project.specifications;

  return (
    <section className="viewport-panel" aria-label="3D Component Stage">
      <header className="viewport-header">
        <div>
          <h2>3D Stage Preview</h2>
          <span className="viewport-meta">
            {(dimensions.length * 1000).toFixed(1)} ×{" "}
            {(dimensions.width * 1000).toFixed(1)} ×{" "}
            {(dimensions.height * 1000).toFixed(1)} mm • {mountingHoles.length}{" "}
            holes
          </span>
        </div>
        <span className="badge badge-muted">
          {project.model.modelKind.toUpperCase()}
        </span>
      </header>

      <div className="viewport-canvas-wrap">
        <StagePreviewErrorBoundary>
          <Canvas
            shadows
            dpr={[1, 2]}
            camera={{
              position: [0.16, 0.14, 0.18],
              fov: 42,
              near: 0.002,
              far: 10,
            }}
          >
            <color attach="background" args={["#0b1220"]} />
            <ambientLight intensity={0.7} />
            <directionalLight
              position={[0.4, 0.8, 0.5]}
              intensity={1.1}
              castShadow
            />
            <PreviewEnvelopeMesh
              geometry={geometry}
              color={project.model.primaryColor}
              mountingHoles={mountingHoles}
              envelopeHeight={dimensions.height}
            />
            <Grid
              args={[1, 1]}
              cellSize={0.01}
              cellThickness={0.5}
              cellColor="#1e293b"
              sectionSize={0.05}
              sectionThickness={1}
              sectionColor="#334155"
              fadeDistance={0.9}
              infiniteGrid
            />
            <axesHelper args={[0.06]} />
            <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
          </Canvas>
        </StagePreviewErrorBoundary>
      </div>
    </section>
  );
}
