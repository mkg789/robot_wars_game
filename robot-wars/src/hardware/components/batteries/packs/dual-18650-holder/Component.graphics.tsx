import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";

export function Dual18650HolderGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [l, h, w] = size.map((v) => Math.max(0.005, v));
  const opacity = preview ? 0.48 : 1;

  return (
    <group>
      <RoundedBox args={[l, h * 0.45, w]} position={[0, -h * 0.2, 0]} radius={0.003} smoothness={3} castShadow receiveShadow>
        <meshStandardMaterial color={selected ? "#fbbf24" : color} roughness={0.65} transparent={preview} opacity={opacity} />
      </RoundedBox>
      {([-0.24, 0.24] as const).map((zRatio, i) => (
        <mesh
          key={i}
          position={[0, h * 0.14, w * zRatio]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[h * 0.34, h * 0.34, l * 0.88, 16]} />
          <meshStandardMaterial
            color="#2563eb"
            roughness={0.35}
            metalness={0.18}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
      ))}
    </group>
  );
}
