import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";

export function CrossbarGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const radius = Math.min(length, height, width);
  const materialProps = {
    transparent: preview,
    opacity: preview ? 0.48 : 1,
    emissive: selected ? "#0284c7" : "#000000",
    emissiveIntensity: selected ? 0.25 : 0,
  };

  return (
    <group>
      <RoundedBox
        args={[length, height, width]}
        radius={Math.min(0.014, radius * 0.18)}
        smoothness={3}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={color}
          metalness={0.82}
          roughness={0.3}
          {...materialProps}
        />
      </RoundedBox>
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`cap-${side}`}
          position={[0, 0, side * (width * 0.5 - 0.012)]}
        >
          <boxGeometry args={[length * 1.06, height * 1.06, 0.024]} />
          <meshStandardMaterial
            color="#334155"
            metalness={0.86}
            roughness={0.28}
            {...materialProps}
          />
        </mesh>
      ))}
    </group>
  );
}
