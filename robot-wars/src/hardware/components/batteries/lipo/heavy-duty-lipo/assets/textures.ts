import { CanvasTexture, SRGBColorSpace } from "three";

export const HEAVY_DUTY_LIPO_ASSET_MANIFEST = {
  modelKind: "procedural" as const,
  textureIds: ["heavy-duty-lipo-label"],
  tags: ["battery", "lipo", "4s", "14.8v", "xt60"],
};

export function createHeavyDutyLipoLabelTexture(
  label: string,
  specs: string
): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  if (!context) return null;

  context.fillStyle = "#141b24";
  context.strokeStyle = "#657181";
  context.lineWidth = 8;
  const inset = 24;
  const right = canvas.width - inset;
  const bottom = canvas.height - inset;
  const radius = 36;
  context.beginPath();
  context.moveTo(inset + radius, inset);
  context.lineTo(right - radius, inset);
  context.arcTo(right, inset, right, inset + radius, radius);
  context.lineTo(right, bottom - radius);
  context.arcTo(right, bottom, right - radius, bottom, radius);
  context.lineTo(inset + radius, bottom);
  context.arcTo(inset, bottom, inset, bottom - radius, radius);
  context.lineTo(inset, inset + radius);
  context.arcTo(inset, inset, inset + radius, inset, radius);
  context.closePath();
  context.fill();
  context.stroke();

  context.fillStyle = "#f59e0b";
  context.fillRect(64, 72, 896, 16);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#f8fafc";
  context.font = "bold 104px Arial";
  context.fillText(label.toUpperCase(), 512, 196, 900);
  context.fillStyle = "#cbd5e1";
  context.font = "bold 48px Arial";
  context.fillText(specs, 512, 322, 900);
  context.fillStyle = "#94a3b8";
  context.font = "32px Arial";
  context.fillText("CAUTION | RW POWER", 512, 420, 900);

  const labelTexture = new CanvasTexture(canvas);
  labelTexture.colorSpace = SRGBColorSpace;
  labelTexture.needsUpdate = true;
  return labelTexture;
}
