import type { HardwareGraphicsProps } from "../../../../contracts";

/**
 * 35 V 1000 uF low-ESR radial electrolytic smoothing capacitor with negative stripe.
 */
export function CapLowEsr1000ufGraphics({
  size,
  color = "#1e3a8a",
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [l, h] = size ?? [0.02, 0.012, 0.012];
  const r = Math.max(0.003, h * 0.5);
  const opacity = preview ? 0.5 : 1;
  const emissive = selected ? "#60a5fa" : "#000000";
  const emissiveIntensity = selected ? 0.25 : 0;

  return (
    <group>
      {/* Body */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow={!preview} receiveShadow={!preview}>
        <cylinderGeometry args={[r, r, l, 24]} />
        <meshStandardMaterial color={color} roughness={0.36} metalness={0.22} emissive={emissive} emissiveIntensity={emissiveIntensity} transparent={preview} opacity={opacity} />
      </mesh>
      {/* Silver/gold negative polarity stripe */}
      <mesh position={[0, 0, r * 0.88]}>
        <boxGeometry args={[l * 0.96, r * 0.45, r * 0.28]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.32} metalness={0.65} transparent={preview} opacity={opacity} />
      </mesh>
      {/* Scored aluminum top vent cap */}
      <mesh position={[l * 0.501, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[r * 0.88, r * 0.88, 0.0008, 24]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} transparent={preview} opacity={opacity} />
      </mesh>
      {/* Twin tinned leads exiting -X end toward XT60/ESC pads */}
      <mesh position={[-l * 0.62, 0, -r * 0.35]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.0005, 0.0005, l * 0.26, 8]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.2} transparent={preview} opacity={opacity} />
      </mesh>
      <mesh position={[-l * 0.62, 0, r * 0.35]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.0005, 0.0005, l * 0.26, 8]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.2} transparent={preview} opacity={opacity} />
      </mesh>
    </group>
  );
}
