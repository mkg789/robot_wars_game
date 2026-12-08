import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";
import {
  PcbChip,
  PcbHeaderPins,
  PcbMountingHole,
} from "../../../../shared/graphicsPrimitives";
import { usePcbMaterials } from "../../../../shared/pcbMaterials";

export function Adxl345AccelGraphics({ size }: HardwareGraphicsProps) {
  const sx = Math.max(0.001, size[0]);
  const sy = Math.max(0.001, size[1]);
  const sz = Math.max(0.001, size[2]);
  const materials = usePcbMaterials();
  const pcbRadius = Math.min(sx, sy, sz) * 0.09;

  return (
    <group>
      <RoundedBox
        args={[sx, sy * 0.42, sz]}
        radius={pcbRadius}
        smoothness={4}
        material={materials.bluePcb}
        castShadow
        receiveShadow
      />
      <PcbChip
        position={[0, sy * 0.34, 0]}
        size={[sx * 0.3, sy * 0.28, sz * 0.32]}
        materials={materials}
      />
      <PcbHeaderPins
        count={4}
        x={-sx * 0.38}
        y={-sy * 0.18}
        spread={sz * 0.56}
        pinRadius={Math.min(sx, sz) * 0.04}
        pinLength={sy * 0.42}
        materials={materials}
      />
      {(
        [
          [sx * 0.38, -sz * 0.34],
          [sx * 0.38, sz * 0.34],
        ] as const
      ).map(([hx, hz], i) => (
        <PcbMountingHole
          key={i}
          position={[hx, 0, hz]}
          radius={Math.min(sx, sz) * 0.055}
          materials={materials}
        />
      ))}
    </group>
  );
}
