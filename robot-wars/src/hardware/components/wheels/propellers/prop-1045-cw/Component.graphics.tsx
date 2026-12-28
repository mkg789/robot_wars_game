import type { HardwareGraphicsProps } from "../../../../contracts";
import { PropellerGraphics } from "../../../../shared/dronePrimitives";

export function Prop1045CwGraphics(props: HardwareGraphicsProps) {
  return <PropellerGraphics {...props} bladeCount={2} spinDirection="cw" />;
}
