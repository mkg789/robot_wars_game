import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";

export function LBracketGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const radius = Math.min(length, height, width);
  const legThickness = Math.max(0.012, radius * 0.24);
  const materialProps = {
    transparent: preview,
    opacity: preview ? 0.48 : 1,
    emissive: selected ? "#0284c7" : "#000000",
    emissiveIntensity: selected ? 0.25 : 0,
  };

  return (
    <group>
      <RoundedBox
        args={[length, legThickness, width]}
        position={[0, -height * 0.5 + legThickness * 0.5, 0]}
        radius={Math.min(0.008, legThickness * 0.25)}
        smoothness={2}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={color}
          metalness={0.78}
          roughness={0.32}
          {...materialProps}
        />
      </RoundedBox>
      <RoundedBox
        args={[legThickness, height, width]}
        position={[length * 0.5 - legThickness * 0.5, 0, 0]}
        radius={Math.min(0.008, legThickness * 0.25)}
        smoothness={2}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={color}
          metalness={0.78}
          roughness={0.32}
          {...materialProps}
        />
      </RoundedBox>
      <mesh position={[length * 0.15, -height * 0.15, 0]} castShadow>
        <boxGeometry args={[length * 0.45, height * 0.45, width * 0.25]} />
        <meshStandardMaterial
          color="#475569"
          metalness={0.82}
          roughness={0.3}
          {...materialProps}
        />
      </mesh>
    </group>
  );
}
