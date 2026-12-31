export interface DroneAdviceMetadata {
  readonly category: string;
  readonly consequence: string;
  readonly realFlightSymptom: string;
  readonly mitigationSteps: readonly string[];
  readonly relatedHardwareIds: readonly string[];
}

export interface DroneKnowledgeEntry {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly guidelines: readonly string[];
  readonly cautions: readonly string[];
  readonly relatedHardwareIds: readonly string[];
}

export const DRONE_ADVICE_BY_CODE: Readonly<Record<string, DroneAdviceMetadata>> = {
  "drone-low-twr": {
    category: "Multirotor Propulsion",
    consequence:
      "Insufficient thrust-to-weight ratio saturates motors near full throttle, eliminating climb headroom and gust recovery margin.",
    realFlightSymptom:
      "Sluggish lift-off, mushy descents, inability to stop a drop from altitude, and hot motors after short hovers.",
    mitigationSteps: [
      "Trim unnecessary frame/payload mass first.",
      "Verify battery cell count and prop diameter match motor KV.",
      "Target >= 1.8:1 for trainer/camera hover, >= 2.5:1 for sport, > 3.5:1 for agile flight.",
    ],
    relatedHardwareIds: ["prop-1045-cw", "prop-1045-ccw", "brushless-2212-outrunner", "standard-lipo"],
  },
  "drone-com-cot-offset": {
    category: "Multirotor Balance",
    consequence:
      "An off-center mass forces one side of the quad to spin harder just to hover level, wasting battery and reducing roll/pitch margin.",
    realFlightSymptom:
      "Drone drifts immediately on takeoff, one pair of motors runs noticeably hotter, and PID oscillates under punch-outs.",
    mitigationSteps: [
      "Slide the LiPo pack along X/Z so the 3D CoM sits within 5% of wheelbase from the motor CoT.",
      "Keep heavy sensors/cameras symmetrically balanced across the stack center.",
    ],
    relatedHardwareIds: ["standard-lipo", "compact-lipo", "heavy-duty-lipo"],
  },
  "drone-prop-parity-mismatch": {
    category: "Multirotor Rotor Parity",
    consequence:
      "Wrong CW/CCW blade orientation pushes air upward or creates unbalanced hover yaw torque, making controlled flight impossible.",
    realFlightSymptom:
      "Immediate flip-over on arm/throttle-up or uncontrollable yaw spin before leaving the ground.",
    mitigationSteps: [
      "Do NOT arm with props attached until verified.",
      "Match Betaflight Quad-X pilot perspective (+X forward, +Y up, +Z right): M1 RR CCW, M2 FR CW, M3 RL CW, M4 FL CCW.",
      "Swap the mismatched CW/CCW propeller and confirm motor spin direction with props off.",
    ],
    relatedHardwareIds: ["prop-1045-cw", "prop-1045-ccw", "prop-5045-cw", "prop-5045-ccw"],
  },
  "drone-motor-unwired": {
    category: "Multirotor Wiring Safety",
    consequence:
      "Any brushless motor missing its 3-phase ESC connection produces zero thrust and torque, tipping or flipping the frame on liftoff.",
    realFlightSymptom:
      "Motor fails to beep or spin during arming; drone pitches sharply toward the dead corner or fails to lift off.",
    mitigationSteps: [
      "Solder U/V/W leads or plug 3.5 mm bullets between each arm ESC (or 4-in-1 pad bank) and its corner motor.",
      "Use Auto-Wire & Solder All (Quad-X) in the Drone Wiring Bench to complete all 4 corners cleanly.",
    ],
    relatedHardwareIds: ["brushless-2212-outrunner", "elec-esc-brushless-30a", "esc-4in1-35a"],
  },
  "drone-phase-reversed": {
    category: "Multirotor Rotor Parity",
    consequence:
      "Swapping two brushless phase leads (ACB) reverses motor rotation and reaction yaw torque relative to the mounted propeller.",
    realFlightSymptom:
      "Uncontrolled yaw spin or inverted flip immediately after throttle-up.",
    mitigationSteps: [
      "Toggle Swap 2 Phases back to ABC in the Drone Wiring Bench or match the propeller CW/CCW direction.",
      "Always verify actual motor spin with propellers removed before arming.",
    ],
    relatedHardwareIds: ["brushless-2212-outrunner", "elec-esc-brushless-30a", "esc-4in1-35a"],
  },
  "drone-prop-size-mismatch": {
    category: "Multirotor Rotor Parity",
    consequence:
      "Mixed propeller diameters or pitches generate unequal thrust slopes and current draw across corners.",
    realFlightSymptom:
      "Uneven wobble during throttle punches, persistent attitude trim bias, and asymmetric ESC heating.",
    mitigationSteps: [
      "Install 4 identical propellers matching diameter and pitch across M1–M4.",
    ],
    relatedHardwareIds: ["prop-1045-cw", "prop-1045-ccw", "prop-5045-cw", "prop-5045-ccw"],
  },
  "drone-prop-collision": {
    category: "Multirotor Clearance",
    consequence:
      "Spinning blade strikes against adjacent props, frame arms, battery, or masts shatter blades and cause instant loss of lift.",
    realFlightSymptom:
      "Loud snapping sound at spool-up, violent vibration, cracked prop tips, or sudden tumble.",
    mitigationSteps: [
      "Do NOT arm. Increase wheelbaseM or fit smaller-diameter propellers (keep >= 5–10 mm tip-to-tip gap).",
      "Tuck battery packs and tall masts strictly inside the center stack envelope.",
    ],
    relatedHardwareIds: ["prop-1045-cw", "prop-5045-cw", "gps-m8n-mast"],
  },
  "drone-wire-in-prop-sweep": {
    category: "Multirotor Wiring Safety",
    consequence:
      "Loose or elevated leads entering a swept blade cylinder can be severed mid-flight, killing motor phase or power.",
    realFlightSymptom:
      "Frayed silicone insulation, sudden single-motor desync, or complete mid-air brownout.",
    mitigationSteps: [
      "Do NOT arm. Route motor/ESC leads snugly along the underside or top centerline of each arm below the prop plane.",
      "Secure leads with zip-ties or woven sleeve so loops cannot lift into the rotor arc.",
    ],
    relatedHardwareIds: ["elec-jumper-wires", "esc-4in1-35a"],
  },
  "drone-current-headroom-exceeded": {
    category: "Multirotor Power Chain",
    consequence:
      "Sustained or burst motor current above battery, PDB, XT60, or wire ratings causes voltage sag, lifted PCB traces, or thermal failure.",
    realFlightSymptom:
      "Sudden mid-punch voltage drop, FC brownout/reboot, warm XT60 plug, or discolored PDB copper pads.",
    mitigationSteps: [
      "Upgrade low-current PDBs (e.g., elec-pdb-xt60 40A/60A) to a 4-in-1 brushless ESC (esc-4in1-35a) or higher-current PDB.",
      "Verify battery continuous/burst C-rating exceeds 4× motor draw with >= 20% margin.",
      "Use 12–14 AWG main battery leads and XT90 when continuous draw exceeds ~60 A.",
    ],
    relatedHardwareIds: ["esc-4in1-35a", "elec-pdb-xt60", "standard-lipo", "heavy-duty-lipo"],
  },
  "drone-voltage-kv-mismatch": {
    category: "Multirotor Powertrain",
    consequence:
      "Over-voltage or oversized high-KV props spike RPM, iron losses, and phase current past MOSFET and winding thermal limits.",
    realFlightSymptom:
      "Screaming unloaded RPM, burnt enamel smell, blown ESC MOSFETs, or instant smoke on battery plug-in.",
    mitigationSteps: [
      "Match LiPo cell count strictly to motor/ESC/FC ratings (e.g., 2S–3S only for 2212 1000KV).",
      "Use smaller 5\" props for high-KV motors (~1800–2700KV) and 9–10\" props for ~900–1100KV motors.",
    ],
    relatedHardwareIds: ["standard-lipo", "compact-lipo", "brushless-2212-outrunner", "prop-5045-cw"],
  },
  "drone-multi-bec-contention": {
    category: "Multirotor Power Chain",
    consequence:
      "Two or more ESC 5 V BEC outputs tied to one rail fight slightly different output voltages, causing backfeed heating and brownouts.",
    realFlightSymptom:
      "Erratic FC resets, overheating shrink-wrapped ESCs even at idle, or fluctuating 5 V telemetry.",
    mitigationSteps: [
      "Depin/remove the red 5 V wire on all but one ESC servo connector, or power the FC/RX strictly from one dedicated 5 V BEC.",
    ],
    relatedHardwareIds: ["elec-esc-brushless-30a", "fc-f405-stack", "esc-4in1-35a"],
  },
  "drone-missing-capacitor": {
    category: "Multirotor Power Chain",
    consequence:
      "High-voltage 4S–6S LiPo voltage spikes from active ESC braking can blow MOSFETs, VTX regulators, or FC electronics.",
    realFlightSymptom:
      "Horizontal video snow/bars under throttle punches, random FC resets, or fried VTX/ESC on hard stops.",
    mitigationSteps: [
      "Solder a 35 V 1000 µF low-ESR electrolytic capacitor (cap-low-esr-1000uf) directly across the main battery XT60/ESC pads.",
    ],
    relatedHardwareIds: ["cap-low-esr-1000uf", "lipo-4s-1500mah-100c", "lipo-6s-1300mah-100c"],
  },
  "drone-emi-proximity": {
    category: "Multirotor Vibration & EMI",
    consequence:
      "High DC currents in PDB/battery/ESC leads generate magnetic fields that distort magnetometer heading and shadow 2.4 GHz RF antennas.",
    realFlightSymptom:
      "GPS position-hold 'toilet-bowling', drifting compass heading under throttle, or early RC failsafe behind the pack.",
    mitigationSteps: [
      "Elevate GPS/compass pucks >= 60–80 mm above PDB/battery/ESC leads on a rigid mast.",
      "Keep ELRS 2.4 GHz T-dipole elements clear of carbon-fiber plates and parallel battery cables.",
    ],
    relatedHardwareIds: ["gps-m8n-mast", "rc-rx-elrs-24g"],
  },
  "drone-fc-isolation": {
    category: "Multirotor Vibration & EMI",
    consequence:
      "Rigidly mounting a flight controller transfers high-frequency motor/prop vibration straight into the gyroscope, saturating PID loops.",
    realFlightSymptom:
      "High-frequency 'propwash' oscillations, runaway hot motors, or jerky attitude hold.",
    mitigationSteps: [
      "Install silicone soft-mount grommets/O-rings beneath the controller PCB or switch to fc-f405-stack.",
      "Balance propellers and tighten motor mounting screws evenly.",
    ],
    relatedHardwareIds: ["fc-f405-stack"],
  },
  "multirotor-arm-asymmetry": {
    category: "Multirotor Geometry",
    consequence:
      "Unequal arm radii shift thrust leverage across corners, forcing continuous PID trim and uneven motor heating.",
    realFlightSymptom:
      "Drift during rapid throttle changes and faster wear on shorter-arm motors.",
    mitigationSteps: [
      "Restore symmetric diagonal arm lengths matching wheelbaseM across M1–M4.",
    ],
    relatedHardwareIds: [],
  },
  "rotor-clearance-violation": {
    category: "Multirotor Clearance",
    consequence:
      "Configured wheelbaseM leaves insufficient blade tip clearance for the chosen propClearanceRadiusM.",
    realFlightSymptom:
      "Prop tip strikes during blade flex in aggressive maneuvers or crosswinds.",
    mitigationSteps: [
      "Increase wheelbaseM or drop propeller diameter so adjacent tips clear by >= 10 mm.",
    ],
    relatedHardwareIds: ["prop-1045-cw", "prop-5045-cw"],
  },
};

export function resolveDroneAdviceMetadata(
  code: string
): DroneAdviceMetadata | null {
  return DRONE_ADVICE_BY_CODE[code] ?? null;
}

export const DRONE_ENGINEERING_KNOWLEDGE: readonly DroneKnowledgeEntry[] = [
  {
    id: "prop-kv-matching",
    title: "Prop Diameter/Pitch vs. Motor KV",
    summary:
      "Pair lower KV (~900–1100 KV) motors with larger 9–10\" props on 3S–4S for efficiency, and higher KV (~1800–2700 KV) with 5\" tri-blade props for agility.",
    guidelines: [
      "2212 1000KV + 10×4.5\" on 3S suits 450 mm trainer/camera quads.",
      "5×4.5\" tri-blade props require stiffer high-KV FPV motors and >= 35 A ESC headroom.",
    ],
    cautions: [
      "Current rises steeply with diameter and pitch; never test oversized props without a bench wattmeter.",
    ],
    relatedHardwareIds: ["brushless-2212-outrunner", "prop-1045-cw", "prop-5045-cw"],
  },
  {
    id: "quad-x-numbering",
    title: "Betaflight Quad-X Props-In Layout",
    summary:
      "Pilot perspective (+X Forward, +Y Up, +Z Right): diagonal pairs share spin direction so hover yaw torque sums to zero.",
    guidelines: [
      "M1 Rear-Right (-X, +Z): CCW",
      "M2 Front-Right (+X, +Z): CW",
      "M3 Rear-Left (-X, -Z): CW",
      "M4 Front-Left (+X, -Z): CCW",
    ],
    cautions: [
      "Never confuse viewer perspective (+Z left) with pilot perspective (+Z right) when verifying motor spins.",
    ],
    relatedHardwareIds: ["prop-1045-cw", "prop-1045-ccw", "fc-f405-stack"],
  },
  {
    id: "lipo-c-rating-sag",
    title: "LiPo C-Rating & Voltage Sag",
    summary:
      "Maximum continuous current = Capacity (Ah) × Continuous C-rating. Burst ratings cover brief punch-outs, not sustained hovers.",
    guidelines: [
      "Example: 2200 mAh (2.2 Ah) × 35C = 77 A continuous; 70C burst = 154 A peak.",
      "Plan hover flight time using ~80% usable capacity to avoid over-discharge cell damage.",
    ],
    cautions: [
      "Under-rated packs sag sharply under load, causing FC brownouts and premature cell puffing.",
    ],
    relatedHardwareIds: ["standard-lipo", "compact-lipo", "heavy-duty-lipo"],
  },
  {
    id: "esc-protocols",
    title: "ESC Protocols (PWM / OneShot / DShot)",
    summary:
      "Classic 50–400 Hz PWM works on legacy ESCs; digital DShot (150/300/600) eliminates endpoint calibration and adds CRC error checks.",
    guidelines: [
      "Prefer 4-in-1 ESCs with 8-pin JST-SH harnesses for clean, low-inductance signal routing.",
      "Install a low-ESR electrolytic capacitor on the main XT60 battery pads for 4S+ voltage spike suppression.",
    ],
    cautions: [
      "Never connect a 3-phase brushless motor directly to a DC H-bridge or battery rail.",
    ],
    relatedHardwareIds: ["esc-4in1-35a", "elec-esc-brushless-30a"],
  },
  {
    id: "multi-bec-prevention",
    title: "Multi-BEC Backfeed Prevention",
    summary:
      "Connecting two or more ESC 5 V BEC outputs onto the same power rail forces regulators to fight tiny voltage differences.",
    guidelines: [
      "Use a dedicated FC onboard 5 V BEC (e.g., fc-f405-stack) or only one ESC's 5 V lead.",
      "Signal and ground wires still connect normally; lift/insulate extra red 5 V pins.",
    ],
    cautions: [
      "Regulator contention causes heat buildup and sudden brownouts even at zero throttle.",
    ],
    relatedHardwareIds: ["elec-esc-brushless-30a", "fc-f405-stack"],
  },
  {
    id: "fc-soft-mount",
    title: "FC Soft-Mounting & Orientation Arrow",
    summary:
      "Silicone grommets damp high-frequency motor/prop vibration before it reaches MEMS gyroscopes, and the +X arrow aligns attitude axes.",
    guidelines: [
      "Keep the printed PCB arrow pointed straight toward the frame nose (+X).",
      "Leave slight strain-relief slack on RX/GPS wires so stiff harnesses don't bypass the grommets.",
    ],
    cautions: [
      "Misaligned board yaw or rigid bolts will cause immediate flips or severe high-frequency oscillation.",
    ],
    relatedHardwareIds: ["fc-f405-stack"],
  },
  {
    id: "gps-emi-separation",
    title: "GPS / Compass Mast EMI Separation",
    summary:
      "High-current battery, PDB, and ESC leads emit DC magnetic fields proportional to current; magnetometers must sit cleanly above them.",
    guidelines: [
      "Elevate compass pucks >= 60–80 mm above PDB/battery/ESC stacks.",
      "Twist high-current +/- pairs lightly to cancel radiated magnetic loops.",
    ],
    cautions: [
      "Low-mounted compasses drift during punch-outs, causing position-hold 'toilet-bowling'.",
    ],
    relatedHardwareIds: ["gps-m8n-mast", "rc-rx-elrs-24g"],
  },
  {
    id: "preflight-bench-check",
    title: "Pre-Flight Bench Checklist",
    summary:
      "Always verify physical, electrical, and control safety with propellers REMOVED before the first outdoor hover.",
    guidelines: [
      "Check CoG balance (within 5% wheelbase of CoT), arm bolts, and zip-tied wires below prop sweep.",
      "Verify M1–M4 spin direction props-off, smoke-stopper first plug-in, failsafe cutoff, and FC pitch/roll response.",
    ],
    cautions: [
      "Never run motor-tab spin tests on the bench with propellers installed.",
    ],
    relatedHardwareIds: ["fc-f405-stack", "prop-1045-cw", "prop-1045-ccw"],
  },
];
