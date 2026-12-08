import { useEffect, useMemo, useRef } from "react";
import type * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";
import { createArduinoUnoSilkscreenTexture } from "./assets/textures";

export function ArduinoUnoGraphics({
  size,
  selected = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const boardThickness = Math.max(height * 0.14, 0.0015);
  const boardY = -height * 0.34;
  const boardTop = boardY + boardThickness * 0.5;
  const silkscreenY = boardTop + Math.max(height * 0.006, 0.00025);

  const boardTexture = useMemo(() => createArduinoUnoSilkscreenTexture(), []);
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
        <meshStandardMaterial color="#00878f" metalness={0.12} roughness={0.42} />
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

      <mesh
        position={[-length * 0.44, boardTop + height * 0.28, -width * 0.16]}
        castShadow
      >
        <boxGeometry args={[length * 0.22, height * 0.56, width * 0.23]} />
        <meshStandardMaterial color="#cfd6dc" metalness={0.86} roughness={0.22} />
      </mesh>

      <mesh
        position={[-length * 0.42, boardTop + height * 0.25, width * 0.34]}
        castShadow
      >
        <boxGeometry args={[length * 0.2, height * 0.5, width * 0.17]} />
        <meshStandardMaterial color="#181b20" metalness={0.18} roughness={0.5} />
      </mesh>

      <group position={[-length * 0.4, boardTop, -width * 0.4]}>
        <mesh position={[0, height * 0.06, 0]} castShadow>
          <boxGeometry args={[length * 0.07, height * 0.12, width * 0.08]} />
          <meshStandardMaterial color="#c4ccd4" metalness={0.75} roughness={0.3} />
        </mesh>
        <mesh position={[0, height * 0.13, 0]} castShadow>
          <cylinderGeometry
            args={[length * 0.018, length * 0.018, height * 0.06, 12]}
          />
          <meshStandardMaterial color="#e5e7eb" metalness={0.1} roughness={0.45} />
        </mesh>
      </group>

      <group position={[length * 0.14, boardTop, width * 0.17]}>
        <mesh position={[0, height * 0.08, 0]} castShadow>
          <boxGeometry args={[length * 0.48, height * 0.16, width * 0.17]} />
          <meshStandardMaterial color="#23272e" metalness={0.2} roughness={0.55} />
        </mesh>
        <mesh position={[0, height * 0.18, 0]} castShadow>
          <boxGeometry args={[length * 0.45, height * 0.1, width * 0.14]} />
          <meshStandardMaterial color="#14171c" metalness={0.25} roughness={0.4} />
        </mesh>
      </group>

      {[-0.22, -0.12].map((xRatio, idx) => (
        <mesh
          key={`uno-cap-${idx}`}
          position={[length * xRatio, boardTop + height * 0.16, width * 0.31]}
          castShadow
        >
          <cylinderGeometry args={[width * 0.06, width * 0.06, height * 0.32, 16]} />
          <meshStandardMaterial color="#d2d8de" metalness={0.85} roughness={0.22} />
        </mesh>
      ))}

      <mesh
        position={[-length * 0.22, boardTop + height * 0.08, -width * 0.02]}
        castShadow
      >
        <boxGeometry args={[length * 0.13, height * 0.16, width * 0.08]} />
        <meshStandardMaterial color="#dce2e8" metalness={0.9} roughness={0.18} />
      </mesh>

      <mesh position={[-length * 0.06, boardTop + height * 0.22, -width * 0.43]} castShadow>
        <boxGeometry args={[length * 0.36, height * 0.44, width * 0.055]} />
        <meshStandardMaterial color="#181b20" metalness={0.15} roughness={0.55} />
      </mesh>
      <mesh position={[length * 0.29, boardTop + height * 0.22, -width * 0.43]} castShadow>
        <boxGeometry args={[length * 0.28, height * 0.44, width * 0.055]} />
        <meshStandardMaterial color="#181b20" metalness={0.15} roughness={0.55} />
      </mesh>

      <mesh position={[length * 0.06, boardTop + height * 0.22, width * 0.43]} castShadow>
        <boxGeometry args={[length * 0.28, height * 0.44, width * 0.055]} />
        <meshStandardMaterial color="#181b20" metalness={0.15} roughness={0.55} />
      </mesh>
      <mesh position={[length * 0.32, boardTop + height * 0.22, width * 0.43]} castShadow>
        <boxGeometry args={[length * 0.2, height * 0.44, width * 0.055]} />
        <meshStandardMaterial color="#181b20" metalness={0.15} roughness={0.55} />
      </mesh>

      <mesh position={[length * 0.42, boardTop + height * 0.14, width * 0.02]} castShadow>
        <boxGeometry args={[length * 0.06, height * 0.28, width * 0.12]} />
        <meshStandardMaterial color="#1d2126" metalness={0.2} roughness={0.5} />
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
