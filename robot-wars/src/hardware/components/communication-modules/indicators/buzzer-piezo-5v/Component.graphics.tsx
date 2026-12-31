import type { HardwareGraphicsProps } from "../../../../contracts";

/**
 * Tiny 12 mm cylindrical 5 V active piezo buzzer with sound aperture ring.
 */
export function BuzzerPiezo5vGraphics({
  size,
  color = "#18181b",
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [l, h] = size ?? [0.012, 0.0095, 0.012];
  const r = Math.max(0.003, l * 0.5);
  const opacity = preview ? 0.5 : 1;
  const emissive = selected ? "#f59e0b" : "#000000";
  const emissiveIntensity = selected ? 0.25 : 0;

  return (
    <group>
      <mesh castShadow={!preview} receiveShadow={!preview}>
        <cylinderGeometry args={[r, r, h, 24]} />
        <meshStandardMaterial color={color} roughness={0.46} metalness={0.18} emissive={emissive} emissiveIntensity={emissiveIntensity} transparent={preview} opacity={opacity} />
      </mesh>
      <mesh position={[0, h * 0.5 + 0.0002, 0]}>
        <cylinderGeometry args={[r * 0.28, r * 0.28, 0.0006, 16]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} transparent={preview} opacity={opacity} />
      </mesh>
      <mesh position={[r * 0.45, h * 0.5 + 0.0002, 0]}>
        <boxGeometry args={[r * 0.35, 0.0004, r * 0.1]} />
        <meshStandardMaterial color="#f8fafc" transparent={preview} opacity={opacity} />
      </mesh>
      <mesh position={[r * 0.45, h * 0.5 + 0.0002, 0]}>
        <boxGeometry args={[r * 0.1, 0.0004, r * 0.35]} />
        <meshStandardMaterial color="#f8fafc" transparent={preview} opacity={opacity} />
      </mesh>
    </group>
  );
}
