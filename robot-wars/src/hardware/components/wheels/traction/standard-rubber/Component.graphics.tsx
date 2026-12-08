import type { HardwareGraphicsProps } from "../../../../contracts";
import { WheelBaseGraphics } from "../../../../shared/graphicsPrimitives";

export function StandardRubberGraphics({
  size,
  color,
  preview,
  selected,
}: HardwareGraphicsProps) {
  const width = Math.max(0.005, size[0]);
  const radius = Math.max(0.005, size[1] / 2);
  return (
    <WheelBaseGraphics
      radius={radius}
      width={width}
      color={color}
      preview={preview}
      selected={selected}
      variant="rubber"
    />
  );
}
