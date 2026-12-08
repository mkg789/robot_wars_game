import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";

export function MountingBracketGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const radius = Math.min(length, height, width);
  const wallT = Math.max(0.012, radius * 0.2);
  const materialProps = {
    transparent: preview,
    opacity: preview ? 0.48 : 1,
    emissive: selected ? "#0284c7" : "#000000",
    emissiveIntensity: selected ? 0.25 : 0,
  };

  return (
    <group>
      <RoundedBox
        args={[length, wallT, width]}
        position={[0, -height * 0.5 + wallT * 0.5, 0]}
        radius={0.006}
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
      {([-1, 1] as const).map((side) => (
        <RoundedBox
          key={`ear-${side}`}
          args={[length * 0.85, height, wallT]}
          position={[0, 0, side * (width * 0.5 - wallT * 0.5)]}
          radius={0.006}
          smoothness={2}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color="#64748b"
            metalness={0.8}
            roughness={0.3}
            {...materialProps}
          />
        </RoundedBox>
      ))}
    </group>
  );
}
