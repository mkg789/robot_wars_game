import { CanonicalComponentPayloadSchema } from "../contracts/index.js";
export function seedDefaultComponents(repo) {
    const megaSeed = CanonicalComponentPayloadSchema.parse({
        id: "arduino-mega-2560",
        version: "1.0.0",
        legacyIds: ["elec-arduino-mega-2560"],
        name: "Arduino Mega 2560 Rev3",
        category: "controllers",
        subcategory: "microcontrollers",
        description: "ATmega2560 5V microcontroller board (54 digital I/O, 15 PWM, 16 analog inputs, VIN 7-12V).",
        datasheetUrl: "https://docs.arduino.cc/resources/datasheets/A000067-datasheet.pdf",
        tags: ["avr", "5v", "microcontroller", "atmega2560"],
        provenance: {
            method: "datasheet",
            verified: true,
            source: "https://docs.arduino.cc/resources/datasheets/A000067-datasheet.pdf",
        },
        mechanical: {
            dimensions: { length: 0.10152, width: 0.0533, height: 0.015 },
            massKg: 0.037,
            geometry: {
                shape: "box",
                length: 0.10152,
                width: 0.0533,
                height: 0.015,
            },
            mountingHoles: [
                {
                    holeId: "mh-usb-top",
                    label: "USB Top-Left M3",
                    diameterM: 0.0032,
                    positionM: [-0.03619, 0.02413],
                },
                {
                    holeId: "mh-end-bottom",
                    label: "Header End Bottom M3",
                    diameterM: 0.0032,
                    positionM: [0.04572, -0.01143],
                },
            ],
        },
        electrical: {
            nominalVoltageV: 5,
            minVoltageV: 4.75,
            maxVoltageV: 12,
            maxContinuousCurrentA: 0.5,
            peakCurrentA: 0.8,
            connectors: [
                {
                    connectorId: "power-header",
                    label: "Power Header",
                    connectorType: "pin-header",
                    pitchMm: 2.54,
                    pinCount: 8,
                },
            ],
            pins: [
                {
                    pinId: "pwr-5v",
                    pinName: "5V",
                    pinNumber: 1,
                    pinType: "power",
                    role: "power-output",
                    direction: "output",
                    supportedVoltage: { nominalV: 5 },
                    signalTypes: [],
                    isPower: true,
                    connectorId: "power-header",
                },
                {
                    pinId: "gnd-1",
                    pinName: "GND",
                    pinNumber: 2,
                    pinType: "ground",
                    role: "ground",
                    direction: "bidirectional",
                    signalTypes: [],
                    isGround: true,
                    connectorId: "power-header",
                },
            ],
            controllerProfile: {
                controllerType: "AVR 8-bit RISC",
                processor: "ATmega2560",
                clockMHz: 16,
                operatingVoltage: "5V",
                digitalPins: 54,
                pwmChannels: 15,
                analogInputs: 16,
                boardVariant: "arduino-mega-2560",
                workshopElectrical: {
                    nominalVoltageV: 5,
                    minVoltageV: 4.75,
                    maxVoltageV: 12,
                    continuousCurrentA: 0.5,
                    peakCurrentA: 0.8,
                },
            },
        },
        graphics: {
            modelKind: "procedural",
            primaryColor: "#00878f",
            primitives: [
                {
                    nodeId: "mega-pcb",
                    label: "Mega 2560 PCB",
                    shape: "rounded-box",
                    position: [0, 0, 0],
                    rotation: [0, 0, 0],
                    dimensions: [0.10152, 0.015, 0.0533],
                    color: "#00878f",
                    metalness: 0.15,
                    roughness: 0.55,
                },
            ],
            textureIds: [],
        },
        logic: { kind: "controller" },
    });
    const seededIds = [];
    if (!repo.resolveComponentId(megaSeed.id)) {
        repo.createDraft(megaSeed);
        repo.publishVersion(megaSeed.id, {
            version: "1.0.0",
            releaseNotes: "Initial seeded Arduino Mega 2560 Rev3 record",
        });
        seededIds.push(megaSeed.id);
    }
    return { seededIds };
}
//# sourceMappingURL=seedData.js.map