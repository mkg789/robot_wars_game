import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createBreadboard170Silkscreen(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#f2f0e6";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#64748b";
  ctx.font = "bold 12px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Row markers 1, 5, 10, 15, 17 along +X length
  const rows = 17;
  for (let r = 0; r < rows; r++) {
    const num = r + 1;
    if (num === 1 || num % 5 === 0 || num === rows) {
      const x = 36 + (r / (rows - 1)) * (canvas.width - 72);
      ctx.fillText(String(num), x, 24);
      ctx.fillText(String(num), x, canvas.height - 24);
    }
  }

  // Column markers a-e and f-j along ±Z edges
  const colsTop = ["a", "b", "c", "d", "e"];
  const colsBot = ["f", "g", "h", "i", "j"];
  ctx.font = "bold 11px monospace";
  for (let c = 0; c < 5; c++) {
    const yTop = 58 + c * 22;
    const yBot = canvas.height - 58 - (4 - c) * 22;
    ctx.fillText(colsTop[c], 14, yTop);
    ctx.fillText(colsTop[c], canvas.width - 14, yTop);
    ctx.fillText(colsBot[c], 14, yBot);
    ctx.fillText(colsBot[c], canvas.width - 14, yBot);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function Breadboard170Graphics({
  size,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const opacity = preview ? 0.55 : 1;
  const bodyH = height * 0.86;
  const foamH = height - bodyH;
  const bodyCenterY = -height * 0.5 + foamH + bodyH * 0.5;
  const topY = height * 0.5;

  const holesRef = useRef<THREE.InstancedMesh>(null);
  const silkscreen = useMemo(() => createBreadboard170Silkscreen(), []);

  useEffect(() => {
    return () => {
      silkscreen?.dispose();
    };
  }, [silkscreen]);

  const rows = 17;
  const holeCount = rows * 10;
  const pitchX = (length * 0.84) / Math.max(1, rows - 1);
  const pitchZ = width * 0.068;
  const ravineHalfZ = width * 0.095;
  const holeSize = Math.min(pitchX, pitchZ) * 0.48;

  useEffect(() => {
    const mesh = holesRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const x = (r - (rows - 1) * 0.5) * pitchX;
      for (const side of [-1, 1] as const) {
        for (let c = 0; c < 5; c++) {
          const z = side * (ravineHalfZ + c * pitchZ);
          dummy.position.set(x, topY + 0.00018, z);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx++, dummy.matrix);
        }
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [pitchX, pitchZ, ravineHalfZ, topY]);

  const nubOffset = length * 0.25;
  const nubW = Math.min(0.0032, length * 0.07);
  const nubDepth = Math.min(0.0014, width * 0.04);

  return (
    <group>
      {/* Peel-back double-sided foam mounting pad */}
      <mesh position={[0, -height * 0.5 + foamH * 0.5, 0]} receiveShadow>
        <boxGeometry args={[length * 0.96, foamH, width * 0.95]} />
        <meshStandardMaterial
          color="#d6d3c4"
          roughness={0.9}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* Cream/white molded ABS housing */}
      <RoundedBox
        args={[length, bodyH, width]}
        radius={Math.min(0.0012, height * 0.14)}
        smoothness={2}
        position={[0, bodyCenterY, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={selected ? "#fef9c3" : "#f2f0e6"}
          roughness={0.42}
          metalness={0.02}
          transparent={preview}
          opacity={opacity}
        />
      </RoundedBox>

      {/* Subtle printed row/column silkscreen */}
      {silkscreen && !preview && (
        <mesh position={[0, topY + 0.00005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[length * 0.96, width * 0.94]} />
          <meshStandardMaterial
            map={silkscreen}
            roughness={0.48}
            metalness={0}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      )}

      {/* Central DIP ravine */}
      <mesh position={[0, topY - 0.00025, 0]}>
        <boxGeometry args={[length * 0.94, 0.0009, ravineHalfZ * 1.15]} />
        <meshStandardMaterial
          color="#d8d5c8"
          roughness={0.62}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* 170 recessed tie-point sockets */}
      <instancedMesh ref={holesRef} args={[undefined, undefined, holeCount]}>
        <boxGeometry args={[holeSize, 0.0004, holeSize]} />
        <meshStandardMaterial
          color="#1e293b"
          roughness={0.85}
          transparent={preview}
          opacity={opacity}
        />
      </instancedMesh>

      {/* Interlocking dovetail tabs along +Z and +X edges */}
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`nub-z-${side}`}
          position={[side * nubOffset, bodyCenterY, width * 0.5 + nubDepth * 0.45]}
          castShadow
        >
          <boxGeometry args={[nubW, bodyH * 0.85, nubDepth]} />
          <meshStandardMaterial
            color="#e7e4d8"
            roughness={0.46}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
      ))}
      <mesh
        position={[length * 0.5 + nubDepth * 0.45, bodyCenterY, 0]}
        castShadow
      >
        <boxGeometry args={[nubDepth, bodyH * 0.85, nubW]} />
        <meshStandardMaterial
          color="#e7e4d8"
          roughness={0.46}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
    </group>
  );
}
