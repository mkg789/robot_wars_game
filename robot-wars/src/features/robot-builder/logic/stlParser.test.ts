import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { useRobotStore } from "../../../store/robotStore";
import { buildCustomCollisionConfig, resolveImportedEngineeringProperties } from "./customCollision";
import { getPartBoxExtents } from "./geometryAdapters";
import {
  clearMeshAssets,
  getMeshAssetRecord,
  registerParsedStlAsset,
  releaseMeshAsset,
} from "./meshAssetRegistry";
import {
  MAX_STL_TRIANGLES,
  buildBinaryStlBuffer,
  computeLocalStlExtents,
  computeTransformedStlExtents,
  inspectStlGeometry,
  parseStlArrayBuffer,
} from "./stlParser";

function createBoxTriangles(
  lx: number,
  hy: number,
  wz: number,
  offset: readonly [number, number, number] = [0, 0, 0]
) {
  const hx = lx / 2;
  const hy2 = hy / 2;
  const hz = wz / 2;
  const [ox, oy, oz] = offset;
  const p = [
    [ox - hx, oy - hy2, oz - hz],
    [ox + hx, oy - hy2, oz - hz],
    [ox + hx, oy + hy2, oz - hz],
    [ox - hx, oy + hy2, oz - hz],
    [ox - hx, oy - hy2, oz + hz],
    [ox + hx, oy - hy2, oz + hz],
    [ox + hx, oy + hy2, oz + hz],
    [ox - hx, oy + hy2, oz + hz],
  ] as const;

  return [
    [p[0], p[2], p[1]],
    [p[0], p[3], p[2]],
    [p[4], p[5], p[6]],
    [p[4], p[6], p[7]],
    [p[0], p[1], p[5]],
    [p[0], p[5], p[4]],
    [p[3], p[7], p[6]],
    [p[3], p[6], p[2]],
    [p[0], p[4], p[7]],
    [p[0], p[7], p[3]],
    [p[1], p[2], p[6]],
    [p[1], p[6], p[5]],
  ] as const;
}

describe("stlParser hardening & transform/collision bounds parity", () => {
  beforeEach(() => {
    clearMeshAssets();
    useRobotStore.getState().startNewBuild();
  });

  it("keeps stlParser.ts 100% pure TypeScript with zero Three.js, React, or DOM imports", () => {
    const source = readFileSync(
      path.resolve(__dirname, "stlParser.ts"),
      "utf-8"
    );
    expect(source).not.toMatch(/from\s+["']three["']/);
    expect(source).not.toMatch(/from\s+["']react["']/);
    expect(source).not.toMatch(/\b(window|document|HTMLElement)\b/);
  });

  it("handles binary STL headers starting with 'solid ' without misclassifying as ASCII", () => {
    const tris = createBoxTriangles(200, 100, 50);
    const buf = buildBinaryStlBuffer(
      tris,
      "solid Exported from SolidWorks Binary STL"
    );
    const parsed = parseStlArrayBuffer(buf, "solid-header-binary.stl");
    expect(parsed.inspection.format).toBe("binary");
    expect(parsed.inspection.triangleCount).toBe(12);
    expect(parsed.inspection.isClosedManifold).toBe(true);
    expect(parsed.inspection.rawDimensions[0]).toBeCloseTo(200, 3);
    expect(parsed.inspection.rawDimensions[1]).toBeCloseTo(100, 3);
    expect(parsed.inspection.rawDimensions[2]).toBeCloseTo(50, 3);

    // Truncated binary STL whose header starts with 'solid ' must still reject as truncated binary
    const truncated = buf.slice(0, 100);
    expect(() => parseStlArrayBuffer(truncated, "trunc-solid.stl")).toThrow(
      /Truncated binary STL/i
    );
  });

  it("parses ASCII STLs with CRLF line endings, irregular whitespace, UTF-8 BOM, scientific notation, and zero/missing normals", () => {
    const ascii =
      "\uFEFFsolid   bracket_part\r\n" +
      "  facet normal 0 0 0\r\n" +
      "    outer   loop\r\n" +
      "\t  vertex   1.0e-01   2.5E+00   -5.\r\n" +
      "      vertex  1.1e-01   2.5e+00   -5.0\r\n" +
      "      vertex  1.0e-01   3.5e+00   -5.0\r\n" +
      "    endloop\r\n" +
      "  endfacet\r\n" +
      "  facet\r\n" +
      "    outer loop\r\n" +
      "      vertex  0   0   0\r\n" +
      "      vertex  10  0   0\r\n" +
      "      vertex  0   10  0\r\n" +
      "    endloop\r\n" +
      "  endfacet\r\n" +
      "endsolid bracket_part\r\n";

    const buf = new TextEncoder().encode(ascii).buffer;
    const parsed = parseStlArrayBuffer(buf, "crlf-sci.stl");
    expect(parsed.inspection.format).toBe("ascii");
    expect(parsed.inspection.triangleCount).toBe(2);
    expect(parsed.inspection.isValidGeometry).toBe(true);

    // Geometric unit normals computed even when facet normal was 0 0 0 or omitted
    const n0 = Math.hypot(
      parsed.normals[0],
      parsed.normals[1],
      parsed.normals[2]
    );
    const n1 = Math.hypot(
      parsed.normals[9],
      parsed.normals[10],
      parsed.normals[11]
    );
    expect(n0).toBeCloseTo(1, 5);
    expect(n1).toBeCloseTo(1, 5);
  });

  it("rejects empty meshes, truncated buffers, malformed facets, and unreasonable triangle counts", () => {
    expect(() => parseStlArrayBuffer(new ArrayBuffer(0), "empty.stl")).toThrow();
    expect(() => parseStlArrayBuffer(new ArrayBuffer(40), "short.stl")).toThrow();

    // Binary with 0 triangles
    const zeroBin = new ArrayBuffer(84);
    new DataView(zeroBin).setUint32(80, 0, true);
    expect(() => parseStlArrayBuffer(zeroBin, "zero.stl")).toThrow(/0 triangles/i);

    // Unreasonable triangle count (memory exhaustion guard)
    const hugeHeader = new ArrayBuffer(84);
    new DataView(hugeHeader).setUint32(80, MAX_STL_TRIANGLES + 1, true);
    expect(() => parseStlArrayBuffer(hugeHeader, "huge.stl")).toThrow(
      /exceeds maximum/i
    );

    // Empty ASCII STL
    const emptyAscii = new TextEncoder().encode("solid empty\r\nendsolid empty\r\n").buffer;
    expect(() => parseStlArrayBuffer(emptyAscii, "empty-ascii.stl")).toThrow(
      /0 triangles/i
    );

    // Truncated ASCII STL mid-facet
    const truncAscii = new TextEncoder().encode(
      "solid cut\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\n"
    ).buffer;
    expect(() => parseStlArrayBuffer(truncAscii, "cut.stl")).toThrow();

    // ASCII facet with invalid vertex count (quad)
    const quadAscii = new TextEncoder().encode(
      "solid quad\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 1 1 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid quad"
    ).buffer;
    expect(() => parseStlArrayBuffer(quadAscii, "quad.stl")).toThrow();
  });

  it("sanitizes NaN/Infinity coordinates and degenerate zero-length normals safely", () => {
    const raw = new Float32Array([
      0, 0, 0,
      10, 0, 0,
      0, 10, 0,
      Number.NaN, 1, Number.POSITIVE_INFINITY,
      2, 2, 2,
      3, 3, 3,
      // Degenerate collinear triangle
      0, 0, 0,
      1, 0, 0,
      2, 0, 0,
    ]);
    const { normals, inspection } = inspectStlGeometry(raw, "corrupt.stl", "binary");
    expect(inspection.isValidGeometry).toBe(false);
    expect(inspection.errors.some((e) => e.includes("NaN or Infinity"))).toBe(true);
    expect(inspection.degenerateTriangleCount).toBe(1);

    // Every position and normal float is finite, and degenerate/corrupt normals are non-zero unit fallback
    for (let i = 0; i < raw.length; i++) {
      expect(Number.isFinite(raw[i])).toBe(true);
    }
    for (let t = 0; t < 3; t++) {
      const i = t * 9;
      const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
      expect(len).toBeCloseTo(1, 5);
    }
  });

  it("centers off-origin STL exports and keeps unit/scale/mirroring extents & collisionConfig synchronized", () => {
    // Exported far from origin: centered at [5000, -2000, 1500] mm with size 400 x 100 x 200 mm
    const tris = createBoxTriangles(400, 100, 200, [5000, -2000, 1500]);
    const parsed = parseStlArrayBuffer(buildBinaryStlBuffer(tris), "off-origin.stl");
    const rec = registerParsedStlAsset(parsed);

    // Centered positions span [-200..200, -50..50, -100..100] around (0, 0, 0)
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < rec.centeredPositions.length; i += 3) {
      minX = Math.min(minX, rec.centeredPositions[i]);
      maxX = Math.max(maxX, rec.centeredPositions[i]);
    }
    expect(minX).toBeCloseTo(-200, 3);
    expect(maxX).toBeCloseTo(200, 3);

    // Unit conversion and negative mirror scale preserve positive extents
    expect(
      computeLocalStlExtents({
        rawDimensions: [400, 100, 200],
        unit: "in",
        scale: [-1, 2, 1],
      })
    ).toEqual([
      expect.closeTo(400 * 0.0254, 4),
      expect.closeTo(100 * 0.0254 * 2, 4),
      expect.closeTo(200 * 0.0254, 4),
    ]);

    expect(
      computeTransformedStlExtents({
        rawDimensions: [400, 100, 200],
        unit: "mm",
        scale: [1, 1, 1],
        orientationRotation: [0, Math.PI / 2, 0],
      })
    ).toEqual([
      expect.closeTo(0.2, 4),
      expect.closeTo(0.1, 4),
      expect.closeTo(0.4, 4),
    ]);

    // Store updateImportedPartConfiguration keeps getPartBoxExtents and collisionConfig in sync
    const store = useRobotStore.getState();
    store.confirmFoundation();
    const initialTransform = {
      unit: "mm" as const,
      unitConfirmed: true,
      scaleMode: "uniform" as const,
      uniformScale: 1,
      nonUniformScale: [1, 1, 1] as const,
      orientationRotation: [0, 0, 0] as const,
      positionOffset: [0, 0, 0] as const,
    };
    const partId = store.importStructuralStl({
      assetId: rec.assetId,
      fileName: "off-origin.stl",
      inspection: parsed.inspection,
      transform: initialTransform,
      engineering: resolveImportedEngineeringProperties({
        inspection: parsed.inspection,
        transform: initialTransform,
        materialId: "aluminum-6061",
        massMode: "estimated-density",
        centerOfMassMode: "calculated",
        inertiaMode: "calculated",
      }),
      collision: buildCustomCollisionConfig({
        mode: "bounding-box",
        extents: [0.4, 0.1, 0.2],
        assetId: rec.assetId,
      }),
    })!;
    releaseMeshAsset(rec.assetId);

    // Switch unit mm -> cm (10x) & uniformScale 1 -> 0.5 (net 5x: [2.0, 0.5, 1.0])
    useRobotStore.getState().updateImportedPartConfiguration(partId, {
      transform: { unit: "cm", uniformScale: 0.5 },
    });
    const updatedPart = useRobotStore
      .getState()
      .parts.find((p) => p.id === partId)!;
    expect(getPartBoxExtents(updatedPart)).toEqual([
      expect.closeTo(2.0, 4),
      expect.closeTo(0.5, 4),
      expect.closeTo(1.0, 4),
    ]);
    expect(updatedPart.collisionConfig!.envelopeSize).toEqual([
      expect.closeTo(2.0, 4),
      expect.closeTo(0.5, 4),
      expect.closeTo(1.0, 4),
    ]);
    expect(getMeshAssetRecord(rec.assetId)).not.toBeNull();
  });
});
