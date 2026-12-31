import type { HardwareGraphicsProps } from "../../../../contracts";
import { Brushless2212OutrunnerGraphics } from "../brushless-2212-outrunner/Component.graphics";

/**
 * Procedural 3D graphics for the compact 2205 2300KV FPV brushless motor.
 * Shares the calibrated axial +X shaft & inward +Y U/V/W exit geometry of 2212.
 */
export function Brushless22052300kvGraphics(props: HardwareGraphicsProps) {
  return (
    <Brushless2212OutrunnerGraphics
      {...props}
      color={props.color || "#2563eb"}
    />
  );
}
