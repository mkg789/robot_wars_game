import type { HardwareGraphicsProps } from "../../../../contracts";
import { rpiPicoAssetManifest } from "./assets/model";

export function RpiPicoGraphics({
  size,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const boardT = Math.max(height * 0.2, 0.0015);
  const boardY = -height * 0.25;
  const matProps = { transparent: preview, opacity: preview ? 0.48 : 1 };

  return (
    <group>
      <mesh position={[0, boardY, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, boardT, width]} />
        <meshStandardMaterial
          color={rpiPicoAssetManifest.pcbColor}
          metalness={0.14}
          roughness={0.44}
          {...matProps}
        />
      </mesh>
      <mesh position={[0, boardY + boardT * 0.75, 0]} castShadow>
        <boxGeometry args={[length * 0.16, height * 0.2, width * 0.36]} />
        <meshStandardMaterial
          color={rpiPicoAssetManifest.chipColor}
          metalness={0.25}
          roughness={0.4}
          {...matProps}
        />
      </mesh>
      <mesh position={[-length * 0.42, boardY + boardT * 0.9, 0]} castShadow>
        <boxGeometry args={[length * 0.16, height * 0.36, width * 0.36]} />
        <meshStandardMaterial
          color={rpiPicoAssetManifest.usbColor}
          metalness={0.86}
          roughness={0.22}
          {...matProps}
        />
      </mesh>
      {selected && (
        <mesh>
          <boxGeometry args={[length * 1.04, height * 1.1, width * 1.04]} />
          <meshBasicMaterial color="#fbbf24" wireframe transparent opacity={0.8} />
        </mesh>
      )}
    </group>
  );
}
