import type { HardwareGraphicsProps } from "../../../../contracts";

/**
 * Compact 5.8 GHz SmartAudio VTX with RF shield can and angled upward whip antenna.
 */
export function Vtx58ghzSmartGraphics({
  size,
  color = "#0f766e",
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [l, h, w] = size ?? [0.028, 0.008, 0.028];
  const opacity = preview ? 0.5 : 1;
  const emissive = selected ? "#14b8a6" : "#000000";
  const emissiveIntensity = selected ? 0.25 : 0;

  return (
    <group>
      {/* PCB */}
      <mesh castShadow={!preview} receiveShadow={!preview}>
        <boxGeometry args={[l, h * 0.45, w]} />
        <meshStandardMaterial color={color} roughness={0.5} metalness={0.18} emissive={emissive} emissiveIntensity={emissiveIntensity} transparent={preview} opacity={opacity} />
      </mesh>
      {/* Aluminum RF shield / heatsink */}
      <mesh position={[0, h * 0.34, 0]} castShadow={!preview}>
        <boxGeometry args={[l * 0.72, h * 0.5, w * 0.72]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.28} metalness={0.85} transparent={preview} opacity={opacity} />
      </mesh>
      {/* Rear SMA barrel + angled whip antenna clear of prop sweep */}
      <group position={[-l * 0.5, h * 0.2, 0]} rotation={[0, 0, 0.55]}>
        <mesh position={[-0.006, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.0032, 0.0032, 0.012, 12]} />
          <meshStandardMaterial color="#d4a017" roughness={0.25} metalness={0.92} transparent={preview} opacity={opacity} />
        </mesh>
        <mesh position={[-0.032, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow={!preview}>
          <cylinderGeometry args={[0.0014, 0.0018, 0.044, 10]} />
          <meshStandardMaterial color="#111827" roughness={0.55} transparent={preview} opacity={opacity} />
        </mesh>
        <mesh position={[-0.056, 0, 0]}>
          <sphereGeometry args={[0.0032, 12, 12]} />
          <meshStandardMaterial color="#ef4444" roughness={0.4} transparent={preview} opacity={opacity} />
        </mesh>
      </group>
    </group>
  );
}
