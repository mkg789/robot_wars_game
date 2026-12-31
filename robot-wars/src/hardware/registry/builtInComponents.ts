import type { HardwareComponentModule } from "../contracts";

// Controllers
import { ArduinoNanoComponent } from "../components/controllers/microcontrollers/arduino-nano";
import { ArduinoUnoComponent } from "../components/controllers/microcontrollers/arduino-uno";
import { Esp32DevkitComponent } from "../components/controllers/microcontrollers/esp32-devkit";
import { RpiPicoComponent } from "../components/controllers/microcontrollers/rpi-pico";
import { Stm32NucleoComponent } from "../components/controllers/microcontrollers/stm32-nucleo";
import { FcF405StackComponent } from "../components/controllers/flight-controllers/fc-f405-stack";

// Sensors
import { LidarRplidarA1Component } from "../components/sensors/distance/lidar-rplidar-a1";
import { UltrasonicHcSr04Component } from "../components/sensors/distance/ultrasonic-hc-sr04";
import { Vl53l0xTofComponent } from "../components/sensors/distance/vl53l0x-tof";
import { QuadratureEncoderComponent } from "../components/sensors/encoders/quadrature-encoder";
import { TempSensorComponent } from "../components/sensors/environmental/temp-sensor";
import { BaroBmp280Component } from "../components/sensors/environmental/baro-bmp280";
import { GpsM8nMastComponent } from "../components/sensors/navigation/gps-m8n-mast";
import { Adxl345AccelComponent } from "../components/sensors/inertial/adxl345-accel";
import { ImuMpu6050Component } from "../components/sensors/inertial/imu-mpu6050";
import { L3gd20GyroComponent } from "../components/sensors/inertial/l3gd20-gyro";
import { IrLineArrayComponent } from "../components/sensors/optical/ir-line-array";
import { IrObstacleComponent } from "../components/sensors/optical/ir-obstacle";

// Motors
import { Brushless22052300kvComponent } from "../components/motors/brushless/brushless-2205-2300kv";
import { Brushless2212OutrunnerComponent } from "../components/motors/brushless/brushless-2212-outrunner";
import { DcMotor12vComponent } from "../components/motors/dc-geared/dc-motor-12v";
import { HighTorqueDcComponent } from "../components/motors/dc-geared/high-torque-dc";
import { Rs550GearmotorComponent } from "../components/motors/dc-geared/rs-550-gearmotor";
import { SmallDcComponent } from "../components/motors/dc-geared/small-dc";
import { StandardDcComponent } from "../components/motors/dc-geared/standard-dc";
import { Solenoid12vComponent } from "../components/motors/linear-actuators/solenoid-12v";
import { HobbyServoComponent } from "../components/motors/servos/hobby-servo";

// Wheels
import { SmallOmniComponent } from "../components/wheels/omni/small-omni";
import { GripComponent } from "../components/wheels/traction/grip";
import { HeavyDutyComponent } from "../components/wheels/traction/heavy-duty";
import { StandardRubberComponent } from "../components/wheels/traction/standard-rubber";
import { Prop1045CwComponent } from "../components/wheels/propellers/prop-1045-cw";
import { Prop1045CcwComponent } from "../components/wheels/propellers/prop-1045-ccw";
import { Prop5045CwComponent } from "../components/wheels/propellers/prop-5045-cw";
import { Prop5045CcwComponent } from "../components/wheels/propellers/prop-5045-ccw";

// Batteries & Power
import { CompactLipoComponent } from "../components/batteries/lipo/compact-lipo";
import { HeavyDutyLipoComponent } from "../components/batteries/lipo/heavy-duty-lipo";
import { Lipo4s1500mahComponent } from "../components/batteries/lipo/lipo-4s-1500mah-100c";
import { Lipo6s1300mahComponent } from "../components/batteries/lipo/lipo-6s-1300mah-100c";
import { StandardLipoComponent } from "../components/batteries/lipo/standard-lipo";
import { AaNimhPackComponent } from "../components/batteries/packs/aa-nimh-pack";
import { Dual18650HolderComponent } from "../components/batteries/packs/dual-18650-holder";
import { CapLowEsr1000ufComponent } from "../components/batteries/power-distribution/cap-low-esr-1000uf";
import { InlineFuse20aComponent } from "../components/batteries/power-distribution/inline-fuse-20a";
import { PdbXt60Component } from "../components/batteries/power-distribution/pdb-xt60";
import { PowerSwitch30aComponent } from "../components/batteries/power-distribution/power-switch-30a";
import { Boost12vComponent } from "../components/batteries/regulators/boost-12v";
import { Buck5vComponent } from "../components/batteries/regulators/buck-5v";
import { LinearReg7805Component } from "../components/batteries/regulators/linear-reg-7805";

// Motor Drivers
import { EscBrushed30aComponent } from "../components/motor-drivers/esc/esc-brushed-30a";
import { EscBrushless30aComponent } from "../components/motor-drivers/esc/esc-brushless-30a";
import { Esc4in135aComponent } from "../components/motor-drivers/esc/esc-4in1-35a";
import { Bts7960HbridgeComponent } from "../components/motor-drivers/h-bridge/bts7960-hbridge";
import { L298nHbridgeComponent } from "../components/motor-drivers/h-bridge/l298n-hbridge";
import { Tb6612DualDcComponent } from "../components/motor-drivers/h-bridge/tb6612-dual-dc";
import { Pca9685ServoCtrlComponent } from "../components/motor-drivers/servo-controllers/pca9685-servo-ctrl";

// Communication Modules
import { Xt60AdapterComponent } from "../components/communication-modules/adapters/xt60-adapter";
import { I2cPullupComponent } from "../components/communication-modules/bus/i2c-pullup";
import { TerminalBlockComponent } from "../components/communication-modules/bus/terminal-block";
import { JumperWiresComponent } from "../components/communication-modules/harnesses/jumper-wires";
import { Breadboard170Component } from "../components/communication-modules/prototyping/breadboard-170";
import { Breadboard400Component } from "../components/communication-modules/prototyping/breadboard-400";
import { FpvCameraMicroComponent } from "../components/communication-modules/fpv/fpv-camera-micro";
import { Vtx58ghzSmartComponent } from "../components/communication-modules/fpv/vtx-58ghz-smart";
import { BuzzerPiezo5vComponent } from "../components/communication-modules/indicators/buzzer-piezo-5v";
import { RcRxElrs24gComponent } from "../components/communication-modules/radio/rc-rx-elrs-24g";

// Structural Components
import { BoxBeamComponent } from "../components/structural-components/beams/box-beam";
import { LBracketComponent } from "../components/structural-components/brackets/l-bracket";
import { MountingBracketComponent } from "../components/structural-components/brackets/mounting-bracket";
import { ReinforcedBumperComponent } from "../components/structural-components/bumpers/reinforced-bumper";
import { CompactSquareComponent } from "../components/structural-components/chassis/compact-square";
import { LongFrameComponent } from "../components/structural-components/chassis/long-frame";
import { StandardRectangularComponent } from "../components/structural-components/chassis/standard-rectangular";
import { CrossbarComponent } from "../components/structural-components/crossbars/crossbar";
import { FlatPlateComponent } from "../components/structural-components/plates/flat-plate";
import { AdjustableBarComponent } from "../components/structural-components/rails/adjustable-bar";
import { StructuralRailComponent } from "../components/structural-components/rails/structural-rail";
import { HexStandoffComponent } from "../components/structural-components/spacers/hex-standoff";
import { SpacerComponent } from "../components/structural-components/spacers/spacer";
import { hardwareRegistry } from "./hardwareRegistry";

export const builtInHardwareComponents: readonly HardwareComponentModule[] = [
  // Batteries & Power
  CompactLipoComponent,
  StandardLipoComponent,
  HeavyDutyLipoComponent,
  Lipo4s1500mahComponent,
  Lipo6s1300mahComponent,
  AaNimhPackComponent,
  Dual18650HolderComponent,
  PdbXt60Component,
  CapLowEsr1000ufComponent,
  Buck5vComponent,
  Boost12vComponent,
  LinearReg7805Component,
  PowerSwitch30aComponent,
  InlineFuse20aComponent,

  // Motor Drivers
  L298nHbridgeComponent,
  Tb6612DualDcComponent,
  EscBrushed30aComponent,
  Pca9685ServoCtrlComponent,
  Bts7960HbridgeComponent,
  EscBrushless30aComponent,
  Esc4in135aComponent,

  // Controllers
  ArduinoUnoComponent,
  Esp32DevkitComponent,
  Stm32NucleoComponent,
  RpiPicoComponent,
  ArduinoNanoComponent,
  FcF405StackComponent,

  // Sensors
  UltrasonicHcSr04Component,
  Vl53l0xTofComponent,
  LidarRplidarA1Component,
  ImuMpu6050Component,
  Adxl345AccelComponent,
  L3gd20GyroComponent,
  IrLineArrayComponent,
  IrObstacleComponent,
  QuadratureEncoderComponent,
  TempSensorComponent,
  BaroBmp280Component,
  GpsM8nMastComponent,

  // Motors & Actuators
  SmallDcComponent,
  StandardDcComponent,
  HighTorqueDcComponent,
  Rs550GearmotorComponent,
  Brushless2212OutrunnerComponent,
  Brushless22052300kvComponent,
  HobbyServoComponent,
  DcMotor12vComponent,
  Solenoid12vComponent,

  // Wheels
  StandardRubberComponent,
  HeavyDutyComponent,
  GripComponent,
  SmallOmniComponent,
  Prop1045CwComponent,
  Prop1045CcwComponent,
  Prop5045CwComponent,
  Prop5045CcwComponent,

  // Communication Modules
  JumperWiresComponent,
  Xt60AdapterComponent,
  TerminalBlockComponent,
  I2cPullupComponent,
  Breadboard170Component,
  Breadboard400Component,
  RcRxElrs24gComponent,
  FpvCameraMicroComponent,
  Vtx58ghzSmartComponent,
  BuzzerPiezo5vComponent,

  // Structural Components & Chassis Foundations
  CompactSquareComponent,
  StandardRectangularComponent,
  LongFrameComponent,
  LBracketComponent,
  MountingBracketComponent,
  FlatPlateComponent,
  StructuralRailComponent,
  CrossbarComponent,
  HexStandoffComponent,
  SpacerComponent,
  BoxBeamComponent,
  AdjustableBarComponent,
  ReinforcedBumperComponent,
];

let builtInComponentsRegistered = false;

export function registerBuiltInHardwareComponents(): void {
  if (builtInComponentsRegistered) return;
  hardwareRegistry.registerAll(builtInHardwareComponents);
  builtInComponentsRegistered = true;
}

registerBuiltInHardwareComponents();
