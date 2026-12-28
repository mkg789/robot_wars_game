import type { HardwareGraphicsProps } from "../../../../contracts";
import { PropellerGraphics } from "../../../../shared/dronePrimitives";

export function Prop5045CcwGraphics(props: HardwareGraphicsProps) {
  return <PropellerGraphics {...props} bladeCount={3} spinDirection="ccw" />;
}
