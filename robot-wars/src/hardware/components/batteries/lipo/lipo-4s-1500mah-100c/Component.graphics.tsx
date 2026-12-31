import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";

/**
 * Compact 4S 1500 mAh 100C freestyle LiPo brick with yellow XT60 plug
 * (hidden when mated via WireHarnessLayer) and side-tucked 5-pin JST-XH balance lead.
 */
export function Lipo4s1500mahGraphics({
  size,
  color = "#0ea5e9",
  selected = false,
  preview = false,
  connectedInterfaceIds,
  isMated = false,
}: HardwareGraphicsProps) {
  const [l, h, w] = size ?? [0.075, 0.035, 0.034];
  const xt60Mated =
    isMated ||
    Boolean(
      connectedInterfaceIds?.includes("bat-power-out") ||
        connectedInterfaceIds?.includes("bat-gnd")
    );
  const opacity = preview ? 0.5 : 1;
  const emissive = selected ? "#0284c7" : "#000000";
  const emissiveIntensity = selected ? 0.25 : 0;

  return (
    <group>
      <RoundedBox args={[l, h, w]} radius={Math.min(h, w) * 0.14} smoothness={4} castShadow={!preview} receiveShadow={!preview}>
        <meshStandardMaterial color="#0f172a" roughness={0.42} metalness={0.12} emissive={emissive} emissiveIntensity={emissiveIntensity} transparent={preview} opacity={opacity} />
      </RoundedBox>
      {/* Top 4S accent wrap band */}
      <mesh position={[0, h * 0.5 + 0.0005, 0]} castShadow={!preview}>
        <boxGeometry args={[l * 0.72, 0.001, w * 0.78]} />
        <meshStandardMaterial color={color} roughness={0.35} transparent={preview} opacity={opacity} />
      </mesh>
      {/* End protective tape cap */}
      <mesh position={[-l * 0.5 - 0.0008, 0, 0]}>
        <boxGeometry args={[0.002, h * 0.6, w * 0.7]} />
        <meshStandardMaterial color="#18181b" roughness={0.65} transparent={preview} opacity={opacity} />
      </mesh>
      {/* Side-tucked JST-XH balance lead */}
      <group position={[-l * 0.24, -h * 0.15, w * 0.5 + 0.004]}>
        <mesh castShadow={!preview}>
          <boxGeometry args={[0.012, 0.006, 0.006]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.45} transparent={preview} opacity={opacity} />
        </mesh>
      </group>
      {/* Floating XT60 plug when unwired */}
      {!xt60Mated && (
        <group position={[-l * 0.5 - 0.016, -h * 0.12, 0]}>
          <mesh position={[0.007, 0.002, -0.003]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.002, 0.002, 0.014, 10]} />
            <meshStandardMaterial color="#dc2626" roughness={0.45} transparent={preview} opacity={opacity} />
          </mesh>
          <mesh position={[0.007, 0.002, 0.003]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.002, 0.002, 0.014, 10]} />
            <meshStandardMaterial color="#18181b" roughness={0.45} transparent={preview} opacity={opacity} />
          </mesh>
          <mesh castShadow={!preview}>
            <boxGeometry args={[0.015, 0.008, 0.016]} />
            <meshStandardMaterial color="#f5c400" roughness={0.38} transparent={preview} opacity={opacity} />
          </mesh>
        </group>
      )}
    </group>
  );
}
