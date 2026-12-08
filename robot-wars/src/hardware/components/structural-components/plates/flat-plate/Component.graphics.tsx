import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";

export function FlatPlateGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const holeR = Math.min(0.014, Math.min(length, width) * 0.045);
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
        radius={Math.min(0.015, height * 0.35)}
        smoothness={3}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={color}
          metalness={0.8}
          roughness={0.3}
          {...materialProps}
        />
      </RoundedBox>
      {([-1, 1] as const).flatMap((xSide) =>
        ([-1, 1] as const).map((zSide) => (
          <mesh
            key={`plate-hole-${xSide}-${zSide}`}
            position={[
              xSide * length * 0.4,
              height * 0.51,
              zSide * width * 0.38,
            ]}
          >
            <cylinderGeometry args={[holeR, holeR, 0.004, 16]} />
            <meshStandardMaterial
              color="#1e293b"
              metalness={0.6}
              roughness={0.5}
              {...materialProps}
            />
          </mesh>
        ))
      )}
    </group>
  );
}
