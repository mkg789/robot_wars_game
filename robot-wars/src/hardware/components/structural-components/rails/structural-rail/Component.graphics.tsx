import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";

export function StructuralRailGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const radius = Math.min(length, height, width);
  const flangeH = height * 0.28;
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
        radius={Math.min(0.012, radius * 0.2)}
        smoothness={2}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={color}
          metalness={0.82}
          roughness={0.28}
          {...materialProps}
        />
      </RoundedBox>
      <mesh position={[0, height * 0.505, 0]}>
        <boxGeometry args={[length * 0.92, flangeH * 0.2, width * 0.34]} />
        <meshStandardMaterial
          color="#1e293b"
          metalness={0.5}
          roughness={0.5}
          {...materialProps}
        />
      </mesh>
      <mesh position={[0, 0, width * 0.505]}>
        <boxGeometry args={[length * 0.92, height * 0.34, 0.004]} />
        <meshStandardMaterial
          color="#1e293b"
          metalness={0.5}
          roughness={0.5}
          {...materialProps}
        />
      </mesh>
      <mesh position={[0, 0, -width * 0.505]}>
        <boxGeometry args={[length * 0.92, height * 0.34, 0.004]} />
        <meshStandardMaterial
          color="#1e293b"
          metalness={0.5}
          roughness={0.5}
          {...materialProps}
        />
      </mesh>
    </group>
  );
}
