import type { HardwareGraphicsProps } from "../../../../contracts";

export function PowerSwitch30aGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [l, h, w] = size.map((v) => Math.max(0.005, v));
  const opacity = preview ? 0.48 : 1;

  return (
    <group>
      <mesh position={[0, -h * 0.15, 0]} castShadow receiveShadow>
        <boxGeometry args={[l, h * 0.65, w]} />
        <meshStandardMaterial
          color="#1e293b"
          roughness={0.55}
          metalness={0.2}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[0, h * 0.34, 0]} rotation={[0.25, 0, 0]} castShadow>
        <boxGeometry args={[l * 0.65, h * 0.34, w * 0.72]} />
        <meshStandardMaterial
          color={selected ? "#fbbf24" : color}
          roughness={0.4}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
    </group>
  );
}
