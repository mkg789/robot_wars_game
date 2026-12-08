import { z } from "zod";
import { type CanonicalComponentPayload } from "./componentSchema.js";
/**
 * Schema accepting `.rwcomp` bundles emitted by Component Builder.
 */
export declare const RwcompBundleSchema: z.ZodObject<{
    manifest: z.ZodObject<{
        schemaVersion: z.ZodDefault<z.ZodString>;
        packageType: z.ZodLiteral<"robot-wars-component">;
        id: z.ZodString;
        version: z.ZodString;
        legacyIds: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
        name: z.ZodString;
        category: z.ZodEnum<["controllers", "sensors", "motors", "wheels", "batteries", "motor-drivers", "communication-modules", "structural-components"]>;
        subcategory: z.ZodString;
        description: z.ZodString;
        specsRef: z.ZodDefault<z.ZodString>;
        logicRef: z.ZodDefault<z.ZodString>;
        graphics: z.ZodObject<{
            modelKind: z.ZodEnum<["procedural", "stl", "gltf"]>;
            modelRef: z.ZodOptional<z.ZodString>;
            meshFile: z.ZodOptional<z.ZodString>;
            meshUnit: z.ZodOptional<z.ZodEnum<["mm", "cm", "m", "in"]>>;
            meshTransform: z.ZodOptional<z.ZodObject<{
                position: z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>;
                rotationDeg: z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>;
                scale: z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>;
            }, "strip", z.ZodTypeAny, {
                position: [number, number, number];
                rotationDeg: [number, number, number];
                scale: [number, number, number];
            }, {
                position: [number, number, number];
                rotationDeg: [number, number, number];
                scale: [number, number, number];
            }>>;
            textureFiles: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
            tags: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
        }, "strip", z.ZodTypeAny, {
            modelKind: "procedural" | "stl" | "gltf";
            tags?: string[] | undefined;
            meshUnit?: "mm" | "cm" | "m" | "in" | undefined;
            meshTransform?: {
                position: [number, number, number];
                rotationDeg: [number, number, number];
                scale: [number, number, number];
            } | undefined;
            modelRef?: string | undefined;
            meshFile?: string | undefined;
            textureFiles?: string[] | undefined;
        }, {
            modelKind: "procedural" | "stl" | "gltf";
            tags?: string[] | undefined;
            meshUnit?: "mm" | "cm" | "m" | "in" | undefined;
            meshTransform?: {
                position: [number, number, number];
                rotationDeg: [number, number, number];
                scale: [number, number, number];
            } | undefined;
            modelRef?: string | undefined;
            meshFile?: string | undefined;
            textureFiles?: string[] | undefined;
        }>;
        compatibility: z.ZodObject<{
            minRobotWarsContractVersion: z.ZodString;
            simulationSupported: z.ZodBoolean;
            electricalSupported: z.ZodBoolean;
        }, "strip", z.ZodTypeAny, {
            minRobotWarsContractVersion: string;
            simulationSupported: boolean;
            electricalSupported: boolean;
        }, {
            minRobotWarsContractVersion: string;
            simulationSupported: boolean;
            electricalSupported: boolean;
        }>;
    }, "strip", z.ZodTypeAny, {
        id: string;
        version: string;
        name: string;
        category: "controllers" | "sensors" | "motors" | "wheels" | "batteries" | "motor-drivers" | "communication-modules" | "structural-components";
        subcategory: string;
        description: string;
        graphics: {
            modelKind: "procedural" | "stl" | "gltf";
            tags?: string[] | undefined;
            meshUnit?: "mm" | "cm" | "m" | "in" | undefined;
            meshTransform?: {
                position: [number, number, number];
                rotationDeg: [number, number, number];
                scale: [number, number, number];
            } | undefined;
            modelRef?: string | undefined;
            meshFile?: string | undefined;
            textureFiles?: string[] | undefined;
        };
        schemaVersion: string;
        packageType: "robot-wars-component";
        specsRef: string;
        logicRef: string;
        compatibility: {
            minRobotWarsContractVersion: string;
            simulationSupported: boolean;
            electricalSupported: boolean;
        };
        legacyIds?: string[] | undefined;
    }, {
        id: string;
        version: string;
        name: string;
        category: "controllers" | "sensors" | "motors" | "wheels" | "batteries" | "motor-drivers" | "communication-modules" | "structural-components";
        subcategory: string;
        description: string;
        graphics: {
            modelKind: "procedural" | "stl" | "gltf";
            tags?: string[] | undefined;
            meshUnit?: "mm" | "cm" | "m" | "in" | undefined;
            meshTransform?: {
                position: [number, number, number];
                rotationDeg: [number, number, number];
                scale: [number, number, number];
            } | undefined;
            modelRef?: string | undefined;
            meshFile?: string | undefined;
            textureFiles?: string[] | undefined;
        };
        packageType: "robot-wars-component";
        compatibility: {
            minRobotWarsContractVersion: string;
            simulationSupported: boolean;
            electricalSupported: boolean;
        };
        legacyIds?: string[] | undefined;
        schemaVersion?: string | undefined;
        specsRef?: string | undefined;
        logicRef?: string | undefined;
    }>;
    specs: z.ZodObject<{
        id: z.ZodString;
        legacyIds: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
        name: z.ZodString;
        description: z.ZodString;
        category: z.ZodEnum<["controllers", "sensors", "motors", "wheels", "batteries", "motor-drivers", "communication-modules", "structural-components"]>;
        subcategory: z.ZodString;
        dimensions: z.ZodObject<{
            length: z.ZodNumber;
            width: z.ZodNumber;
            height: z.ZodNumber;
        }, "strip", z.ZodTypeAny, {
            length: number;
            width: number;
            height: number;
        }, {
            length: number;
            width: number;
            height: number;
        }>;
        massKg: z.ZodNumber;
        color: z.ZodString;
        geometry: z.ZodDiscriminatedUnion<"shape", [z.ZodObject<{
            shape: z.ZodLiteral<"box">;
            length: z.ZodNumber;
            width: z.ZodNumber;
            height: z.ZodNumber;
        }, "strip", z.ZodTypeAny, {
            length: number;
            width: number;
            height: number;
            shape: "box";
        }, {
            length: number;
            width: number;
            height: number;
            shape: "box";
        }>, z.ZodObject<{
            shape: z.ZodLiteral<"cylinder">;
            radius: z.ZodNumber;
            length: z.ZodNumber;
            axis: z.ZodEnum<["x", "y", "z"]>;
        }, "strip", z.ZodTypeAny, {
            length: number;
            shape: "cylinder";
            radius: number;
            axis: "x" | "y" | "z";
        }, {
            length: number;
            shape: "cylinder";
            radius: number;
            axis: "x" | "y" | "z";
        }>]>;
        provenance: z.ZodOptional<z.ZodObject<{
            method: z.ZodEnum<["datasheet", "measured", "estimated", "user-authored"]>;
            verified: z.ZodBoolean;
            source: z.ZodOptional<z.ZodString>;
            notes: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            method: "datasheet" | "measured" | "estimated" | "user-authored";
            verified: boolean;
            source?: string | undefined;
            notes?: string | undefined;
        }, {
            method: "datasheet" | "measured" | "estimated" | "user-authored";
            verified: boolean;
            source?: string | undefined;
            notes?: string | undefined;
        }>>;
        datasheetUrl: z.ZodOptional<z.ZodString>;
        assumptions: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
        mountingHoles: z.ZodOptional<z.ZodArray<z.ZodObject<{
            holeId: z.ZodString;
            label: z.ZodString;
            diameterM: z.ZodNumber;
            positionM: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
        }, "strip", z.ZodTypeAny, {
            label: string;
            positionM: [number, number];
            holeId: string;
            diameterM: number;
        }, {
            label: string;
            positionM: [number, number];
            holeId: string;
            diameterM: number;
        }>, "many">>;
        electricalSummary: z.ZodOptional<z.ZodObject<{
            nominalVoltageV: z.ZodNumber;
            minVoltageV: z.ZodOptional<z.ZodNumber>;
            maxVoltageV: z.ZodOptional<z.ZodNumber>;
            maxContinuousCurrentA: z.ZodOptional<z.ZodNumber>;
            peakCurrentA: z.ZodOptional<z.ZodNumber>;
            connectors: z.ZodDefault<z.ZodArray<z.ZodObject<{
                connectorId: z.ZodString;
                label: z.ZodString;
                connectorType: z.ZodString;
                pitchMm: z.ZodOptional<z.ZodNumber>;
                pinCount: z.ZodNumber;
                positionM: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>>;
            }, "strip", z.ZodTypeAny, {
                connectorId: string;
                label: string;
                connectorType: string;
                pinCount: number;
                pitchMm?: number | undefined;
                positionM?: [number, number, number] | undefined;
            }, {
                connectorId: string;
                label: string;
                connectorType: string;
                pinCount: number;
                pitchMm?: number | undefined;
                positionM?: [number, number, number] | undefined;
            }>, "many">>;
            pins: z.ZodDefault<z.ZodArray<z.ZodObject<{
                pinId: z.ZodString;
                pinName: z.ZodString;
                pinNumber: z.ZodNumber;
                pinType: z.ZodEnum<["power", "ground", "signal", "motor"]>;
                role: z.ZodEnum<["power-input", "power-output", "ground", "signal-input", "signal-output", "signal-bidirectional", "motor-output"]>;
                direction: z.ZodEnum<["input", "output", "bidirectional"]>;
                supportedVoltage: z.ZodOptional<z.ZodObject<{
                    nominalV: z.ZodOptional<z.ZodNumber>;
                    minV: z.ZodOptional<z.ZodNumber>;
                    maxV: z.ZodOptional<z.ZodNumber>;
                    logicLevelV: z.ZodOptional<z.ZodNumber>;
                }, "strip", z.ZodTypeAny, {
                    nominalV?: number | undefined;
                    minV?: number | undefined;
                    maxV?: number | undefined;
                    logicLevelV?: number | undefined;
                }, {
                    nominalV?: number | undefined;
                    minV?: number | undefined;
                    maxV?: number | undefined;
                    logicLevelV?: number | undefined;
                }>>;
                currentLimits: z.ZodOptional<z.ZodObject<{
                    nominalA: z.ZodOptional<z.ZodNumber>;
                    maxContinuousA: z.ZodOptional<z.ZodNumber>;
                    peakOrStallA: z.ZodOptional<z.ZodNumber>;
                }, "strip", z.ZodTypeAny, {
                    nominalA?: number | undefined;
                    maxContinuousA?: number | undefined;
                    peakOrStallA?: number | undefined;
                }, {
                    nominalA?: number | undefined;
                    maxContinuousA?: number | undefined;
                    peakOrStallA?: number | undefined;
                }>>;
                signalTypes: z.ZodArray<z.ZodEnum<["digital", "pwm", "analog", "i2c", "uart", "spi", "can", "usb", "motor-drive"]>, "many">;
                digitalCapable: z.ZodOptional<z.ZodBoolean>;
                pwmCapable: z.ZodOptional<z.ZodBoolean>;
                analogCapable: z.ZodOptional<z.ZodBoolean>;
                isPower: z.ZodOptional<z.ZodBoolean>;
                isGround: z.ZodOptional<z.ZodBoolean>;
                connectorId: z.ZodOptional<z.ZodString>;
            }, "strip", z.ZodTypeAny, {
                pinId: string;
                pinName: string;
                pinNumber: number;
                pinType: "power" | "ground" | "signal" | "motor";
                role: "ground" | "power-input" | "power-output" | "signal-input" | "signal-output" | "signal-bidirectional" | "motor-output";
                direction: "input" | "output" | "bidirectional";
                signalTypes: ("digital" | "pwm" | "analog" | "i2c" | "uart" | "spi" | "can" | "usb" | "motor-drive")[];
                connectorId?: string | undefined;
                supportedVoltage?: {
                    nominalV?: number | undefined;
                    minV?: number | undefined;
                    maxV?: number | undefined;
                    logicLevelV?: number | undefined;
                } | undefined;
                currentLimits?: {
                    nominalA?: number | undefined;
                    maxContinuousA?: number | undefined;
                    peakOrStallA?: number | undefined;
                } | undefined;
                digitalCapable?: boolean | undefined;
                pwmCapable?: boolean | undefined;
                analogCapable?: boolean | undefined;
                isPower?: boolean | undefined;
                isGround?: boolean | undefined;
            }, {
                pinId: string;
                pinName: string;
                pinNumber: number;
                pinType: "power" | "ground" | "signal" | "motor";
                role: "ground" | "power-input" | "power-output" | "signal-input" | "signal-output" | "signal-bidirectional" | "motor-output";
                direction: "input" | "output" | "bidirectional";
                signalTypes: ("digital" | "pwm" | "analog" | "i2c" | "uart" | "spi" | "can" | "usb" | "motor-drive")[];
                connectorId?: string | undefined;
                supportedVoltage?: {
                    nominalV?: number | undefined;
                    minV?: number | undefined;
                    maxV?: number | undefined;
                    logicLevelV?: number | undefined;
                } | undefined;
                currentLimits?: {
                    nominalA?: number | undefined;
                    maxContinuousA?: number | undefined;
                    peakOrStallA?: number | undefined;
                } | undefined;
                digitalCapable?: boolean | undefined;
                pwmCapable?: boolean | undefined;
                analogCapable?: boolean | undefined;
                isPower?: boolean | undefined;
                isGround?: boolean | undefined;
            }>, "many">>;
        }, "strip", z.ZodTypeAny, {
            nominalVoltageV: number;
            connectors: {
                connectorId: string;
                label: string;
                connectorType: string;
                pinCount: number;
                pitchMm?: number | undefined;
                positionM?: [number, number, number] | undefined;
            }[];
            pins: {
                pinId: string;
                pinName: string;
                pinNumber: number;
                pinType: "power" | "ground" | "signal" | "motor";
                role: "ground" | "power-input" | "power-output" | "signal-input" | "signal-output" | "signal-bidirectional" | "motor-output";
                direction: "input" | "output" | "bidirectional";
                signalTypes: ("digital" | "pwm" | "analog" | "i2c" | "uart" | "spi" | "can" | "usb" | "motor-drive")[];
                connectorId?: string | undefined;
                supportedVoltage?: {
                    nominalV?: number | undefined;
                    minV?: number | undefined;
                    maxV?: number | undefined;
                    logicLevelV?: number | undefined;
                } | undefined;
                currentLimits?: {
                    nominalA?: number | undefined;
                    maxContinuousA?: number | undefined;
                    peakOrStallA?: number | undefined;
                } | undefined;
                digitalCapable?: boolean | undefined;
                pwmCapable?: boolean | undefined;
                analogCapable?: boolean | undefined;
                isPower?: boolean | undefined;
                isGround?: boolean | undefined;
            }[];
            minVoltageV?: number | undefined;
            maxVoltageV?: number | undefined;
            peakCurrentA?: number | undefined;
            maxContinuousCurrentA?: number | undefined;
        }, {
            nominalVoltageV: number;
            minVoltageV?: number | undefined;
            maxVoltageV?: number | undefined;
            peakCurrentA?: number | undefined;
            maxContinuousCurrentA?: number | undefined;
            connectors?: {
                connectorId: string;
                label: string;
                connectorType: string;
                pinCount: number;
                pitchMm?: number | undefined;
                positionM?: [number, number, number] | undefined;
            }[] | undefined;
            pins?: {
                pinId: string;
                pinName: string;
                pinNumber: number;
                pinType: "power" | "ground" | "signal" | "motor";
                role: "ground" | "power-input" | "power-output" | "signal-input" | "signal-output" | "signal-bidirectional" | "motor-output";
                direction: "input" | "output" | "bidirectional";
                signalTypes: ("digital" | "pwm" | "analog" | "i2c" | "uart" | "spi" | "can" | "usb" | "motor-drive")[];
                connectorId?: string | undefined;
                supportedVoltage?: {
                    nominalV?: number | undefined;
                    minV?: number | undefined;
                    maxV?: number | undefined;
                    logicLevelV?: number | undefined;
                } | undefined;
                currentLimits?: {
                    nominalA?: number | undefined;
                    maxContinuousA?: number | undefined;
                    peakOrStallA?: number | undefined;
                } | undefined;
                digitalCapable?: boolean | undefined;
                pwmCapable?: boolean | undefined;
                analogCapable?: boolean | undefined;
                isPower?: boolean | undefined;
                isGround?: boolean | undefined;
            }[] | undefined;
        }>>;
        controllerProfile: z.ZodOptional<z.ZodObject<{
            controllerType: z.ZodString;
            processor: z.ZodString;
            clockMHz: z.ZodNumber;
            operatingVoltage: z.ZodString;
            digitalPins: z.ZodNumber;
            pwmChannels: z.ZodNumber;
            analogInputs: z.ZodNumber;
            boardVariant: z.ZodString;
            workshopElectrical: z.ZodObject<{
                nominalVoltageV: z.ZodNumber;
                minVoltageV: z.ZodOptional<z.ZodNumber>;
                maxVoltageV: z.ZodOptional<z.ZodNumber>;
                continuousCurrentA: z.ZodOptional<z.ZodNumber>;
                peakCurrentA: z.ZodOptional<z.ZodNumber>;
            }, "strip", z.ZodTypeAny, {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            }, {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            }>;
        }, "strip", z.ZodTypeAny, {
            controllerType: string;
            processor: string;
            clockMHz: number;
            operatingVoltage: string;
            digitalPins: number;
            pwmChannels: number;
            analogInputs: number;
            boardVariant: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
        }, {
            controllerType: string;
            processor: string;
            clockMHz: number;
            operatingVoltage: string;
            digitalPins: number;
            pwmChannels: number;
            analogInputs: number;
            boardVariant: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
        }>>;
        sensorProfile: z.ZodOptional<z.ZodObject<{
            sensorType: z.ZodString;
            interfaceProtocol: z.ZodString;
            operatingVoltage: z.ZodString;
            rangeOrSpec: z.ZodString;
            workshopElectrical: z.ZodObject<{
                nominalVoltageV: z.ZodNumber;
                minVoltageV: z.ZodOptional<z.ZodNumber>;
                maxVoltageV: z.ZodOptional<z.ZodNumber>;
                continuousCurrentA: z.ZodOptional<z.ZodNumber>;
                peakCurrentA: z.ZodOptional<z.ZodNumber>;
            }, "strip", z.ZodTypeAny, {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            }, {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            }>;
            simulationKind: z.ZodString;
            minRangeMeters: z.ZodOptional<z.ZodNumber>;
            maxRangeMeters: z.ZodOptional<z.ZodNumber>;
            thresholdMeters: z.ZodOptional<z.ZodNumber>;
            ticksPerRevolution: z.ZodOptional<z.ZodNumber>;
        }, "strip", z.ZodTypeAny, {
            operatingVoltage: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            sensorType: string;
            interfaceProtocol: string;
            rangeOrSpec: string;
            simulationKind: string;
            minRangeMeters?: number | undefined;
            maxRangeMeters?: number | undefined;
            thresholdMeters?: number | undefined;
            ticksPerRevolution?: number | undefined;
        }, {
            operatingVoltage: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            sensorType: string;
            interfaceProtocol: string;
            rangeOrSpec: string;
            simulationKind: string;
            minRangeMeters?: number | undefined;
            maxRangeMeters?: number | undefined;
            thresholdMeters?: number | undefined;
            ticksPerRevolution?: number | undefined;
        }>>;
        motorProfile: z.ZodOptional<z.ZodObject<{
            rpm: z.ZodNumber;
            stallTorqueNm: z.ZodNumber;
            noLoadCurrentA: z.ZodNumber;
            stallCurrentA: z.ZodNumber;
            operatingVoltage: z.ZodString;
            mountingFootprint: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
            workshopElectrical: z.ZodObject<{
                nominalVoltageV: z.ZodNumber;
                minVoltageV: z.ZodOptional<z.ZodNumber>;
                maxVoltageV: z.ZodOptional<z.ZodNumber>;
                continuousCurrentA: z.ZodOptional<z.ZodNumber>;
                peakCurrentA: z.ZodOptional<z.ZodNumber>;
            }, "strip", z.ZodTypeAny, {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            }, {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            }>;
            isDrivetrainMotor: z.ZodBoolean;
            shaftProfile: z.ZodOptional<z.ZodString>;
            shaftDiameterM: z.ZodOptional<z.ZodNumber>;
        }, "strip", z.ZodTypeAny, {
            isDrivetrainMotor: boolean;
            operatingVoltage: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            rpm: number;
            stallTorqueNm: number;
            noLoadCurrentA: number;
            stallCurrentA: number;
            mountingFootprint: [number, number];
            shaftProfile?: string | undefined;
            shaftDiameterM?: number | undefined;
        }, {
            isDrivetrainMotor: boolean;
            operatingVoltage: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            rpm: number;
            stallTorqueNm: number;
            noLoadCurrentA: number;
            stallCurrentA: number;
            mountingFootprint: [number, number];
            shaftProfile?: string | undefined;
            shaftDiameterM?: number | undefined;
        }>>;
        wheelProfile: z.ZodOptional<z.ZodObject<{
            diameter: z.ZodNumber;
            width: z.ZodNumber;
            wheelCategory: z.ZodString;
            compatibleMotorIds: z.ZodArray<z.ZodString, "many">;
            hubProfile: z.ZodOptional<z.ZodString>;
            boreDiameterM: z.ZodOptional<z.ZodNumber>;
        }, "strip", z.ZodTypeAny, {
            width: number;
            diameter: number;
            wheelCategory: string;
            compatibleMotorIds: string[];
            hubProfile?: string | undefined;
            boreDiameterM?: number | undefined;
        }, {
            width: number;
            diameter: number;
            wheelCategory: string;
            compatibleMotorIds: string[];
            hubProfile?: string | undefined;
            boreDiameterM?: number | undefined;
        }>>;
        batteryProfile: z.ZodOptional<z.ZodObject<{
            chemistry: z.ZodString;
            voltage: z.ZodNumber;
            capacityMah: z.ZodNumber;
            cellCount: z.ZodNumber;
            maxDischargeC: z.ZodNumber;
            internalResistanceOhm: z.ZodNumber;
            workshopElectrical: z.ZodObject<{
                nominalVoltageV: z.ZodNumber;
                minVoltageV: z.ZodOptional<z.ZodNumber>;
                maxVoltageV: z.ZodOptional<z.ZodNumber>;
                continuousCurrentA: z.ZodOptional<z.ZodNumber>;
                peakCurrentA: z.ZodOptional<z.ZodNumber>;
            }, "strip", z.ZodTypeAny, {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            }, {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            }>;
            visualDesign: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            chemistry: string;
            voltage: number;
            capacityMah: number;
            cellCount: number;
            maxDischargeC: number;
            internalResistanceOhm: number;
            visualDesign: string;
        }, {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            chemistry: string;
            voltage: number;
            capacityMah: number;
            cellCount: number;
            maxDischargeC: number;
            internalResistanceOhm: number;
            visualDesign: string;
        }>>;
        motorDriverProfile: z.ZodOptional<z.ZodObject<{
            channelCount: z.ZodNumber;
            driverTopology: z.ZodString;
            continuousCurrentPerChannelA: z.ZodNumber;
            peakCurrentPerChannelA: z.ZodNumber;
            maxSupplyVoltageV: z.ZodNumber;
            workshopElectrical: z.ZodObject<{
                nominalVoltageV: z.ZodNumber;
                minVoltageV: z.ZodOptional<z.ZodNumber>;
                maxVoltageV: z.ZodOptional<z.ZodNumber>;
                continuousCurrentA: z.ZodOptional<z.ZodNumber>;
                peakCurrentA: z.ZodOptional<z.ZodNumber>;
            }, "strip", z.ZodTypeAny, {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            }, {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            }>;
        }, "strip", z.ZodTypeAny, {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            channelCount: number;
            driverTopology: string;
            continuousCurrentPerChannelA: number;
            peakCurrentPerChannelA: number;
            maxSupplyVoltageV: number;
        }, {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            channelCount: number;
            driverTopology: string;
            continuousCurrentPerChannelA: number;
            peakCurrentPerChannelA: number;
            maxSupplyVoltageV: number;
        }>>;
        communicationProfile: z.ZodOptional<z.ZodObject<{
            protocol: z.ZodString;
            dataRateKbps: z.ZodOptional<z.ZodNumber>;
            frequencyBand: z.ZodOptional<z.ZodString>;
            logicVoltageV: z.ZodNumber;
            workshopElectrical: z.ZodObject<{
                nominalVoltageV: z.ZodNumber;
                minVoltageV: z.ZodOptional<z.ZodNumber>;
                maxVoltageV: z.ZodOptional<z.ZodNumber>;
                continuousCurrentA: z.ZodOptional<z.ZodNumber>;
                peakCurrentA: z.ZodOptional<z.ZodNumber>;
            }, "strip", z.ZodTypeAny, {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            }, {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            }>;
        }, "strip", z.ZodTypeAny, {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            protocol: string;
            logicVoltageV: number;
            dataRateKbps?: number | undefined;
            frequencyBand?: string | undefined;
        }, {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            protocol: string;
            logicVoltageV: number;
            dataRateKbps?: number | undefined;
            frequencyBand?: string | undefined;
        }>>;
        structuralProfile: z.ZodOptional<z.ZodObject<{
            structuralCategory: z.ZodString;
            material: z.ZodString;
            visualShape: z.ZodString;
            minDimensions: z.ZodObject<{
                length: z.ZodNumber;
                width: z.ZodNumber;
                height: z.ZodNumber;
            }, "strip", z.ZodTypeAny, {
                length: number;
                width: number;
                height: number;
            }, {
                length: number;
                width: number;
                height: number;
            }>;
            maxDimensions: z.ZodObject<{
                length: z.ZodNumber;
                width: z.ZodNumber;
                height: z.ZodNumber;
            }, "strip", z.ZodTypeAny, {
                length: number;
                width: number;
                height: number;
            }, {
                length: number;
                width: number;
                height: number;
            }>;
        }, "strip", z.ZodTypeAny, {
            structuralCategory: string;
            material: string;
            visualShape: string;
            minDimensions: {
                length: number;
                width: number;
                height: number;
            };
            maxDimensions: {
                length: number;
                width: number;
                height: number;
            };
        }, {
            structuralCategory: string;
            material: string;
            visualShape: string;
            minDimensions: {
                length: number;
                width: number;
                height: number;
            };
            maxDimensions: {
                length: number;
                width: number;
                height: number;
            };
        }>>;
    }, "strip", z.ZodTypeAny, {
        dimensions: {
            length: number;
            width: number;
            height: number;
        };
        color: string;
        id: string;
        name: string;
        category: "controllers" | "sensors" | "motors" | "wheels" | "batteries" | "motor-drivers" | "communication-modules" | "structural-components";
        subcategory: string;
        description: string;
        massKg: number;
        geometry: {
            length: number;
            width: number;
            height: number;
            shape: "box";
        } | {
            length: number;
            shape: "cylinder";
            radius: number;
            axis: "x" | "y" | "z";
        };
        legacyIds?: string[] | undefined;
        datasheetUrl?: string | undefined;
        provenance?: {
            method: "datasheet" | "measured" | "estimated" | "user-authored";
            verified: boolean;
            source?: string | undefined;
            notes?: string | undefined;
        } | undefined;
        assumptions?: string[] | undefined;
        mountingHoles?: {
            label: string;
            positionM: [number, number];
            holeId: string;
            diameterM: number;
        }[] | undefined;
        controllerProfile?: {
            controllerType: string;
            processor: string;
            clockMHz: number;
            operatingVoltage: string;
            digitalPins: number;
            pwmChannels: number;
            analogInputs: number;
            boardVariant: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
        } | undefined;
        sensorProfile?: {
            operatingVoltage: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            sensorType: string;
            interfaceProtocol: string;
            rangeOrSpec: string;
            simulationKind: string;
            minRangeMeters?: number | undefined;
            maxRangeMeters?: number | undefined;
            thresholdMeters?: number | undefined;
            ticksPerRevolution?: number | undefined;
        } | undefined;
        motorProfile?: {
            isDrivetrainMotor: boolean;
            operatingVoltage: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            rpm: number;
            stallTorqueNm: number;
            noLoadCurrentA: number;
            stallCurrentA: number;
            mountingFootprint: [number, number];
            shaftProfile?: string | undefined;
            shaftDiameterM?: number | undefined;
        } | undefined;
        wheelProfile?: {
            width: number;
            diameter: number;
            wheelCategory: string;
            compatibleMotorIds: string[];
            hubProfile?: string | undefined;
            boreDiameterM?: number | undefined;
        } | undefined;
        batteryProfile?: {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            chemistry: string;
            voltage: number;
            capacityMah: number;
            cellCount: number;
            maxDischargeC: number;
            internalResistanceOhm: number;
            visualDesign: string;
        } | undefined;
        motorDriverProfile?: {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            channelCount: number;
            driverTopology: string;
            continuousCurrentPerChannelA: number;
            peakCurrentPerChannelA: number;
            maxSupplyVoltageV: number;
        } | undefined;
        communicationProfile?: {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            protocol: string;
            logicVoltageV: number;
            dataRateKbps?: number | undefined;
            frequencyBand?: string | undefined;
        } | undefined;
        structuralProfile?: {
            structuralCategory: string;
            material: string;
            visualShape: string;
            minDimensions: {
                length: number;
                width: number;
                height: number;
            };
            maxDimensions: {
                length: number;
                width: number;
                height: number;
            };
        } | undefined;
        electricalSummary?: {
            nominalVoltageV: number;
            connectors: {
                connectorId: string;
                label: string;
                connectorType: string;
                pinCount: number;
                pitchMm?: number | undefined;
                positionM?: [number, number, number] | undefined;
            }[];
            pins: {
                pinId: string;
                pinName: string;
                pinNumber: number;
                pinType: "power" | "ground" | "signal" | "motor";
                role: "ground" | "power-input" | "power-output" | "signal-input" | "signal-output" | "signal-bidirectional" | "motor-output";
                direction: "input" | "output" | "bidirectional";
                signalTypes: ("digital" | "pwm" | "analog" | "i2c" | "uart" | "spi" | "can" | "usb" | "motor-drive")[];
                connectorId?: string | undefined;
                supportedVoltage?: {
                    nominalV?: number | undefined;
                    minV?: number | undefined;
                    maxV?: number | undefined;
                    logicLevelV?: number | undefined;
                } | undefined;
                currentLimits?: {
                    nominalA?: number | undefined;
                    maxContinuousA?: number | undefined;
                    peakOrStallA?: number | undefined;
                } | undefined;
                digitalCapable?: boolean | undefined;
                pwmCapable?: boolean | undefined;
                analogCapable?: boolean | undefined;
                isPower?: boolean | undefined;
                isGround?: boolean | undefined;
            }[];
            minVoltageV?: number | undefined;
            maxVoltageV?: number | undefined;
            peakCurrentA?: number | undefined;
            maxContinuousCurrentA?: number | undefined;
        } | undefined;
    }, {
        dimensions: {
            length: number;
            width: number;
            height: number;
        };
        color: string;
        id: string;
        name: string;
        category: "controllers" | "sensors" | "motors" | "wheels" | "batteries" | "motor-drivers" | "communication-modules" | "structural-components";
        subcategory: string;
        description: string;
        massKg: number;
        geometry: {
            length: number;
            width: number;
            height: number;
            shape: "box";
        } | {
            length: number;
            shape: "cylinder";
            radius: number;
            axis: "x" | "y" | "z";
        };
        legacyIds?: string[] | undefined;
        datasheetUrl?: string | undefined;
        provenance?: {
            method: "datasheet" | "measured" | "estimated" | "user-authored";
            verified: boolean;
            source?: string | undefined;
            notes?: string | undefined;
        } | undefined;
        assumptions?: string[] | undefined;
        mountingHoles?: {
            label: string;
            positionM: [number, number];
            holeId: string;
            diameterM: number;
        }[] | undefined;
        controllerProfile?: {
            controllerType: string;
            processor: string;
            clockMHz: number;
            operatingVoltage: string;
            digitalPins: number;
            pwmChannels: number;
            analogInputs: number;
            boardVariant: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
        } | undefined;
        sensorProfile?: {
            operatingVoltage: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            sensorType: string;
            interfaceProtocol: string;
            rangeOrSpec: string;
            simulationKind: string;
            minRangeMeters?: number | undefined;
            maxRangeMeters?: number | undefined;
            thresholdMeters?: number | undefined;
            ticksPerRevolution?: number | undefined;
        } | undefined;
        motorProfile?: {
            isDrivetrainMotor: boolean;
            operatingVoltage: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            rpm: number;
            stallTorqueNm: number;
            noLoadCurrentA: number;
            stallCurrentA: number;
            mountingFootprint: [number, number];
            shaftProfile?: string | undefined;
            shaftDiameterM?: number | undefined;
        } | undefined;
        wheelProfile?: {
            width: number;
            diameter: number;
            wheelCategory: string;
            compatibleMotorIds: string[];
            hubProfile?: string | undefined;
            boreDiameterM?: number | undefined;
        } | undefined;
        batteryProfile?: {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            chemistry: string;
            voltage: number;
            capacityMah: number;
            cellCount: number;
            maxDischargeC: number;
            internalResistanceOhm: number;
            visualDesign: string;
        } | undefined;
        motorDriverProfile?: {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            channelCount: number;
            driverTopology: string;
            continuousCurrentPerChannelA: number;
            peakCurrentPerChannelA: number;
            maxSupplyVoltageV: number;
        } | undefined;
        communicationProfile?: {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            protocol: string;
            logicVoltageV: number;
            dataRateKbps?: number | undefined;
            frequencyBand?: string | undefined;
        } | undefined;
        structuralProfile?: {
            structuralCategory: string;
            material: string;
            visualShape: string;
            minDimensions: {
                length: number;
                width: number;
                height: number;
            };
            maxDimensions: {
                length: number;
                width: number;
                height: number;
            };
        } | undefined;
        electricalSummary?: {
            nominalVoltageV: number;
            minVoltageV?: number | undefined;
            maxVoltageV?: number | undefined;
            peakCurrentA?: number | undefined;
            maxContinuousCurrentA?: number | undefined;
            connectors?: {
                connectorId: string;
                label: string;
                connectorType: string;
                pinCount: number;
                pitchMm?: number | undefined;
                positionM?: [number, number, number] | undefined;
            }[] | undefined;
            pins?: {
                pinId: string;
                pinName: string;
                pinNumber: number;
                pinType: "power" | "ground" | "signal" | "motor";
                role: "ground" | "power-input" | "power-output" | "signal-input" | "signal-output" | "signal-bidirectional" | "motor-output";
                direction: "input" | "output" | "bidirectional";
                signalTypes: ("digital" | "pwm" | "analog" | "i2c" | "uart" | "spi" | "can" | "usb" | "motor-drive")[];
                connectorId?: string | undefined;
                supportedVoltage?: {
                    nominalV?: number | undefined;
                    minV?: number | undefined;
                    maxV?: number | undefined;
                    logicLevelV?: number | undefined;
                } | undefined;
                currentLimits?: {
                    nominalA?: number | undefined;
                    maxContinuousA?: number | undefined;
                    peakOrStallA?: number | undefined;
                } | undefined;
                digitalCapable?: boolean | undefined;
                pwmCapable?: boolean | undefined;
                analogCapable?: boolean | undefined;
                isPower?: boolean | undefined;
                isGround?: boolean | undefined;
            }[] | undefined;
        } | undefined;
    }>;
    logic: z.ZodDiscriminatedUnion<"kind", [z.ZodObject<{
        kind: z.ZodLiteral<"controller">;
    }, "strip", z.ZodTypeAny, {
        kind: "controller";
    }, {
        kind: "controller";
    }>, z.ZodObject<{
        kind: z.ZodLiteral<"sensor-distance">;
        sensorKind: z.ZodEnum<["ultrasonic", "tof-distance", "lidar"]>;
        minRangeMeters: z.ZodNumber;
        maxRangeMeters: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        kind: "sensor-distance";
        sensorKind: "ultrasonic" | "tof-distance" | "lidar";
        minRangeMeters: number;
        maxRangeMeters: number;
    }, {
        kind: "sensor-distance";
        sensorKind: "ultrasonic" | "tof-distance" | "lidar";
        minRangeMeters: number;
        maxRangeMeters: number;
    }>, z.ZodObject<{
        kind: z.ZodLiteral<"sensor-ir">;
        thresholdMeters: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        kind: "sensor-ir";
        thresholdMeters: number;
    }, {
        kind: "sensor-ir";
        thresholdMeters: number;
    }>, z.ZodObject<{
        kind: z.ZodLiteral<"sensor-line">;
    }, "strip", z.ZodTypeAny, {
        kind: "sensor-line";
    }, {
        kind: "sensor-line";
    }>, z.ZodObject<{
        kind: z.ZodLiteral<"sensor-imu">;
    }, "strip", z.ZodTypeAny, {
        kind: "sensor-imu";
    }, {
        kind: "sensor-imu";
    }>, z.ZodObject<{
        kind: z.ZodLiteral<"sensor-encoder">;
        ticksPerRevolution: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        kind: "sensor-encoder";
        ticksPerRevolution: number;
    }, {
        kind: "sensor-encoder";
        ticksPerRevolution: number;
    }>, z.ZodObject<{
        kind: z.ZodLiteral<"sensor-unsupported">;
        sensorKind: z.ZodString;
        unsupportedReason: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        kind: "sensor-unsupported";
        sensorKind: string;
        unsupportedReason: string;
    }, {
        kind: "sensor-unsupported";
        sensorKind: string;
        unsupportedReason: string;
    }>, z.ZodObject<{
        kind: z.ZodLiteral<"motor-dc">;
        isDrivetrainMotor: z.ZodBoolean;
    }, "strip", z.ZodTypeAny, {
        kind: "motor-dc";
        isDrivetrainMotor: boolean;
    }, {
        kind: "motor-dc";
        isDrivetrainMotor: boolean;
    }>, z.ZodObject<{
        kind: z.ZodLiteral<"battery">;
    }, "strip", z.ZodTypeAny, {
        kind: "battery";
    }, {
        kind: "battery";
    }>, z.ZodObject<{
        kind: z.ZodLiteral<"wheel">;
    }, "strip", z.ZodTypeAny, {
        kind: "wheel";
    }, {
        kind: "wheel";
    }>, z.ZodObject<{
        kind: z.ZodLiteral<"structural">;
    }, "strip", z.ZodTypeAny, {
        kind: "structural";
    }, {
        kind: "structural";
    }>, z.ZodObject<{
        kind: z.ZodLiteral<"electrical-module">;
    }, "strip", z.ZodTypeAny, {
        kind: "electrical-module";
    }, {
        kind: "electrical-module";
    }>]>;
    model: z.ZodOptional<z.ZodObject<{
        version: z.ZodOptional<z.ZodString>;
        primitives: z.ZodArray<z.ZodObject<{
            nodeId: z.ZodString;
            label: z.ZodString;
            shape: z.ZodEnum<["box", "cylinder", "rounded-box", "pin-header", "mounting-hole"]>;
            position: z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>;
            rotation: z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>;
            dimensions: z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber], null>;
            color: z.ZodString;
            metalness: z.ZodNumber;
            roughness: z.ZodNumber;
        }, "strip", z.ZodTypeAny, {
            shape: "box" | "cylinder" | "rounded-box" | "pin-header" | "mounting-hole";
            label: string;
            nodeId: string;
            position: [number, number, number];
            rotation: [number, number, number];
            dimensions: [number, number, number];
            color: string;
            metalness: number;
            roughness: number;
        }, {
            shape: "box" | "cylinder" | "rounded-box" | "pin-header" | "mounting-hole";
            label: string;
            nodeId: string;
            position: [number, number, number];
            rotation: [number, number, number];
            dimensions: [number, number, number];
            color: string;
            metalness: number;
            roughness: number;
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        primitives: {
            shape: "box" | "cylinder" | "rounded-box" | "pin-header" | "mounting-hole";
            label: string;
            nodeId: string;
            position: [number, number, number];
            rotation: [number, number, number];
            dimensions: [number, number, number];
            color: string;
            metalness: number;
            roughness: number;
        }[];
        version?: string | undefined;
    }, {
        primitives: {
            shape: "box" | "cylinder" | "rounded-box" | "pin-header" | "mounting-hole";
            label: string;
            nodeId: string;
            position: [number, number, number];
            rotation: [number, number, number];
            dimensions: [number, number, number];
            color: string;
            metalness: number;
            roughness: number;
        }[];
        version?: string | undefined;
    }>>;
}, "strip", z.ZodTypeAny, {
    logic: {
        kind: "controller";
    } | {
        kind: "sensor-distance";
        sensorKind: "ultrasonic" | "tof-distance" | "lidar";
        minRangeMeters: number;
        maxRangeMeters: number;
    } | {
        kind: "sensor-ir";
        thresholdMeters: number;
    } | {
        kind: "sensor-line";
    } | {
        kind: "sensor-imu";
    } | {
        kind: "sensor-encoder";
        ticksPerRevolution: number;
    } | {
        kind: "sensor-unsupported";
        sensorKind: string;
        unsupportedReason: string;
    } | {
        kind: "motor-dc";
        isDrivetrainMotor: boolean;
    } | {
        kind: "battery";
    } | {
        kind: "wheel";
    } | {
        kind: "structural";
    } | {
        kind: "electrical-module";
    };
    manifest: {
        id: string;
        version: string;
        name: string;
        category: "controllers" | "sensors" | "motors" | "wheels" | "batteries" | "motor-drivers" | "communication-modules" | "structural-components";
        subcategory: string;
        description: string;
        graphics: {
            modelKind: "procedural" | "stl" | "gltf";
            tags?: string[] | undefined;
            meshUnit?: "mm" | "cm" | "m" | "in" | undefined;
            meshTransform?: {
                position: [number, number, number];
                rotationDeg: [number, number, number];
                scale: [number, number, number];
            } | undefined;
            modelRef?: string | undefined;
            meshFile?: string | undefined;
            textureFiles?: string[] | undefined;
        };
        schemaVersion: string;
        packageType: "robot-wars-component";
        specsRef: string;
        logicRef: string;
        compatibility: {
            minRobotWarsContractVersion: string;
            simulationSupported: boolean;
            electricalSupported: boolean;
        };
        legacyIds?: string[] | undefined;
    };
    specs: {
        dimensions: {
            length: number;
            width: number;
            height: number;
        };
        color: string;
        id: string;
        name: string;
        category: "controllers" | "sensors" | "motors" | "wheels" | "batteries" | "motor-drivers" | "communication-modules" | "structural-components";
        subcategory: string;
        description: string;
        massKg: number;
        geometry: {
            length: number;
            width: number;
            height: number;
            shape: "box";
        } | {
            length: number;
            shape: "cylinder";
            radius: number;
            axis: "x" | "y" | "z";
        };
        legacyIds?: string[] | undefined;
        datasheetUrl?: string | undefined;
        provenance?: {
            method: "datasheet" | "measured" | "estimated" | "user-authored";
            verified: boolean;
            source?: string | undefined;
            notes?: string | undefined;
        } | undefined;
        assumptions?: string[] | undefined;
        mountingHoles?: {
            label: string;
            positionM: [number, number];
            holeId: string;
            diameterM: number;
        }[] | undefined;
        controllerProfile?: {
            controllerType: string;
            processor: string;
            clockMHz: number;
            operatingVoltage: string;
            digitalPins: number;
            pwmChannels: number;
            analogInputs: number;
            boardVariant: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
        } | undefined;
        sensorProfile?: {
            operatingVoltage: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            sensorType: string;
            interfaceProtocol: string;
            rangeOrSpec: string;
            simulationKind: string;
            minRangeMeters?: number | undefined;
            maxRangeMeters?: number | undefined;
            thresholdMeters?: number | undefined;
            ticksPerRevolution?: number | undefined;
        } | undefined;
        motorProfile?: {
            isDrivetrainMotor: boolean;
            operatingVoltage: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            rpm: number;
            stallTorqueNm: number;
            noLoadCurrentA: number;
            stallCurrentA: number;
            mountingFootprint: [number, number];
            shaftProfile?: string | undefined;
            shaftDiameterM?: number | undefined;
        } | undefined;
        wheelProfile?: {
            width: number;
            diameter: number;
            wheelCategory: string;
            compatibleMotorIds: string[];
            hubProfile?: string | undefined;
            boreDiameterM?: number | undefined;
        } | undefined;
        batteryProfile?: {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            chemistry: string;
            voltage: number;
            capacityMah: number;
            cellCount: number;
            maxDischargeC: number;
            internalResistanceOhm: number;
            visualDesign: string;
        } | undefined;
        motorDriverProfile?: {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            channelCount: number;
            driverTopology: string;
            continuousCurrentPerChannelA: number;
            peakCurrentPerChannelA: number;
            maxSupplyVoltageV: number;
        } | undefined;
        communicationProfile?: {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            protocol: string;
            logicVoltageV: number;
            dataRateKbps?: number | undefined;
            frequencyBand?: string | undefined;
        } | undefined;
        structuralProfile?: {
            structuralCategory: string;
            material: string;
            visualShape: string;
            minDimensions: {
                length: number;
                width: number;
                height: number;
            };
            maxDimensions: {
                length: number;
                width: number;
                height: number;
            };
        } | undefined;
        electricalSummary?: {
            nominalVoltageV: number;
            connectors: {
                connectorId: string;
                label: string;
                connectorType: string;
                pinCount: number;
                pitchMm?: number | undefined;
                positionM?: [number, number, number] | undefined;
            }[];
            pins: {
                pinId: string;
                pinName: string;
                pinNumber: number;
                pinType: "power" | "ground" | "signal" | "motor";
                role: "ground" | "power-input" | "power-output" | "signal-input" | "signal-output" | "signal-bidirectional" | "motor-output";
                direction: "input" | "output" | "bidirectional";
                signalTypes: ("digital" | "pwm" | "analog" | "i2c" | "uart" | "spi" | "can" | "usb" | "motor-drive")[];
                connectorId?: string | undefined;
                supportedVoltage?: {
                    nominalV?: number | undefined;
                    minV?: number | undefined;
                    maxV?: number | undefined;
                    logicLevelV?: number | undefined;
                } | undefined;
                currentLimits?: {
                    nominalA?: number | undefined;
                    maxContinuousA?: number | undefined;
                    peakOrStallA?: number | undefined;
                } | undefined;
                digitalCapable?: boolean | undefined;
                pwmCapable?: boolean | undefined;
                analogCapable?: boolean | undefined;
                isPower?: boolean | undefined;
                isGround?: boolean | undefined;
            }[];
            minVoltageV?: number | undefined;
            maxVoltageV?: number | undefined;
            peakCurrentA?: number | undefined;
            maxContinuousCurrentA?: number | undefined;
        } | undefined;
    };
    model?: {
        primitives: {
            shape: "box" | "cylinder" | "rounded-box" | "pin-header" | "mounting-hole";
            label: string;
            nodeId: string;
            position: [number, number, number];
            rotation: [number, number, number];
            dimensions: [number, number, number];
            color: string;
            metalness: number;
            roughness: number;
        }[];
        version?: string | undefined;
    } | undefined;
}, {
    logic: {
        kind: "controller";
    } | {
        kind: "sensor-distance";
        sensorKind: "ultrasonic" | "tof-distance" | "lidar";
        minRangeMeters: number;
        maxRangeMeters: number;
    } | {
        kind: "sensor-ir";
        thresholdMeters: number;
    } | {
        kind: "sensor-line";
    } | {
        kind: "sensor-imu";
    } | {
        kind: "sensor-encoder";
        ticksPerRevolution: number;
    } | {
        kind: "sensor-unsupported";
        sensorKind: string;
        unsupportedReason: string;
    } | {
        kind: "motor-dc";
        isDrivetrainMotor: boolean;
    } | {
        kind: "battery";
    } | {
        kind: "wheel";
    } | {
        kind: "structural";
    } | {
        kind: "electrical-module";
    };
    manifest: {
        id: string;
        version: string;
        name: string;
        category: "controllers" | "sensors" | "motors" | "wheels" | "batteries" | "motor-drivers" | "communication-modules" | "structural-components";
        subcategory: string;
        description: string;
        graphics: {
            modelKind: "procedural" | "stl" | "gltf";
            tags?: string[] | undefined;
            meshUnit?: "mm" | "cm" | "m" | "in" | undefined;
            meshTransform?: {
                position: [number, number, number];
                rotationDeg: [number, number, number];
                scale: [number, number, number];
            } | undefined;
            modelRef?: string | undefined;
            meshFile?: string | undefined;
            textureFiles?: string[] | undefined;
        };
        packageType: "robot-wars-component";
        compatibility: {
            minRobotWarsContractVersion: string;
            simulationSupported: boolean;
            electricalSupported: boolean;
        };
        legacyIds?: string[] | undefined;
        schemaVersion?: string | undefined;
        specsRef?: string | undefined;
        logicRef?: string | undefined;
    };
    specs: {
        dimensions: {
            length: number;
            width: number;
            height: number;
        };
        color: string;
        id: string;
        name: string;
        category: "controllers" | "sensors" | "motors" | "wheels" | "batteries" | "motor-drivers" | "communication-modules" | "structural-components";
        subcategory: string;
        description: string;
        massKg: number;
        geometry: {
            length: number;
            width: number;
            height: number;
            shape: "box";
        } | {
            length: number;
            shape: "cylinder";
            radius: number;
            axis: "x" | "y" | "z";
        };
        legacyIds?: string[] | undefined;
        datasheetUrl?: string | undefined;
        provenance?: {
            method: "datasheet" | "measured" | "estimated" | "user-authored";
            verified: boolean;
            source?: string | undefined;
            notes?: string | undefined;
        } | undefined;
        assumptions?: string[] | undefined;
        mountingHoles?: {
            label: string;
            positionM: [number, number];
            holeId: string;
            diameterM: number;
        }[] | undefined;
        controllerProfile?: {
            controllerType: string;
            processor: string;
            clockMHz: number;
            operatingVoltage: string;
            digitalPins: number;
            pwmChannels: number;
            analogInputs: number;
            boardVariant: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
        } | undefined;
        sensorProfile?: {
            operatingVoltage: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            sensorType: string;
            interfaceProtocol: string;
            rangeOrSpec: string;
            simulationKind: string;
            minRangeMeters?: number | undefined;
            maxRangeMeters?: number | undefined;
            thresholdMeters?: number | undefined;
            ticksPerRevolution?: number | undefined;
        } | undefined;
        motorProfile?: {
            isDrivetrainMotor: boolean;
            operatingVoltage: string;
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            rpm: number;
            stallTorqueNm: number;
            noLoadCurrentA: number;
            stallCurrentA: number;
            mountingFootprint: [number, number];
            shaftProfile?: string | undefined;
            shaftDiameterM?: number | undefined;
        } | undefined;
        wheelProfile?: {
            width: number;
            diameter: number;
            wheelCategory: string;
            compatibleMotorIds: string[];
            hubProfile?: string | undefined;
            boreDiameterM?: number | undefined;
        } | undefined;
        batteryProfile?: {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            chemistry: string;
            voltage: number;
            capacityMah: number;
            cellCount: number;
            maxDischargeC: number;
            internalResistanceOhm: number;
            visualDesign: string;
        } | undefined;
        motorDriverProfile?: {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            channelCount: number;
            driverTopology: string;
            continuousCurrentPerChannelA: number;
            peakCurrentPerChannelA: number;
            maxSupplyVoltageV: number;
        } | undefined;
        communicationProfile?: {
            workshopElectrical: {
                nominalVoltageV: number;
                minVoltageV?: number | undefined;
                maxVoltageV?: number | undefined;
                continuousCurrentA?: number | undefined;
                peakCurrentA?: number | undefined;
            };
            protocol: string;
            logicVoltageV: number;
            dataRateKbps?: number | undefined;
            frequencyBand?: string | undefined;
        } | undefined;
        structuralProfile?: {
            structuralCategory: string;
            material: string;
            visualShape: string;
            minDimensions: {
                length: number;
                width: number;
                height: number;
            };
            maxDimensions: {
                length: number;
                width: number;
                height: number;
            };
        } | undefined;
        electricalSummary?: {
            nominalVoltageV: number;
            minVoltageV?: number | undefined;
            maxVoltageV?: number | undefined;
            peakCurrentA?: number | undefined;
            maxContinuousCurrentA?: number | undefined;
            connectors?: {
                connectorId: string;
                label: string;
                connectorType: string;
                pinCount: number;
                pitchMm?: number | undefined;
                positionM?: [number, number, number] | undefined;
            }[] | undefined;
            pins?: {
                pinId: string;
                pinName: string;
                pinNumber: number;
                pinType: "power" | "ground" | "signal" | "motor";
                role: "ground" | "power-input" | "power-output" | "signal-input" | "signal-output" | "signal-bidirectional" | "motor-output";
                direction: "input" | "output" | "bidirectional";
                signalTypes: ("digital" | "pwm" | "analog" | "i2c" | "uart" | "spi" | "can" | "usb" | "motor-drive")[];
                connectorId?: string | undefined;
                supportedVoltage?: {
                    nominalV?: number | undefined;
                    minV?: number | undefined;
                    maxV?: number | undefined;
                    logicLevelV?: number | undefined;
                } | undefined;
                currentLimits?: {
                    nominalA?: number | undefined;
                    maxContinuousA?: number | undefined;
                    peakOrStallA?: number | undefined;
                } | undefined;
                digitalCapable?: boolean | undefined;
                pwmCapable?: boolean | undefined;
                analogCapable?: boolean | undefined;
                isPower?: boolean | undefined;
                isGround?: boolean | undefined;
            }[] | undefined;
        } | undefined;
    };
    model?: {
        primitives: {
            shape: "box" | "cylinder" | "rounded-box" | "pin-header" | "mounting-hole";
            label: string;
            nodeId: string;
            position: [number, number, number];
            rotation: [number, number, number];
            dimensions: [number, number, number];
            color: string;
            metalness: number;
            roughness: number;
        }[];
        version?: string | undefined;
    } | undefined;
}>;
export type RwcompBundle = z.infer<typeof RwcompBundleSchema>;
export declare function fromRwcompBundle(bundleInput: unknown): CanonicalComponentPayload;
export declare function normalizeIncomingComponentPayload(rawBody: unknown): CanonicalComponentPayload;
