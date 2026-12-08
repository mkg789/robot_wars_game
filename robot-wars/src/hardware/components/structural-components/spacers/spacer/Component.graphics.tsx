import type { HardwareGraphicsProps } from "../../../../contracts";

export function SpacerGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const outerRadius = Math.min(length, width) * 0.5;
  const materialProps = {
    transparent: preview,
    opacity: preview ? 0.48 : 1,
    emissive: selected ? "#0284c7" : "#000000",
    emissiveIntensity: selected ? 0.25 : 0,
  };

  return (
    <group>
      <mesh castShadow receiveShadow>
        <cylinderGeometry args={[outerRadius, outerRadius, height, 28]} />
        <meshStandardMaterial
          color={color}
          metalness={0.75}
          roughness={0.34}
          {...materialProps}
        />
      </mesh>
      <mesh position={[0, height * 0.505, 0]}>
        <cylinderGeometry
          args={[outerRadius * 0.46, outerRadius * 0.46, 0.004, 20]}
        />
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
