import type { HardwareGraphicsProps } from "../../../../contracts";

export function GpsM8nMastGraphics({
  size,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [l, h, w] = size;
  const puckR = Math.min(l, w) * 0.5;
  const puckH = Math.min(0.014, h * 0.14);
  const mastH = Math.max(0.04, h - puckH - 0.008);
  const opacity = preview ? 0.55 : 1;

  return (
    <group>
      {/* Base mounting foot */}
      <mesh position={[0, -h * 0.5 + 0.004, 0]} castShadow>
        <cylinderGeometry args={[puckR * 0.42, puckR * 0.48, 0.008, 16]} />
        <meshStandardMaterial color="#334155" roughness={0.55} transparent={preview} opacity={opacity} />
      </mesh>
      {/* Elevated carbon mast pedestal */}
      <mesh position={[0, -h * 0.5 + 0.008 + mastH * 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.0032, 0.0036, mastH, 12]} />
        <meshStandardMaterial color="#1f2937" roughness={0.42} metalness={0.3} transparent={preview} opacity={opacity} />
      </mesh>
      {/* GPS puck housing */}
      <mesh position={[0, h * 0.5 - puckH * 0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[puckR, puckR, puckH, 24]} />
        <meshStandardMaterial
          color={selected ? "#334155" : "#0f172a"}
          roughness={0.48}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      {/* Ceramic patch antenna accent + +X forward arrow */}
      <mesh position={[0, h * 0.5 + 0.0004, 0]}>
        <boxGeometry args={[puckR * 0.85, 0.001, puckR * 0.85]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.32} metalness={0.2} transparent={preview} opacity={opacity} />
      </mesh>
      <mesh position={[puckR * 0.56, h * 0.5 + 0.0008, 0]}>
        <boxGeometry args={[puckR * 0.36, 0.0008, 0.005]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.35} transparent={preview} opacity={opacity} />
      </mesh>
    </group>
  );
}
