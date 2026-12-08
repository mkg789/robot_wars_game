import type { HardwareGraphicsProps } from "../../../../contracts";
import { ChassisBaseGraphics } from "../../../../shared/chassisPrimitives";

export function StandardRectangularGraphics({
  size,
  color,
  selected,
  preview,
  part,
  proceduralDatumOnly,
}: HardwareGraphicsProps) {
  return (
    <ChassisBaseGraphics
      size={size}
      color={color}
      selected={selected}
      preview={preview}
      proceduralDatumOnly={proceduralDatumOnly}
      mountingPatterns={part?.mountingPatterns}
    />
  );
}
