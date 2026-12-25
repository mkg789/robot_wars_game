import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createBreadboard400Silkscreen(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#f2f0e6";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Dual red (+) and blue (-) power rail stripes along ±Z edges
  const railStripeH = 4;
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(46, 22, canvas.width - 92, railStripeH);
  ctx.fillRect(46, canvas.height - 86, canvas.width - 92, railStripeH);
  ctx.fillStyle = "#2563eb";
  ctx.fillRect(46, 82, canvas.width - 92, railStripeH);
  ctx.fillRect(46, canvas.height - 26, canvas.width - 92, railStripeH);

  ctx.font = "bold 18px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#dc2626";
  ctx.fillText("+", 26, 36);
  ctx.fillText("+", canvas.width - 26, 36);
  ctx.fillText("+", 26, canvas.height - 72);
  ctx.fillText("+", canvas.width - 26, canvas.height - 72);

  ctx.fillStyle = "#2563eb";
  ctx.fillText("-", 26, 70);
  ctx.fillText("-", canvas.width - 26, 70);
  ctx.fillText("-", 26, canvas.height - 38);
  ctx.fillText("-", canvas.width - 26, canvas.height - 38);

  // Subtle row numbers 1, 5, 10, 15, 20, 25, 30
  ctx.fillStyle = "#64748b";
  ctx.font = "bold 13px monospace";
  const rows = 30;
  for (let r = 0; r < rows; r++) {
    const num = r + 1;
    if (num === 1 || num % 5 === 0) {
      const x = 44 + (r / (rows - 1)) * (canvas.width - 88);
      ctx.fillText(String(num), x, 108);
      ctx.fillText(String(num), x, canvas.height - 108);
    }
  }

  // Column labels a-e / f-j
  const colsTop = ["a", "b", "c", "d", "e"];
  const colsBot = ["f", "g", "h", "i", "j"];
  ctx.font = "bold 12px monospace";
  for (let c = 0; c < 5; c++) {
    ctx.fillText(colsTop[c], 18, 134 + c * 22);
    ctx.fillText(colsTop[c], canvas.width - 18, 134 + c * 22);
    ctx.fillText(colsBot[c], 18, canvas.height - 134 - (4 - c) * 22);
    ctx.fillText(colsBot[c], canvas.width - 18, canvas.height - 134 - (4 - c) * 22);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function Breadboard400Graphics({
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
  const silkscreen = useMemo(() => createBreadboard400Silkscreen(), []);

  useEffect(() => {
    return () => {
      silkscreen?.dispose();
    };
  }, [silkscreen]);

  const rows = 30;
  // 30*10 main tie points + 2 sides * 2 rails * 25 rail ties = 400 holes
  const holeCount = rows * 10 + 100;
  const pitchX = (length * 0.88) / Math.max(1, rows - 1);
  const pitchZ = width * 0.044;
  const ravineHalfZ = width * 0.055;
  const railOuterZ = width * 0.42;
  const railInnerZ = width * 0.365;
  const holeSize = Math.min(pitchX, pitchZ) * 0.5;

  useEffect(() => {
    const mesh = holesRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    let idx = 0;

    // 30x2x5 main tie-point grid
    for (let r = 0; r < rows; r++) {
      const x = (r - (rows - 1) * 0.5) * pitchX;
      for (const side of [-1, 1] as const) {
        for (let c = 0; c < 5; c++) {
          const z = side * (ravineHalfZ + c * pitchZ);
          dummy.position.set(x, topY + 0.00018, z);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx++, dummy.matrix);
        }
      }
    }

    // Dual edge power rails (5 groups of 5 ties = 25 ties per rail x 4 rails = 100 holes)
    const railStepX = (length * 0.8) / 28;
    for (const side of [-1, 1] as const) {
      for (const railZ of [side * railOuterZ, side * railInnerZ]) {
        for (let g = 0; g < 5; g++) {
          for (let t = 0; t < 5; t++) {
            const slot = g * 6 + t;
            const x = (slot - 14) * railStepX;
            dummy.position.set(x, topY + 0.00018, railZ);
            dummy.updateMatrix();
            mesh.setMatrixAt(idx++, dummy.matrix);
          }
        }
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [length, pitchX, pitchZ, ravineHalfZ, railOuterZ, railInnerZ, topY]);

  const nubOffset = length * 0.28;
  const nubW = Math.min(0.0036, length * 0.05);
  const nubDepth = Math.min(0.0016, width * 0.03);

  return (
    <group>
      {/* Peel-back foam adhesive base */}
      <mesh position={[0, -height * 0.5 + foamH * 0.5, 0]} receiveShadow>
        <boxGeometry args={[length * 0.97, foamH, width * 0.96]} />
        <meshStandardMaterial
          color="#d6d3c4"
          roughness={0.9}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* Cream/white ABS housing */}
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

      {/* Silkscreen overlay with red/blue power rail markings */}
      {silkscreen && !preview && (
        <mesh position={[0, topY + 0.00005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[length * 0.97, width * 0.96]} />
          <meshStandardMaterial
            map={silkscreen}
            roughness={0.48}
            metalness={0}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      )}

      {/* Central DIP trench */}
      <mesh position={[0, topY - 0.00025, 0]}>
        <boxGeometry args={[length * 0.94, 0.0009, ravineHalfZ * 1.1]} />
        <meshStandardMaterial
          color="#d8d5c8"
          roughness={0.62}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* Subtle rail separator grooves */}
      {([-1, 1] as const).map((side) => (
        <mesh key={`sep-${side}`} position={[0, topY - 0.00018, side * width * 0.305]}>
          <boxGeometry args={[length * 0.94, 0.0006, width * 0.015]} />
          <meshStandardMaterial
            color="#d8d5c8"
            roughness={0.62}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
      ))}

      {/* 400 recessed tie-point sockets */}
      <instancedMesh ref={holesRef} args={[undefined, undefined, holeCount]}>
        <boxGeometry args={[holeSize, 0.0004, holeSize]} />
        <meshStandardMaterial
          color="#1e293b"
          roughness={0.85}
          transparent={preview}
          opacity={opacity}
        />
      </instancedMesh>

      {/* Dovetail interlocking tabs */}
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
    </group>
  );
}
