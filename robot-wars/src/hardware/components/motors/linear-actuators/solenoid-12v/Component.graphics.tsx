import type { HardwareGraphicsProps } from "../../../../contracts";

export function Solenoid12vGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const safeL = Math.max(0.01, length);
  const safeH = Math.max(0.01, height);
  const safeW = Math.max(0.01, width);
  const opacity = preview ? 0.48 : 1;

  return (
    <group>
      <mesh position={[-safeL * 0.1, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[safeL * 0.72, safeH, safeW]} />
        <meshStandardMaterial
          color={selected ? "#fbbf24" : color}
          metalness={0.75}
          roughness={0.35}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      <mesh
        position={[safeL * 0.36, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
      >
        <cylinderGeometry
          args={[safeH * 0.2, safeH * 0.2, safeL * 0.48, 14]}
        />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.9}
          roughness={0.22}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
    </group>
  );
}
