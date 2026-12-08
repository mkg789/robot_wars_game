import { useEffect, useMemo, useRef } from "react";
import type * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";
import { createStm32NucleoSilkscreenTexture } from "./assets/textures";

export function Stm32NucleoGraphics({
  size,
  selected = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const boardThickness = Math.max(height * 0.14, 0.0015);
  const boardY = -height * 0.34;
  const boardTop = boardY + boardThickness * 0.5;
  const silkscreenY = boardTop + Math.max(height * 0.006, 0.00025);

  const boardTexture = useMemo(() => createStm32NucleoSilkscreenTexture(), []);
  const activeTextureRef = useRef<THREE.CanvasTexture | null>(null);

  useEffect(() => {
    activeTextureRef.current = boardTexture;
    return () => {
      activeTextureRef.current = null;
      Promise.resolve().then(() => {
        if (boardTexture && activeTextureRef.current !== boardTexture) {
          boardTexture.dispose();
        }
      });
    };
  }, [boardTexture]);

  return (
    <group>
      <mesh position={[0, boardY, 0]} castShadow receiveShadow>
        <boxGeometry args={[length * 0.96, boardThickness, width * 0.96]} />
        <meshStandardMaterial color="#f0f3f7" metalness={0.08} roughness={0.38} />
      </mesh>

      {boardTexture && (
        <mesh position={[0, silkscreenY, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[length * 0.94, width * 0.94]} />
          <meshBasicMaterial
            map={boardTexture}
            transparent
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      )}

      <mesh position={[length * 0.1, boardTop + height * 0.2, -width * 0.45]} castShadow>
        <boxGeometry args={[length * 0.14, height * 0.4, width * 0.12]} />
        <meshStandardMaterial color="#c9b48a" metalness={0.82} roughness={0.28} />
      </mesh>

      <mesh position={[0, boardTop + height * 0.07, -width * 0.32]} castShadow>
        <boxGeometry args={[length * 0.14, height * 0.14, width * 0.11]} />
        <meshStandardMaterial color="#252930" metalness={0.3} roughness={0.42} />
      </mesh>
      <mesh position={[-length * 0.17, boardTop + height * 0.09, -width * 0.32]} castShadow>
        <boxGeometry args={[length * 0.06, height * 0.18, width * 0.11]} />
        <meshStandardMaterial color="#d4dce3" metalness={0.88} roughness={0.2} />
      </mesh>

      <group position={[-length * 0.12, boardTop, -width * 0.08]}>
        <mesh position={[0, height * 0.12, 0]} castShadow>
          <boxGeometry args={[length * 0.1, height * 0.24, width * 0.08]} />
          <meshStandardMaterial color="#e5e9ef" metalness={0.15} roughness={0.4} />
        </mesh>
        <mesh position={[0, height * 0.26, 0]} castShadow>
          <cylinderGeometry args={[length * 0.036, length * 0.036, height * 0.12, 16]} />
          <meshStandardMaterial color="#1d6fe2" metalness={0.12} roughness={0.35} />
        </mesh>
      </group>

      <group position={[length * 0.14, boardTop, -width * 0.08]}>
        <mesh position={[0, height * 0.12, 0]} castShadow>
          <boxGeometry args={[length * 0.1, height * 0.24, width * 0.08]} />
          <meshStandardMaterial color="#2c3138" metalness={0.2} roughness={0.45} />
        </mesh>
        <mesh position={[0, height * 0.26, 0]} castShadow>
          <cylinderGeometry args={[length * 0.034, length * 0.034, height * 0.12, 16]} />
          <meshStandardMaterial color="#14171c" metalness={0.15} roughness={0.42} />
        </mesh>
      </group>

      <group position={[-length * 0.02, boardTop, width * 0.21]}>
        <mesh position={[0, height * 0.06, 0]} castShadow>
          <boxGeometry args={[length * 0.18, height * 0.12, width * 0.15]} />
          <meshStandardMaterial color="#2b3038" metalness={0.32} roughness={0.4} />
        </mesh>
        <mesh position={[0, height * 0.03, 0]}>
          <boxGeometry args={[length * 0.21, height * 0.04, width * 0.13]} />
          <meshStandardMaterial color="#cfd6dd" metalness={0.85} roughness={0.25} />
        </mesh>
        <mesh position={[0, height * 0.03, 0]}>
          <boxGeometry args={[length * 0.16, height * 0.04, width * 0.18]} />
          <meshStandardMaterial color="#cfd6dd" metalness={0.85} roughness={0.25} />
        </mesh>
      </group>

      {[-1, 1].map((side) => (
        <mesh
          key={`morpho-${side}`}
          position={[side * length * 0.42, boardTop + height * 0.22, width * 0.18]}
          castShadow
        >
          <boxGeometry args={[length * 0.075, height * 0.44, width * 0.56]} />
          <meshStandardMaterial color="#171a20" metalness={0.15} roughness={0.55} />
        </mesh>
      ))}

      {[-1, 1].map((side) => (
        <mesh
          key={`nucleo-arduino-hdr-${side}`}
          position={[side * length * 0.31, boardTop + height * 0.22, width * 0.2]}
          castShadow
        >
          <boxGeometry args={[length * 0.045, height * 0.44, width * 0.46]} />
          <meshStandardMaterial color="#1e2228" metalness={0.15} roughness={0.55} />
        </mesh>
      ))}

      <mesh position={[-length * 0.37, boardTop + height * 0.18, -width * 0.34]} castShadow>
        <boxGeometry args={[length * 0.06, height * 0.36, width * 0.2]} />
        <meshStandardMaterial color="#1a1d24" metalness={0.18} roughness={0.55} />
      </mesh>

      {selected && (
        <mesh>
          <boxGeometry args={[length * 1.04, height * 1.08, width * 1.04]} />
          <meshBasicMaterial color="#fbbf24" wireframe transparent opacity={0.85} />
        </mesh>
      )}
    </group>
  );
}
