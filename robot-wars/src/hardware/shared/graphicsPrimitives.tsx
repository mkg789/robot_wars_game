import { useEffect, useMemo, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { PcbMaterials } from "./pcbMaterials";

export function PcbScrew({
  position,
  size,
  materials,
}: {
  position: [number, number, number];
  size: number;
  materials: PcbMaterials;
}) {
  return (
    <group position={position}>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.silver}>
        <cylinderGeometry args={[size, size, size * 0.22, 16]} />
      </mesh>
      <mesh position={[0, size * 0.12, 0]} material={materials.black}>
        <boxGeometry args={[size * 0.9, size * 0.08, size * 0.13]} />
      </mesh>
    </group>
  );
}

export function PcbMountingHole({
  position,
  radius,
  materials,
}: {
  position: [number, number, number];
  radius: number;
  materials: PcbMaterials;
}) {
  return (
    <group position={position}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry
          args={[radius * 0.68, radius * 0.68, radius * 0.1, 24]}
        />
        <primitive object={materials.black} attach="material" />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius * 0.86, radius * 0.13, 8, 24]} />
        <primitive object={materials.goldPin} attach="material" />
      </mesh>
    </group>
  );
}

export function PcbLed({
  position,
  material,
  size,
}: {
  position: [number, number, number];
  material: THREE.Material;
  size: number;
}) {
  return (
    <mesh position={position} material={material}>
      <sphereGeometry args={[size, 12, 12]} />
    </mesh>
  );
}

export function PcbChip({
  position,
  size,
  materials,
}: {
  position: [number, number, number];
  size: [number, number, number];
  materials: PcbMaterials;
}) {
  const [x, y, z] = size;
  return (
    <group position={position}>
      <RoundedBox
        args={[x, y, z]}
        radius={Math.min(x, y, z) * 0.12}
        smoothness={3}
        material={materials.icEpoxy}
        castShadow
        receiveShadow
      />
      {[-1, 1].map((side) =>
        [-1, 1].map((depth) => (
          <mesh
            key={`${side}-${depth}`}
            position={[side * x * 0.4, -y * 0.15, depth * z * 0.35]}
            material={materials.goldPin}
          >
            <boxGeometry args={[x * 0.12, y * 0.12, z * 0.16]} />
          </mesh>
        ))
      )}
    </group>
  );
}

export function PcbHeaderPins({
  count,
  x,
  y,
  spread,
  pinRadius,
  pinLength,
  materials,
}: {
  count: number;
  x: number;
  y: number;
  spread: number;
  pinRadius: number;
  pinLength: number;
  materials: PcbMaterials;
}) {
  return (
    <group>
      {Array.from({ length: count }, (_, i) => {
        const z = -spread / 2 + (i / Math.max(1, count - 1)) * spread;
        return (
          <group key={i} position={[x, y, z]}>
            <mesh
              material={materials.goldPin}
              castShadow
              rotation={[0, 0, Math.PI / 2]}
            >
              <cylinderGeometry args={[pinRadius, pinRadius, pinLength, 12]} />
            </mesh>
            <mesh
              position={[pinLength * 0.4, 0, 0]}
              material={materials.silver}
              rotation={[0, 0, Math.PI / 2]}
            >
              <cylinderGeometry
                args={[pinRadius * 0.65, pinRadius * 0.65, pinLength * 0.12, 10]}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export function GenericElectronicModuleGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: {
  size: [number, number, number];
  color: string;
  selected?: boolean;
  preview?: boolean;
}) {
  const [length, height, width] = size;
  const safeL = Math.max(0.005, length);
  const safeH = Math.max(0.002, height);
  const safeW = Math.max(0.005, width);
  return (
    <group>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[safeL, safeH, safeW]} />
        <meshStandardMaterial
          color={selected ? "#fbbf24" : color}
          metalness={0.3}
          roughness={0.55}
          transparent={preview}
          opacity={preview ? 0.48 : 1}
        />
      </mesh>
      <mesh
        position={[0, safeH * 0.5 + 0.0025, -safeW * 0.25]}
        castShadow
      >
        <boxGeometry
          args={[safeL * 0.68, 0.005, Math.max(0.004, safeW * 0.16)]}
        />
        <meshStandardMaterial
          color="#f59e0b"
          metalness={0.7}
          roughness={0.3}
          transparent={preview}
          opacity={preview ? 0.48 : 1}
        />
      </mesh>
      {selected && (
        <mesh>
          <boxGeometry args={[safeL * 1.04, safeH * 1.1, safeW * 1.04]} />
          <meshBasicMaterial color="#fbbf24" wireframe transparent opacity={0.7} />
        </mesh>
      )}
    </group>
  );
}

export function DcGearMotorGraphics({
  size,
  housingColor,
  preview = false,
  selected = false,
}: {
  size: [number, number, number];
  housingColor: string;
  preview?: boolean;
  selected?: boolean;
}) {
  const [length, height, width] = size;
  const radius = Math.min(height, width);
  const opacity = preview ? 0.48 : 1;

  const motorRadius = radius * 0.34;
  const gearboxRadius = radius * 0.43;
  const shaftRadius = radius * 0.105;
  const motorLength = length * 0.43;
  const gearboxLength = length * 0.37;
  const shaftLength = length * 0.58;

  const metallic = "#b9c2ca";
  const darkMetal = "#6b7783";
  const yellow = housingColor || "#d4a64a";
  const materialProps = { transparent: preview, opacity };

  const wireDefs = useMemo(() => {
    const specs = [
      {
        color: "#b91c1c",
        points: [
          [-length * 0.39, radius * 0.1, 0],
          [-length * 0.46, radius * 0.2, 0],
          [-length * 0.5, radius * 0.3, 0],
          [-length * 0.54, radius * 0.34, 0],
        ],
      },
      {
        color: "#1e293b",
        points: [
          [-length * 0.39, -radius * 0.1, 0],
          [-length * 0.46, -radius * 0.18, 0],
          [-length * 0.5, -radius * 0.28, 0],
          [-length * 0.54, -radius * 0.32, 0],
        ],
      },
    ];
    return specs.map((wire) => ({
      color: wire.color,
      curve: new THREE.CatmullRomCurve3(
        wire.points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
      ),
    }));
  }, [length, radius]);

  return (
    <group>
      <mesh
        position={[-length * 0.19, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[motorRadius, motorRadius, motorLength, 40]} />
        <meshStandardMaterial
          color={metallic}
          metalness={0.82}
          roughness={0.32}
          emissive={selected ? "#51401d" : "#000000"}
          emissiveIntensity={selected ? 0.12 : 0}
          {...materialProps}
        />
      </mesh>
      <mesh
        position={[-length * 0.405, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
      >
        <cylinderGeometry
          args={[motorRadius * 0.91, motorRadius * 0.91, length * 0.035, 32]}
        />
        <meshStandardMaterial
          color="#929ca5"
          metalness={0.78}
          roughness={0.4}
          {...materialProps}
        />
      </mesh>
      <mesh position={[length * 0.015, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry
          args={[motorRadius * 0.98, motorRadius * 0.98, length * 0.035, 32]}
        />
        <meshStandardMaterial
          color={darkMetal}
          metalness={0.82}
          roughness={0.3}
          {...materialProps}
        />
      </mesh>
      <mesh
        position={[length * 0.18, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[gearboxRadius, gearboxRadius, gearboxLength, 48]} />
        <meshStandardMaterial
          color={yellow}
          metalness={0.28}
          roughness={0.42}
          {...materialProps}
        />
      </mesh>
      <mesh
        position={[-length * 0.02, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
      >
        <cylinderGeometry
          args={[gearboxRadius * 1.07, gearboxRadius * 1.07, length * 0.06, 36]}
        />
        <meshStandardMaterial
          color="#3b4754"
          metalness={0.86}
          roughness={0.3}
          {...materialProps}
        />
      </mesh>
      <RoundedBox
        args={[
          length * 0.34,
          Math.max(0.014, height * 0.5 - gearboxRadius * 0.85),
          gearboxRadius * 2.04,
        ]}
        position={[
          length * 0.02,
          -height * 0.5 +
            Math.max(0.014, height * 0.5 - gearboxRadius * 0.85) * 0.5,
          0,
        ]}
        radius={0.005}
        smoothness={2}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#334155"
          metalness={0.82}
          roughness={0.34}
          {...materialProps}
        />
      </RoundedBox>
      <mesh position={[length * 0.005, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry
          args={[gearboxRadius * 0.96, gearboxRadius * 0.96, length * 0.035, 40]}
        />
        <meshStandardMaterial color="#d6c58b" roughness={0.52} {...materialProps} />
      </mesh>
      <mesh
        position={[length * 0.365, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
      >
        <cylinderGeometry
          args={[gearboxRadius * 1.04, gearboxRadius * 1.04, length * 0.075, 48]}
        />
        <meshStandardMaterial color="#e5d6a5" roughness={0.48} {...materialProps} />
      </mesh>
      <mesh position={[length * 0.405, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[gearboxRadius * 0.89, radius * 0.025, 8, 40]} />
        <meshStandardMaterial color="#c6b780" roughness={0.45} {...materialProps} />
      </mesh>
      <mesh position={[length * 0.425, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry
          args={[shaftRadius * 2.1, shaftRadius * 2.1, length * 0.075, 32]}
        />
        <meshStandardMaterial
          color="#9da7af"
          metalness={0.9}
          roughness={0.25}
          {...materialProps}
        />
      </mesh>
      <mesh
        position={[length * 0.465, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
      >
        <cylinderGeometry
          args={[shaftRadius * 3.5, shaftRadius * 3.5, length * 0.075, 6]}
        />
        <meshStandardMaterial
          color="#aeb7be"
          metalness={0.92}
          roughness={0.28}
          {...materialProps}
        />
      </mesh>
      <mesh position={[length * 0.505, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry
          args={[shaftRadius * 1.65, shaftRadius * 1.65, length * 0.025, 32]}
        />
        <meshStandardMaterial
          color="#737e87"
          metalness={0.95}
          roughness={0.2}
          {...materialProps}
        />
      </mesh>
      <mesh
        position={[length * 0.505 + shaftLength * 0.5, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
      >
        <cylinderGeometry args={[shaftRadius, shaftRadius, shaftLength, 32]} />
        <meshStandardMaterial
          color="#dce3e8"
          metalness={0.96}
          roughness={0.18}
          {...materialProps}
        />
      </mesh>
      <mesh
        position={[length * 0.99, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
      >
        <cylinderGeometry
          args={[shaftRadius * 1.65, shaftRadius * 1.65, length * 0.08, 24]}
        />
        <meshStandardMaterial
          color="#4b5563"
          metalness={0.88}
          roughness={0.25}
          {...materialProps}
        />
      </mesh>
      <mesh
        position={[length * 0.505 + shaftLength, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
      >
        <cylinderGeometry
          args={[shaftRadius * 0.98, shaftRadius, length * 0.035, 32]}
        />
        <meshStandardMaterial
          color="#e0e5e9"
          metalness={0.96}
          roughness={0.16}
          {...materialProps}
        />
      </mesh>
      {[-1, 1].flatMap((y) =>
        [-1, 1].map((z) => (
          <mesh
            key={`gear-screw-${y}-${z}`}
            position={[
              length * 0.407,
              y * gearboxRadius * 0.68,
              z * gearboxRadius * 0.68,
            ]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry
              args={[radius * 0.045, radius * 0.045, 0.018, 12]}
            />
            <meshStandardMaterial
              color="#727b82"
              metalness={0.9}
              roughness={0.28}
              {...materialProps}
            />
          </mesh>
        ))
      )}
      {[-1, 1].map((side) => (
        <RoundedBox
          key={`vent-${side}`}
          args={[motorLength * 0.45, radius * 0.025, radius * 0.018]}
          position={[-length * 0.2, side * motorRadius * 0.99, 0]}
          radius={0.005}
          smoothness={2}
        >
          <meshStandardMaterial
            color="#69747d"
            metalness={0.7}
            roughness={0.4}
            {...materialProps}
          />
        </RoundedBox>
      ))}
      {wireDefs.map((wire, index) => (
        <mesh key={`wire-${index}`} castShadow>
          <tubeGeometry args={[wire.curve, 20, radius * 0.022, 8, false]} />
          <meshStandardMaterial color={wire.color} roughness={0.62} {...materialProps} />
        </mesh>
      ))}
    </group>
  );
}

export function WheelBaseGraphics({
  radius,
  width,
  color,
  preview = false,
  selected = false,
  variant = "rubber",
}: {
  radius: number;
  width: number;
  color: string;
  preview?: boolean;
  selected?: boolean;
  variant?: "rubber" | "heavy" | "grip" | "omni";
}) {
  const opacity = preview ? 0.48 : 1;
  const omni = variant === "omni";
  const grip = variant === "grip";
  const heavy = variant === "heavy";
  const treadCount = heavy ? 20 : grip ? 30 : 22;
  const rubberColor = preview ? "#9aa8b6" : color;
  const treadColor = grip ? "#292f36" : heavy ? "#343b43" : "#414750";
  const rollerRadius = radius * 0.105;
  const hubRadius = radius * 0.32;
  const materialProps = { transparent: preview, opacity };

  return (
    <group>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[radius, radius, width, 64]} />
        <meshStandardMaterial
          color={rubberColor}
          metalness={0.02}
          roughness={0.88}
          {...materialProps}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={`sidewall-${side}`} position={[side * width * 0.49, 0, 0]}>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[radius * 0.83, radius * 0.035, 10, 64]} />
            <meshStandardMaterial color={rubberColor} roughness={0.92} {...materialProps} />
          </mesh>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[radius * 0.59, radius * 0.018, 8, 48]} />
            <meshStandardMaterial color={treadColor} roughness={0.9} {...materialProps} />
          </mesh>
        </group>
      ))}
      {!omni &&
        Array.from({ length: treadCount }, (_, index) => {
          const angle = (index / treadCount) * Math.PI * 2;
          const treadDepth = heavy
            ? radius * 0.17
            : grip
              ? radius * 0.13
              : radius * 0.085;
          const treadLength = heavy
            ? radius * 0.2
            : grip
              ? radius * 0.14
              : radius * 0.11;
          const treadWidth = heavy ? width * 0.92 : width * 0.88;
          const treadPosition: [number, number, number] = [
            0,
            Math.sin(angle) * radius * 0.96,
            Math.cos(angle) * radius * 0.96,
          ];
          return (
            <group
              key={`tread-${index}`}
              position={treadPosition}
              rotation={[angle + Math.PI / 2, 0, 0]}
            >
              {grip ? (
                <>
                  <RoundedBox
                    args={[treadWidth * 0.48, treadDepth, treadLength]}
                    position={[-width * 0.23, 0, 0]}
                    rotation={[0, 0, -0.25]}
                    radius={radius * 0.025}
                    smoothness={3}
                    castShadow
                  >
                    <meshStandardMaterial color={treadColor} roughness={0.95} {...materialProps} />
                  </RoundedBox>
                  <RoundedBox
                    args={[treadWidth * 0.48, treadDepth, treadLength]}
                    position={[width * 0.23, 0, 0]}
                    rotation={[0, 0, 0.25]}
                    radius={radius * 0.025}
                    smoothness={3}
                    castShadow
                  >
                    <meshStandardMaterial color={treadColor} roughness={0.95} {...materialProps} />
                  </RoundedBox>
                </>
              ) : (
                <RoundedBox
                  args={[treadWidth, treadDepth, treadLength]}
                  radius={radius * 0.025}
                  smoothness={3}
                  castShadow
                >
                  <meshStandardMaterial color={treadColor} roughness={0.94} {...materialProps} />
                </RoundedBox>
              )}
            </group>
          );
        })}
      {omni &&
        Array.from({ length: 12 }, (_, index) => {
          const angle = (index / 12) * Math.PI * 2;
          const rollerAngle = Math.PI / 4;
          const axis = new THREE.Vector3(
            Math.cos(rollerAngle),
            Math.sin(rollerAngle) * Math.cos(angle),
            -Math.sin(rollerAngle) * Math.sin(angle)
          ).normalize();
          const quaternion = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            axis
          );
          return (
            <group
              key={`omni-roller-${index}`}
              position={[
                0,
                Math.sin(angle) * radius * 0.91,
                Math.cos(angle) * radius * 0.91,
              ]}
              quaternion={quaternion}
            >
              <mesh castShadow receiveShadow>
                <cylinderGeometry
                  args={[rollerRadius, rollerRadius, width * 0.92, 20]}
                />
                <meshStandardMaterial
                  color={preview ? "#9aa8b6" : "#242b32"}
                  metalness={0.04}
                  roughness={0.82}
                  {...materialProps}
                />
              </mesh>
              {[-1, 1].map((side) => (
                <mesh
                  key={`roller-cap-${side}`}
                  position={[0, side * width * 0.46, 0]}
                  rotation={[Math.PI / 2, 0, 0]}
                >
                  <cylinderGeometry
                    args={[
                      rollerRadius * 0.7,
                      rollerRadius * 0.7,
                      width * 0.035,
                      12,
                    ]}
                  />
                  <meshStandardMaterial
                    color="#89949e"
                    metalness={0.65}
                    roughness={0.4}
                    {...materialProps}
                  />
                </mesh>
              ))}
            </group>
          );
        })}
      {[-1, 1].map((side) => (
        <group key={`rim-${side}`} position={[side * width * 0.48, 0, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
            <cylinderGeometry args={[radius * 0.58, radius * 0.58, width * 0.075, 48]} />
            <meshStandardMaterial
              color="#768491"
              metalness={0.86}
              roughness={0.28}
              emissive={selected ? "#0284c7" : "#000000"}
              emissiveIntensity={selected ? 0.25 : 0}
              {...materialProps}
            />
          </mesh>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[radius * 0.52, radius * 0.035, 10, 48]} />
            <meshStandardMaterial
              color="#aeb9c3"
              metalness={0.88}
              roughness={0.28}
              {...materialProps}
            />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[hubRadius, hubRadius, width * 0.1, 32]} />
            <meshStandardMaterial
              color="#87939e"
              metalness={0.9}
              roughness={0.28}
              {...materialProps}
            />
          </mesh>
          <mesh
            position={[side * width * 0.095, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[radius * 0.17, radius * 0.17, width * 0.1, 32]} />
            <meshStandardMaterial
              color="#cbd5df"
              metalness={0.94}
              roughness={0.2}
              {...materialProps}
            />
          </mesh>
          <mesh
            position={[side * width * 0.15, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry
              args={[radius * 0.075, radius * 0.075, width * 0.025, 24]}
            />
            <meshStandardMaterial
              color="#35414c"
              metalness={0.72}
              roughness={0.35}
              {...materialProps}
            />
          </mesh>
          {Array.from({ length: 6 }, (_, index) => {
            const angle = (index / 6) * Math.PI * 2;
            return (
              <mesh
                key={`hub-bolt-${index}`}
                position={[
                  side * width * 0.085,
                  Math.sin(angle) * radius * 0.4,
                  Math.cos(angle) * radius * 0.4,
                ]}
                rotation={[0, 0, Math.PI / 2]}
                castShadow
              >
                <cylinderGeometry
                  args={[radius * 0.045, radius * 0.045, width * 0.055, 6]}
                />
                <meshStandardMaterial
                  color="#e0e6ec"
                  metalness={0.94}
                  roughness={0.22}
                  {...materialProps}
                />
              </mesh>
            );
          })}
        </group>
      ))}
    </group>
  );
}

export function BatteryCaseScrew({
  position,
  scale,
}: {
  position: [number, number, number];
  scale: number;
}) {
  return (
    <group position={position}>
      <mesh>
        <cylinderGeometry args={[scale, scale, scale * 0.22, 12]} />
        <meshStandardMaterial color="#aab2bc" metalness={0.9} roughness={0.24} />
      </mesh>
      <mesh position={[0, scale * 0.12, 0]}>
        <boxGeometry args={[scale * 1.1, scale * 0.08, scale * 0.16]} />
        <meshStandardMaterial color="#303741" />
      </mesh>
    </group>
  );
}

export function BatteryLabelPlate({
  length,
  height,
  width,
  label,
  specs,
  surfaceY,
  badgeLengthRatio,
  badgeWidthRatio,
  createTexture,
}: {
  length: number;
  height: number;
  width: number;
  label: string;
  specs: string;
  surfaceY: number;
  badgeLengthRatio: number;
  badgeWidthRatio: number;
  createTexture: (label: string, specs: string) => THREE.CanvasTexture | null;
}) {
  const texture = useMemo(
    () => createTexture(label, specs),
    [createTexture, label, specs]
  );

  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    textureRef.current = texture;
    return () => {
      textureRef.current = null;
      Promise.resolve().then(() => {
        if (texture && textureRef.current !== texture) texture.dispose();
      });
    };
  }, [texture]);

  return (
    <group>
      <RoundedBox
        args={[
          length * badgeLengthRatio,
          height * 0.02,
          width * badgeWidthRatio,
        ]}
        position={[0, surfaceY + height * 0.01, 0]}
        radius={Math.min(height, width) * 0.018}
        smoothness={3}
      >
        <meshStandardMaterial color="#141b24" metalness={0.12} roughness={0.72} />
      </RoundedBox>
      {texture && (
        <mesh
          position={[0, surfaceY + height * 0.04, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry
            args={[length * badgeLengthRatio, width * badgeWidthRatio]}
          />
          <meshBasicMaterial
            map={texture}
            transparent
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      )}
    </group>
  );
}

export function BatteryLeadsAndXt60({
  safeLength,
  safeHeight,
  safeWidth,
  selected,
}: {
  safeLength: number;
  safeHeight: number;
  safeWidth: number;
  selected: boolean;
}) {
  const minDimension = Math.min(safeHeight, safeWidth);
  const redWire = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(safeLength * 0.38, safeHeight * 0.08, -safeWidth * 0.19),
        new THREE.Vector3(safeLength * 0.48, safeHeight * 0.25, -safeWidth * 0.26),
        new THREE.Vector3(safeLength * 0.63, safeHeight * 0.29, -safeWidth * 0.3),
        new THREE.Vector3(safeLength * 0.77, safeHeight * 0.15, -safeWidth * 0.26),
      ]),
    [safeLength, safeHeight, safeWidth]
  );
  const blackWire = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(safeLength * 0.38, safeHeight * 0.08, safeWidth * 0.19),
        new THREE.Vector3(safeLength * 0.48, safeHeight * 0.25, safeWidth * 0.26),
        new THREE.Vector3(safeLength * 0.63, safeHeight * 0.29, safeWidth * 0.3),
        new THREE.Vector3(safeLength * 0.77, safeHeight * 0.15, safeWidth * 0.26),
      ]),
    [safeLength, safeHeight, safeWidth]
  );
  const wireRadius = minDimension * 0.027;

  return (
    <>
      {selected && (
        <RoundedBox
          args={[safeLength * 1.012, safeHeight * 1.012, safeWidth * 1.012]}
          radius={minDimension * 0.11}
          smoothness={5}
        >
          <meshBasicMaterial
            color="#fbbf24"
            wireframe
            transparent
            opacity={0.18}
          />
        </RoundedBox>
      )}
      <mesh castShadow>
        <tubeGeometry args={[redWire, 40, wireRadius, 10, false]} />
        <meshStandardMaterial color="#e52c2c" roughness={0.36} />
      </mesh>
      <mesh castShadow>
        <tubeGeometry args={[blackWire, 40, wireRadius, 10, false]} />
        <meshStandardMaterial color="#111820" roughness={0.4} />
      </mesh>
      <group position={[safeLength * 0.78, safeHeight * 0.12, 0]}>
        <RoundedBox
          args={[safeLength * 0.15, safeHeight * 0.25, safeWidth * 0.34]}
          radius={minDimension * 0.07}
          smoothness={5}
          castShadow
        >
          <meshStandardMaterial color="#f3bd16" metalness={0.12} roughness={0.32} />
        </RoundedBox>
        <RoundedBox
          args={[safeLength * 0.018, safeHeight * 0.19, safeWidth * 0.3]}
          position={[safeLength * 0.085, 0, 0]}
          radius={minDimension * 0.035}
          smoothness={4}
        >
          <meshStandardMaterial color="#c99408" roughness={0.38} />
        </RoundedBox>
        {[-1, 1].map((side) => (
          <group
            key={side}
            position={[safeLength * 0.1, 0, side * safeWidth * 0.075]}
          >
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry
                args={[
                  minDimension * 0.052,
                  minDimension * 0.052,
                  safeLength * 0.012,
                  20,
                ]}
              />
              <meshStandardMaterial color="#c0a66c" metalness={0.92} roughness={0.22} />
            </mesh>
            <mesh
              position={[safeLength * 0.008, 0, 0]}
              rotation={[0, 0, Math.PI / 2]}
            >
              <cylinderGeometry
                args={[
                  minDimension * 0.033,
                  minDimension * 0.033,
                  safeLength * 0.01,
                  20,
                ]}
              />
              <meshStandardMaterial color="#171e28" metalness={0.65} roughness={0.3} />
            </mesh>
          </group>
        ))}
      </group>
    </>
  );
}
