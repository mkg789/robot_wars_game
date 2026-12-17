import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

export interface PcbMaterials {
  darkHousing: THREE.MeshStandardMaterial;
  turretBody: THREE.MeshStandardMaterial;
  opticalLens: THREE.MeshPhysicalMaterial;
  bluePcb: THREE.MeshStandardMaterial;
  navyPcb: THREE.MeshStandardMaterial;
  redPcb: THREE.MeshStandardMaterial;
  icEpoxy: THREE.MeshPhysicalMaterial;
  goldPin: THREE.MeshStandardMaterial;
  transducerMetal: THREE.MeshStandardMaterial;
  transducerGrille: THREE.MeshStandardMaterial;
  silver: THREE.MeshStandardMaterial;
  whiteSilk: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  led: THREE.MeshStandardMaterial;
  black: THREE.MeshStandardMaterial;
}

export function createPcbMaterials(): PcbMaterials {
  return {
    darkHousing: new THREE.MeshStandardMaterial({
      color: "#172033",
      roughness: 0.38,
      metalness: 0.48,
    }),
    turretBody: new THREE.MeshStandardMaterial({
      color: "#0b1220",
      roughness: 0.28,
      metalness: 0.62,
    }),
    opticalLens: new THREE.MeshPhysicalMaterial({
      color: "#020617",
      roughness: 0.06,
      metalness: 0.25,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
    }),
    bluePcb: new THREE.MeshStandardMaterial({
      color: "#075985",
      roughness: 0.62,
      metalness: 0.08,
    }),
    navyPcb: new THREE.MeshStandardMaterial({
      color: "#1e40af",
      roughness: 0.58,
      metalness: 0.08,
    }),
    redPcb: new THREE.MeshStandardMaterial({
      color: "#991b1b",
      roughness: 0.58,
      metalness: 0.08,
    }),
    icEpoxy: new THREE.MeshPhysicalMaterial({
      color: "#18181b",
      roughness: 0.3,
      metalness: 0.12,
      clearcoat: 0.8,
      clearcoatRoughness: 0.18,
    }),
    goldPin: new THREE.MeshStandardMaterial({
      color: "#fbbf24",
      roughness: 0.22,
      metalness: 0.92,
    }),
    transducerMetal: new THREE.MeshStandardMaterial({
      color: "#cbd5e1",
      roughness: 0.2,
      metalness: 0.94,
    }),
    transducerGrille: new THREE.MeshStandardMaterial({
      color: "#1e293b",
      roughness: 0.5,
      metalness: 0.55,
    }),
    silver: new THREE.MeshStandardMaterial({
      color: "#94a3b8",
      roughness: 0.25,
      metalness: 0.9,
    }),
    whiteSilk: new THREE.MeshStandardMaterial({
      color: "#e2e8f0",
      roughness: 0.8,
      metalness: 0,
    }),
    copper: new THREE.MeshStandardMaterial({
      color: "#b87333",
      roughness: 0.35,
      metalness: 0.85,
    }),
    led: new THREE.MeshStandardMaterial({
      color: "#22c55e",
      emissive: "#16a34a",
      emissiveIntensity: 1.2,
      roughness: 0.2,
    }),
    black: new THREE.MeshStandardMaterial({
      color: "#020617",
      roughness: 0.32,
      metalness: 0.25,
    }),
  };
}

/**
 * Defers Three.js resource disposal by one microtask and skips disposal if React 18
 * StrictMode immediately re-mounts the component with the same memoized resource.
 */
export function useDeferredResourceCleanup<T>(
  resource: T,
  dispose: (item: T) => void
): void {
  const activeRef = useRef<T | null>(null);
  const disposeRef = useRef(dispose);
  disposeRef.current = dispose;

  useEffect(() => {
    activeRef.current = resource;
    return () => {
      activeRef.current = null;
      Promise.resolve().then(() => {
        if (activeRef.current !== resource) {
          disposeRef.current(resource);
        }
      });
    };
  }, [resource]);
}

export function usePcbMaterials(): PcbMaterials {
  const materials = useMemo(() => createPcbMaterials(), []);
  useDeferredResourceCleanup(materials, (mats) => {
    Object.values(mats).forEach((m) => m.dispose());
  });
  return materials;
}
