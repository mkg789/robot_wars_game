import type { HardwareGraphicsProps } from "../../../../contracts";
import { DcGearMotorGraphics } from "../../../../shared/graphicsPrimitives";

export function StandardDcGraphics({
  size,
  color,
  preview,
  selected,
}: HardwareGraphicsProps) {
  return (
    <DcGearMotorGraphics
      size={size}
      housingColor={color}
      preview={preview}
      selected={selected}
    />
  );
}
