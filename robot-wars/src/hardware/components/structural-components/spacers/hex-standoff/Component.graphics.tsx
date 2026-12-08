import type { HardwareGraphicsProps } from "../../../../contracts";

export function HexStandoffGraphics({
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
        <cylinderGeometry args={[outerRadius, outerRadius, height * 0.86, 6]} />
        <meshStandardMaterial
          color={color}
          metalness={0.85}
          roughness={0.28}
          {...materialProps}
        />
      </mesh>
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`standoff-cap-${side}`}
          position={[0, side * height * 0.45, 0]}
          castShadow
        >
          <cylinderGeometry
            args={[outerRadius * 0.55, outerRadius * 0.55, height * 0.1, 16]}
          />
          <meshStandardMaterial
            color="#475569"
            metalness={0.9}
            roughness={0.25}
            {...materialProps}
          />
        </mesh>
      ))}
    </group>
  );
}
