import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

const RIBBON_COLORS = [
  "#dc2626", // Red (+V)
  "#1e293b", // Black (GND)
  "#f59e0b", // Yellow/Amber (PWM)
  "#2563eb", // Blue (SDA / Signal)
  "#16a34a", // Green (SCL / Signal)
] as const;

/**
 * Procedural bundled multi-color Dupont ribbon jumper harness:
 * - 5 gently arched individual insulated leads
 * - Matte black 2.54 mm rectangular connector housings at both ends
 * - Exposed silver pin tips at each housing end
 */
export function JumperWiresGraphics({
  size,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const opacity = preview ? 0.55 : 1;
  const housingLen = Math.min(0.011, length * 0.28);
  const housingH = Math.min(0.0032, height * 0.42);
  const housingW = Math.min(width * 0.9, 0.014);
  const pinLen = Math.min(0.004, length * 0.1);
  const wireR = Math.min(0.00085, width * 0.042);

  const wireGeometries = useMemo(() => {
    const startX = -length * 0.5 + housingLen * 0.92;
    const endX = length * 0.5 - housingLen * 0.92;
    const archY = height * 0.36;
    const stepZ = (housingW * 0.78) / (RIBBON_COLORS.length - 1);

    return RIBBON_COLORS.map((color, idx) => {
      const z = (idx - (RIBBON_COLORS.length - 1) * 0.5) * stepZ;
      const archLift = archY + Math.abs(idx - 2) * height * 0.04;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(startX, -height * 0.12, z),
        new THREE.Vector3(startX * 0.45, archLift, z * 0.9),
        new THREE.Vector3(0, archLift * 1.12, z * 0.85),
        new THREE.Vector3(endX * 0.45, archLift, z * 0.9),
        new THREE.Vector3(endX, -height * 0.12, z),
      ]);
      return {
        color,
        geometry: new THREE.TubeGeometry(curve, 18, wireR, 8, false),
        z,
      };
    });
  }, [length, height, housingLen, housingW, wireR]);

  useEffect(() => {
    return () => {
      for (const w of wireGeometries) {
        w.geometry.dispose();
      }
    };
  }, [wireGeometries]);

  const endOffsets = [-1, 1] as const;
  const housingCenterY = -height * 0.5 + housingH * 0.55;

  return (
    <group>
      {/* Multi-color arched Dupont ribbon leads */}
      {wireGeometries.map((wire, idx) => (
        <mesh
          key={`lead-${idx}`}
          geometry={wire.geometry}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={selected ? "#38bdf8" : wire.color}
            roughness={0.48}
            metalness={0.05}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
      ))}

      {/* Matte black 2.54mm Dupont rectangular housings + metal pin tips */}
      {endOffsets.map((side) => {
        const hx = side * (length * 0.5 - housingLen * 0.5);
        return (
          <group key={`end-${side}`}>
            <mesh position={[hx, housingCenterY, 0]} castShadow receiveShadow>
              <boxGeometry args={[housingLen, housingH, housingW]} />
              <meshStandardMaterial
                color="#111827"
                roughness={0.62}
                metalness={0.06}
                transparent={preview}
                opacity={opacity}
              />
            </mesh>
            {wireGeometries.map((wire, idx) => (
              <mesh
                key={`pin-${side}-${idx}`}
                position={[
                  side * (length * 0.5 + pinLen * 0.35),
                  housingCenterY,
                  wire.z,
                ]}
              >
                <boxGeometry args={[pinLen * 0.7, wireR * 1.15, wireR * 1.15]} />
                <meshStandardMaterial
                  color="#cbd5e1"
                  metalness={0.9}
                  roughness={0.22}
                  transparent={preview}
                  opacity={opacity}
                />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}
