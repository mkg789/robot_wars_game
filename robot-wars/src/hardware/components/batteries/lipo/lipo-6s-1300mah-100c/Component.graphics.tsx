import type { HardwareGraphicsProps } from "../../../../contracts";
import { Lipo4s1500mahGraphics } from "../lipo-4s-1500mah-100c/Component.graphics";

/**
 * High-voltage 6S-only 1300 mAh FPV LiPo brick rendered with crimson warning wrap.
 */
export function Lipo6s1300mahGraphics(props: HardwareGraphicsProps) {
  return <Lipo4s1500mahGraphics {...props} color={props.color || "#dc2626"} />;
}
