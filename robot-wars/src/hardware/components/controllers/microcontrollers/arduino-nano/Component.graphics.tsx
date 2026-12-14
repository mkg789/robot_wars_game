import type { HardwareGraphicsProps } from "../../../../contracts";
import { GenericElectronicModuleGraphics } from "../../../../shared/graphicsPrimitives";

export function ArduinoNanoGraphics({
  size,
  color,
  selected,
  preview,
}: HardwareGraphicsProps) {
  return (
    <GenericElectronicModuleGraphics
      size={size}
      color={color}
      selected={selected}
      preview={preview}
    />
  );
}
