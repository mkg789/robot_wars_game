import type { HardwareAssetManifest } from "../../../../../contracts";

/**
 * Asset manifest for 2212 Brushless Outrunner.
 * Uses calibrated procedural Three.js geometry; set `modelKind: "gltf"` and
 * provide `meshRef` if attaching an optional CAD/GLB override mesh later.
 */
export const BRUSHLESS_2212_OUTRUNNER_ASSET_MANIFEST: HardwareAssetManifest = {
  modelKind: "procedural",
  tags: ["motor", "brushless", "outrunner", "2212", "3-phase", "actuator"],
};
