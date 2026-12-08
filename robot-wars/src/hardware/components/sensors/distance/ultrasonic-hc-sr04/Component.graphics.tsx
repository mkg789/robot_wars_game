import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";
import {
  PcbChip,
  PcbHeaderPins,
  PcbLed,
  PcbMountingHole,
} from "../../../../shared/graphicsPrimitives";
import { usePcbMaterials } from "../../../../shared/pcbMaterials";

export function UltrasonicHcSr04Graphics({ size }: HardwareGraphicsProps) {
  const sx = Math.max(0.001, size[0]);
  const sy = Math.max(0.001, size[1]);
  const sz = Math.max(0.001, size[2]);

  const materials = usePcbMaterials();
  const pcbRadius = Math.min(sx, sy, sz) * 0.09;
  const zSpread = sz * 0.24;
  const barrelRadius = Math.min(sy * 0.4, sz * 0.17);
  const barrelLength = sx * 0.49;
  const collarLength = barrelLength * 0.13;
  const faceThickness = barrelLength * 0.045;
  const facePosition = barrelLength * 0.5 + faceThickness * 0.45;

  return (
    <group>
      <RoundedBox
        args={[sx * 0.56, sy * 0.86, sz]}
        radius={pcbRadius}
        smoothness={4}
        position={[-sx * 0.16, 0, 0]}
        material={materials.bluePcb}
        castShadow
        receiveShadow
      />
      <PcbChip
        position={[-sx * 0.17, sy * 0.45, 0]}
        size={[sx * 0.18, sy * 0.12, sz * 0.25]}
        materials={materials}
      />
      {([-1, 1] as const).map((dir) => (
        <group key={dir} position={[sx * 0.12, 0, dir * zSpread]}>
          <mesh
            rotation={[0, 0, Math.PI / 2]}
            material={materials.transducerMetal}
            castShadow
            receiveShadow
          >
            <cylinderGeometry
              args={[barrelRadius, barrelRadius * 0.96, barrelLength, 40]}
            />
          </mesh>
          <mesh
            position={[-barrelLength * 0.38, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            material={materials.silver}
          >
            <cylinderGeometry
              args={[barrelRadius * 1.05, barrelRadius * 1.05, collarLength, 32]}
            />
          </mesh>
          <mesh
            position={[barrelLength * 0.48, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            material={materials.silver}
          >
            <cylinderGeometry
              args={[barrelRadius * 1.06, barrelRadius * 1.06, collarLength, 40]}
            />
          </mesh>
          <mesh
            position={[facePosition, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            material={materials.transducerGrille}
          >
            <cylinderGeometry
              args={[barrelRadius * 0.82, barrelRadius * 0.82, faceThickness, 32]}
            />
          </mesh>
          <mesh
            position={[facePosition + faceThickness * 0.55, 0, 0]}
            rotation={[0, Math.PI / 2, 0]}
            material={materials.black}
          >
            <circleGeometry args={[barrelRadius * 0.58, 32]} />
          </mesh>
          {[-1, 0, 1].map((offset) => (
            <mesh
              key={offset}
              position={[
                facePosition + faceThickness * 0.6,
                offset * barrelRadius * 0.3,
                0,
              ]}
              rotation={[0, Math.PI / 2, 0]}
              material={materials.silver}
            >
              <boxGeometry
                args={[
                  faceThickness * 0.15,
                  barrelRadius * 1.05,
                  barrelRadius * 0.035,
                ]}
              />
            </mesh>
          ))}
        </group>
      ))}
      <PcbHeaderPins
        count={4}
        x={-sx * 0.46}
        y={0}
        spread={sz * 0.55}
        pinRadius={Math.max(0.0004, Math.min(sy, sz) * 0.04)}
        pinLength={Math.max(0.001, sx * 0.23)}
        materials={materials}
      />
      {([-1, 1] as const).map((side) => (
        <PcbMountingHole
          key={side}
          position={[-sx * 0.35, sy * 0.44, side * sz * 0.39]}
          radius={Math.min(sy, sz) * 0.065}
          materials={materials}
        />
      ))}
      <PcbLed
        position={[-sx * 0.08, sy * 0.46, sz * 0.38]}
        size={Math.min(sy, sz) * 0.035}
        material={materials.led}
      />
      <PcbChip
        position={[-sx * 0.3, sy * 0.45, -sz * 0.3]}
        size={[sx * 0.1, sy * 0.1, sz * 0.12]}
        materials={materials}
      />
    </group>
  );
}
