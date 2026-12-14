import { createElement, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as THREE from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CustomMeshModel, {
  CustomMeshModelContent,
  MountingPatternOverlay,
  MountingPatternOverlayContent,
  getSharedInterfaceMarkerResources,
  getSharedMountingPatternResources,
} from "../../../components/viewport/CustomMeshModel";
import { useRobotStore } from "../../../store/robotStore";
import { buildCustomCollisionConfig } from "./customCollision";
import {
  clearMeshAssets,
  getMeshAssetRecord,
  getOrCreateThreeBufferGeometry,
  getRegisteredAssetCount,
  registerParsedStlAsset,
  releaseMeshAsset,
  restoreMeshAssetRecord,
  retainMeshAsset,
  subscribeMeshAssetRegistry,
  syncActiveAssetRefs,
} from "./meshAssetRegistry";
import { buildBinaryStlBuffer, parseStlArrayBuffer } from "./stlParser";

function createTestAsset(assetId = "test-stl-asset") {
  const triangles = [
    [
      [-50, -50, -50],
      [50, -50, -50],
      [50, 50, -50],
    ],
    [
      [-50, -50, 50],
      [50, -50, 50],
      [50, 50, 50],
    ],
  ] as const;
  const parsed = parseStlArrayBuffer(buildBinaryStlBuffer(triangles), `${assetId}.stl`);
  return {
    parsed,
    record: registerParsedStlAsset(parsed, assetId),
  };
}

describe("F1: STL GPU resource lifecycle (meshAssetRegistry & CustomMeshModel)", () => {
  beforeEach(() => {
    clearMeshAssets();
    useRobotStore.getState().startNewBuild();
  });

  it("reuses one cached BufferGeometry across callers and ignores accidental external dispose while retained", () => {
    const { record } = createTestAsset("shared-armor");
    retainMeshAsset(record.assetId);
    expect(getMeshAssetRecord(record.assetId)?.refCount).toBe(2);

    const geomA = getOrCreateThreeBufferGeometry(record.assetId);
    const geomB = getOrCreateThreeBufferGeometry(record.assetId);
    expect(geomA).not.toBeNull();
    expect(geomA).toBe(geomB);

    const protoDisposeSpy = vi.spyOn(THREE.BufferGeometry.prototype, "dispose");
    const onDispose = vi.fn();
    geomA!.addEventListener("dispose", onDispose);

    // Simulate R3F or external consumer calling .dispose() on an individual mesh unmount
    geomA!.dispose();
    expect(onDispose).not.toHaveBeenCalled();
    expect(protoDisposeSpy).not.toHaveBeenCalled();
    expect(getMeshAssetRecord(record.assetId)?.cachedThreeGeometry).toBe(geomA);
    expect(geomA!.getAttribute("position").count).toBeGreaterThan(0);

    // Releasing one consumer preserves the cached geometry for the remaining holder
    releaseMeshAsset(record.assetId);
    expect(getMeshAssetRecord(record.assetId)?.refCount).toBe(1);
    expect(onDispose).not.toHaveBeenCalled();
    expect(protoDisposeSpy).not.toHaveBeenCalled();
    expect(getOrCreateThreeBufferGeometry(record.assetId)).toBe(geomA);

    // Final release disposes the GPU geometry cleanly via the registry
    releaseMeshAsset(record.assetId);
    expect(onDispose).toHaveBeenCalledTimes(1);
    expect(protoDisposeSpy).toHaveBeenCalledTimes(1);
    expect(getMeshAssetRecord(record.assetId)).toBeNull();
    protoDisposeSpy.mockRestore();
  });

  it("intentionally disposes cached BufferGeometry across syncActiveAssetRefs, restoreMeshAssetRecord, and clearMeshAssets", () => {
    const { record: a } = createTestAsset("stl-keep");
    const { record: b } = createTestAsset("stl-drop");

    const geomKeep = getOrCreateThreeBufferGeometry(a.assetId)!;
    const geomDrop = getOrCreateThreeBufferGeometry(b.assetId)!;
    const disposeKeep = vi.fn();
    const disposeDrop = vi.fn();
    geomKeep.addEventListener("dispose", disposeKeep);
    geomDrop.addEventListener("dispose", disposeDrop);

    syncActiveAssetRefs([a.assetId]);
    expect(disposeKeep).not.toHaveBeenCalled();
    expect(disposeDrop).toHaveBeenCalledTimes(1);
    expect(getMeshAssetRecord(b.assetId)).toBeNull();

    // Restoring under the same assetId disposes the previous cached BufferGeometry
    const restored = restoreMeshAssetRecord({
      assetId: a.assetId,
      centeredPositions: a.centeredPositions,
      normals: a.normals,
      inspection: a.inspection,
    });
    expect(disposeKeep).toHaveBeenCalledTimes(1);
    expect(restored.cachedThreeGeometry).toBeNull();

    const geomRestored = getOrCreateThreeBufferGeometry(a.assetId)!;
    expect(geomRestored).not.toBe(geomKeep);
    const disposeRestored = vi.fn();
    geomRestored.addEventListener("dispose", disposeRestored);

    clearMeshAssets();
    expect(disposeRestored).toHaveBeenCalledTimes(1);
    expect(getRegisteredAssetCount()).toBe(0);
  });

  it("preserves shared STL geometry in CustomMeshModel across duplicate part deletion in store", () => {
    const store = useRobotStore.getState();
    store.confirmFoundation();

    const { parsed, record } = createTestAsset("dual-wedge");
    const partId1 = store.importStructuralStl({
      assetId: record.assetId,
      fileName: "dual-wedge.stl",
      inspection: parsed.inspection,
      transform: {
        unit: "mm",
        unitConfirmed: true,
        scaleMode: "uniform",
        uniformScale: 1,
        nonUniformScale: [1, 1, 1],
        orientationRotation: [0, 0, 0],
        positionOffset: [0, 0, 0],
      },
      engineering: {
        materialId: "aluminum-6061",
        materialName: "Aluminum 6061",
        massMode: "user",
        massKg: 1.0,
        centerOfMassMode: "calculated",
        inertiaMode: "calculated",
        provenance: { method: "measured", verified: true, source: "test" },
      },
      collision: buildCustomCollisionConfig({
        mode: "bounding-box",
        extents: [0.1, 0.1, 0.1],
        assetId: record.assetId,
      }),
    })!;
    releaseMeshAsset(record.assetId);

    const partId2 = useRobotStore.getState().duplicatePart(partId1)!;
    expect(partId2).toBeTruthy();

    const sharedGeom = getOrCreateThreeBufferGeometry(record.assetId)!;
    const onDispose = vi.fn();
    sharedGeom.addEventListener("dispose", onDispose);

    // Render CustomMeshModel via React and verify element tree uses shared geometry without disposal
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const html = renderToStaticMarkup(
      createElement(CustomMeshModel, { assetId: record.assetId })
    );
    errSpy.mockRestore();
    expect(html).toContain('metalness="0.62"');
    expect(html).not.toContain("#ef4444");

    const tree = CustomMeshModelContent({ geometry: sharedGeom }) as ReactElement<{
      children: unknown[];
    }>;
    expect(isValidElement(tree)).toBe(true);
    const meshNode = tree.props.children[0] as ReactElement<{
      dispose?: unknown;
      children: ReactElement<{
        object?: unknown;
        attach?: string;
        dispose?: unknown;
      }>[];
    }>;
    // Mesh keeps material auto-disposable while primitive opts cached geometry out of R3F disposal
    expect(meshNode.type).toBe("mesh");
    expect(meshNode.props.dispose).toBeUndefined();
    const primitiveNode = meshNode.props.children[0];
    expect(primitiveNode.type).toBe("primitive");
    expect(primitiveNode.props.object).toBe(sharedGeom);
    expect(primitiveNode.props.attach).toBe("geometry");
    expect(primitiveNode.props.dispose).toBeNull();

    // Delete duplicate instance: shared geometry stays retained & undisposed for remaining part
    useRobotStore.getState().deletePartById(partId2);
    expect(onDispose).not.toHaveBeenCalled();
    expect(getOrCreateThreeBufferGeometry(record.assetId)).toBe(sharedGeom);
  });

  it("disposes and replaces stale BufferGeometry when re-importing under an existing assetId", () => {
    const { record } = createTestAsset("reimport-asset");
    const firstGeom = getOrCreateThreeBufferGeometry(record.assetId)!;
    const onDispose = vi.fn();
    firstGeom.addEventListener("dispose", onDispose);

    const listener = vi.fn();
    const unsubscribe = subscribeMeshAssetRegistry(listener);

    const biggerTris = [
      [
        [-100, -100, -100],
        [100, -100, -100],
        [100, 100, -100],
      ],
    ] as const;
    const updatedParsed = parseStlArrayBuffer(
      buildBinaryStlBuffer(biggerTris),
      "reimport-asset-v2.stl"
    );
    const updatedRecord = registerParsedStlAsset(updatedParsed, record.assetId);

    expect(onDispose).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(updatedRecord.refCount).toBe(1);

    const nextGeom = getOrCreateThreeBufferGeometry(record.assetId)!;
    expect(nextGeom).not.toBe(firstGeom);
    expect(nextGeom.getAttribute("position").count).toBe(3);

    unsubscribe();
  });

  it("notifies subscribed CustomMeshModel & retains asset on async reload hydration", () => {
    const asyncAssetId = "async-hydrated-chassis";

    // Simulate store hydrating part metadata before async STL buffer restoration completes
    const partId = useRobotStore.getState().importStructuralStl({
      assetId: asyncAssetId,
      fileName: "async.stl",
      inspection: {
        fileName: "async.stl",
        format: "binary",
        triangleCount: 2,
        vertexCount: 6,
        degenerateTriangleCount: 0,
        openEdgeCount: 4,
        nonManifoldEdgeCount: 0,
        isClosedManifold: false,
        isValidGeometry: true,
        rawBoundsMin: [0, 0, 0],
        rawBoundsMax: [100, 100, 100],
        rawDimensions: [100, 100, 100],
        rawCentroid: [50, 50, 50],
        rawSignedVolume: 0,
        warnings: [],
        errors: [],
      },
      transform: {
        unit: "mm",
        unitConfirmed: true,
        scaleMode: "uniform",
        uniformScale: 1,
        nonUniformScale: [1, 1, 1],
        orientationRotation: [0, 0, 0],
        positionOffset: [0, 0, 0],
      },
      engineering: {
        materialId: "unknown",
        materialName: "Unknown",
        massMode: "unknown",
        centerOfMassMode: "unknown",
        inertiaMode: "unknown",
        provenance: { method: "unknown" },
      },
      collision: buildCustomCollisionConfig({
        mode: "bounding-box",
        extents: [0.1, 0.1, 0.1],
      }),
    });
    expect(partId).toBeTruthy();

    // Before hydration, CustomMeshModel renders fallback wireframe box
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fallbackHtml = renderToStaticMarkup(
      createElement(CustomMeshModel, { assetId: asyncAssetId })
    );
    expect(fallbackHtml).toContain("#ef4444");

    // Prepare source geometry before subscribing so listener only observes async restore
    const { parsed } = createTestAsset("source-for-async");
    const registryListener = vi.fn();
    const unsub = subscribeMeshAssetRegistry(registryListener);

    // Async IndexedDB / draft restoration populates registry after initial render
    restoreMeshAssetRecord({
      assetId: asyncAssetId,
      centeredPositions: parsed.positions,
      normals: parsed.normals,
      inspection: parsed.inspection,
    });

    expect(registryListener).toHaveBeenCalledTimes(1);
    expect(getMeshAssetRecord(asyncAssetId)?.refCount).toBe(1);

    const hydratedHtml = renderToStaticMarkup(
      createElement(CustomMeshModel, { assetId: asyncAssetId })
    );
    errSpy.mockRestore();
    expect(hydratedHtml).not.toContain("#ef4444");
    expect(hydratedHtml).toContain('metalness="0.62"');

    unsub();
  });

  it("handles preview flags, scale clamping, mirrored winding side, missing normals, and shared marker resources", () => {
    const geomNoNormals = new THREE.BufferGeometry();
    geomNoNormals.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0]), 3)
    );
    const computeSpy = vi.spyOn(geomNoNormals, "computeVertexNormals");

    const previewMirrored = CustomMeshModelContent({
      geometry: geomNoNormals,
      preview: true,
      meshTransform: {
        unit: "m",
        unitConfirmed: true,
        scaleMode: "non-uniform",
        uniformScale: 1,
        nonUniformScale: [-2, 0, 1],
        orientationRotation: [0, 0, 0],
        positionOffset: [0, 0, 0],
      },
      customInterfaces: [
        {
          id: "iface-1",
          label: "Motor",
          kind: "motor-mount",
          interfaceCategory: "motor-mount",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          compatibleWith: ["motor-mount"],
          compatibilityStatus: "compatible",
        },
      ],
      mountingPatterns: [
        {
          id: "pat-1",
          label: "Grid",
          enabled: true,
          type: "grid",
          origin: [0, 0, 0],
          orientation: "top",
          spacingXM: 0.05,
          spacingZM: 0.05,
          boundsLengthM: 0.1,
          boundsWidthM: 0.1,
          holeDiameterM: 0.01,
        },
      ],
    }) as ReactElement<{ children: unknown[] }>;

    expect(computeSpy).toHaveBeenCalledTimes(1);
    const meshNode = previewMirrored.props.children[0] as ReactElement<{
      scale: [number, number, number];
      castShadow: boolean;
      receiveShadow: boolean;
      children: ReactElement[];
    }>;
    expect(meshNode.props.scale).toEqual([-2, 1e-5, 1]);
    expect(meshNode.props.castShadow).toBe(false);
    expect(meshNode.props.receiveShadow).toBe(false);
    const matNode = meshNode.props.children[1] as ReactElement<{
      depthWrite: boolean;
      side: THREE.Side;
    }>;
    expect(matNode.props.depthWrite).toBe(false);
    expect(matNode.props.side).toBe(THREE.DoubleSide);

    // MountingPatternOverlay and customInterfaces share singleton geometry/material instances
    const ifaceMarkers = previewMirrored.props.children[2] as ReactElement<{
      geometry: THREE.BufferGeometry;
      material: THREE.Material;
      dispose: unknown;
    }>[];
    expect(ifaceMarkers[0].props.geometry).toBe(getSharedInterfaceMarkerResources().sphere);
    expect(ifaceMarkers[0].props.material).toBe(
      getSharedInterfaceMarkerResources().materials.motor
    );
    expect(ifaceMarkers[0].props.dispose).toBeNull();

    const overlayA = MountingPatternOverlayContent({
      markers: [{ id: "m1", position: [0, 0.004, 0], diameter: 0.01 }],
    }) as ReactElement<{
      children: ReactElement<{
        geometry: THREE.BufferGeometry;
        material: THREE.Material;
        dispose: unknown;
      }>[];
    }>;
    const overlayB = MountingPatternOverlayContent({
      markers: [{ id: "m2", position: [0.05, 0.004, 0], diameter: 0.012 }],
    }) as ReactElement<{
      children: ReactElement<{
        geometry: THREE.BufferGeometry;
        material: THREE.Material;
        dispose: unknown;
      }>[];
    }>;
    expect(overlayA.props.children[0].props.geometry).toBe(
      getSharedMountingPatternResources().geometry
    );
    expect(overlayA.props.children[0].props.material).toBe(
      getSharedMountingPatternResources().material
    );
    expect(overlayB.props.children[0].props.geometry).toBe(
      overlayA.props.children[0].props.geometry
    );
    expect(overlayB.props.children[0].props.material).toBe(
      overlayA.props.children[0].props.material
    );
    expect(overlayA.props.children[0].props.dispose).toBeNull();

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const overlayHtml = renderToStaticMarkup(
      createElement(MountingPatternOverlay, {
        patterns: [
          {
            id: "pat-2",
            label: "Grid",
            enabled: true,
            type: "grid",
            origin: [0, 0, 0],
            orientation: "top",
            spacingXM: 0.05,
            spacingZM: 0.05,
            boundsLengthM: 0.1,
            boundsWidthM: 0.1,
            holeDiameterM: 0.01,
          },
        ],
      })
    );
    errSpy.mockRestore();
    expect(overlayHtml).toContain("<mesh");

    const orientedTree = CustomMeshModelContent({
      geometry: geomNoNormals,
      meshTransform: {
        unit: "m",
        unitConfirmed: true,
        scaleMode: "uniform",
        uniformScale: 1,
        nonUniformScale: [1, 1, 1],
        orientationRotation: [-Math.PI / 2, 0, Math.PI / 2],
        positionOffset: [0, 0, 0],
      },
      showCollisionOverlay: true,
      collisionConfig: {
        mode: "bounding-box",
        boxes: [{ id: "bbox", center: [0, 0, 0], size: [0.4, 0.1, 0.3] }],
        envelopeSize: [0.4, 0.1, 0.3],
        envelopeCenter: [0, 0, 0],
        planarFootprint: { lengthM: 0.4, widthM: 0.3 },
        isEstimated: false,
      },
    }) as ReactElement<{ children: unknown[] }>;
    const orientedMeshNode = orientedTree.props.children[0] as ReactElement<{
      rotation: [number, number, number];
    }>;
    expect(orientedMeshNode.props.rotation).toEqual([-Math.PI / 2, 0, Math.PI / 2]);

    const skippedOrientTree = CustomMeshModelContent({
      geometry: geomNoNormals,
      applyOrientationRotation: false,
      meshTransform: {
        unit: "m",
        unitConfirmed: true,
        scaleMode: "uniform",
        uniformScale: 1,
        nonUniformScale: [1, 1, 1],
        orientationRotation: [-Math.PI / 2, 0, Math.PI / 2],
        positionOffset: [0, 0, 0],
      },
    }) as ReactElement<{ children: unknown[] }>;
    const skippedMeshNode = skippedOrientTree.props.children[0] as ReactElement<{
      rotation: [number, number, number];
    }>;
    expect(skippedMeshNode.props.rotation).toEqual([0, 0, 0]);

    geomNoNormals.dispose();
  });
});
