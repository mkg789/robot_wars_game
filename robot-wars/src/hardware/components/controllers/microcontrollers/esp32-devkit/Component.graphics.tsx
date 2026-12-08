import { useEffect, useMemo, useRef } from "react";
import type * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";
import {
  createEsp32SilkscreenTexture,
  createEspShieldTexture,
} from "./assets/textures";

export function Esp32DevkitGraphics({
  size,
  selected = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const boardThickness = Math.max(height * 0.14, 0.0015);
  const boardY = -height * 0.34;
  const boardTop = boardY + boardThickness * 0.5;
  const silkscreenY = boardTop + Math.max(height * 0.006, 0.00025);

  const boardTexture = useMemo(() => createEsp32SilkscreenTexture(), []);
  const espShieldTexture = useMemo(() => createEspShieldTexture(), []);

  const activeTexturesRef = useRef<{
    board: THREE.CanvasTexture | null;
    espShield: THREE.CanvasTexture | null;
  }>({ board: null, espShield: null });

  useEffect(() => {
    activeTexturesRef.current = {
      board: boardTexture,
      espShield: espShieldTexture,
    };
    return () => {
      activeTexturesRef.current = { board: null, espShield: null };
      Promise.resolve().then(() => {
        if (boardTexture && activeTexturesRef.current.board !== boardTexture) {
          boardTexture.dispose();
        }
        if (
          espShieldTexture &&
          activeTexturesRef.current.espShield !== espShieldTexture
        ) {
          espShieldTexture.dispose();
        }
      });
    };
  }, [boardTexture, espShieldTexture]);

  return (
    <group>
      <mesh position={[0, boardY, 0]} castShadow receiveShadow>
        <boxGeometry args={[length * 0.96, boardThickness, width * 0.96]} />
        <meshStandardMaterial color="#16191f" metalness={0.18} roughness={0.52} />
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

      <group position={[0, boardTop, -width * 0.11]}>
        <mesh position={[0, height * 0.16, 0]} castShadow>
          <boxGeometry args={[length * 0.62, height * 0.32, width * 0.38]} />
          <meshStandardMaterial color="#bfc6cd" metalness={0.82} roughness={0.26} />
        </mesh>
        {espShieldTexture && (
          <mesh position={[0, height * 0.323, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[length * 0.6, width * 0.36]} />
            <meshBasicMaterial map={espShieldTexture} />
          </mesh>
        )}
      </group>

      <mesh position={[length * 0.14, boardTop + height * 0.06, width * 0.24]} castShadow>
        <boxGeometry args={[length * 0.18, height * 0.12, width * 0.1]} />
        <meshStandardMaterial color="#1e2228" metalness={0.3} roughness={0.42} />
      </mesh>
      <mesh position={[-length * 0.16, boardTop + height * 0.07, width * 0.22]} castShadow>
        <boxGeometry args={[length * 0.16, height * 0.14, width * 0.08]} />
        <meshStandardMaterial color="#252930" metalness={0.28} roughness={0.45} />
      </mesh>

      <mesh position={[0, boardTop + height * 0.14, width * 0.46]} castShadow>
        <boxGeometry args={[length * 0.26, height * 0.28, width * 0.12]} />
        <meshStandardMaterial color="#d4dae0" metalness={0.88} roughness={0.2} />
      </mesh>

      {[-0.26, 0.26].map((xRatio, idx) => (
        <group
          key={`esp-btn-${idx}`}
          position={[length * xRatio, boardTop, width * 0.42]}
        >
          <mesh position={[0, height * 0.06, 0]} castShadow>
            <boxGeometry args={[length * 0.11, height * 0.12, width * 0.06]} />
            <meshStandardMaterial color="#c4ccd4" metalness={0.75} roughness={0.3} />
          </mesh>
          <mesh position={[0, height * 0.13, 0]} castShadow>
            <cylinderGeometry args={[length * 0.03, length * 0.03, height * 0.05, 10]} />
            <meshStandardMaterial color="#14171c" metalness={0.2} roughness={0.5} />
          </mesh>
        </group>
      ))}

      {[-1, 1].flatMap((side) =>
        Array.from({ length: 15 }, (_, i) => {
          const z = -width * 0.38 + (width * 0.76 * i) / 14;
          return (
            <group
              key={`esp-pin-${side}-${i}`}
              position={[side * length * 0.43, boardTop, z]}
            >
              <mesh position={[0, height * 0.06, 0]} castShadow>
                <boxGeometry args={[length * 0.07, height * 0.12, width * 0.035]} />
                <meshStandardMaterial color="#1c2026" metalness={0.15} roughness={0.6} />
              </mesh>
              <mesh position={[0, height * 0.14, 0]} castShadow>
                <cylinderGeometry args={[length * 0.014, length * 0.014, height * 0.14, 6]} />
                <meshStandardMaterial color="#d8c078" metalness={0.85} roughness={0.24} />
              </mesh>
            </group>
          );
        })
      )}

      {selected && (
        <mesh>
          <boxGeometry args={[length * 1.04, height * 1.08, width * 1.04]} />
          <meshBasicMaterial color="#fbbf24" wireframe transparent opacity={0.85} />
        </mesh>
      )}
    </group>
  );
}
