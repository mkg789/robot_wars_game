import type { HardwareGraphicsProps } from "../../../../contracts";
import { GenericElectronicModuleGraphics } from "../../../../shared/graphicsPrimitives";

export function Tb6612DualDcGraphics({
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
