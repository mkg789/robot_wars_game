import type {
  ComponentProjectDocument,
  ValidationIssue,
} from "../../contracts";

function missingProfileIssue(category: string, profileKey: string): ValidationIssue {
  return {
    code: "CATEGORY_PROFILE_MISSING",
    severity: "error",
    domain: "category-profile",
    section: "specifications",
    fieldPath: `specifications.${profileKey}`,
    message: `Category "${category}" requires its ${profileKey} specification block.`,
  };
}

export function runCategoryProfileValidationRules(
  doc: ComponentProjectDocument
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const { identity, specifications } = doc;

  switch (identity.category) {
    case "controllers": {
      const p = specifications.controllerProfile;
      if (!p) {
        issues.push(missingProfileIssue(identity.category, "controllerProfile"));
        break;
      }
      if (!p.controllerType.trim() || !p.processor.trim()) {
        issues.push({
          code: "CONTROLLER_MCU_METADATA_REQUIRED",
          severity: "error",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.controllerProfile.processor",
          message: "Controller type and processor architecture are required.",
        });
      }
      if (!(p.clockMHz > 0)) {
        issues.push({
          code: "CONTROLLER_CLOCK_INVALID",
          severity: "error",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.controllerProfile.clockMHz",
          message: "Controller clock frequency (MHz) must be greater than 0.",
        });
      }
      if (p.digitalPins < 0 || p.pwmChannels < 0 || p.analogInputs < 0) {
        issues.push({
          code: "CONTROLLER_PIN_COUNTS_NEGATIVE",
          severity: "error",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.controllerProfile.digitalPins",
          message: "Digital, PWM, and analog channel counts cannot be negative.",
        });
      }
      break;
    }

    case "sensors": {
      const p = specifications.sensorProfile;
      if (!p) {
        issues.push(missingProfileIssue(identity.category, "sensorProfile"));
        break;
      }
      if (
        p.minRangeMeters !== undefined &&
        p.maxRangeMeters !== undefined &&
        p.minRangeMeters >= p.maxRangeMeters
      ) {
        issues.push({
          code: "SENSOR_RANGE_INVALID",
          severity: "error",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.sensorProfile.maxRangeMeters",
          message: "Sensor minRangeMeters must be strictly less than maxRangeMeters.",
        });
      }
      if (p.ticksPerRevolution !== undefined && p.ticksPerRevolution <= 0) {
        issues.push({
          code: "SENSOR_ENCODER_TICKS_INVALID",
          severity: "error",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.sensorProfile.ticksPerRevolution",
          message: "Encoder ticksPerRevolution must be greater than 0.",
        });
      }
      break;
    }

    case "motors": {
      const p = specifications.motorProfile;
      if (!p) {
        issues.push(missingProfileIssue(identity.category, "motorProfile"));
        break;
      }
      if (!(p.rpm > 0) || p.stallTorqueNm < 0) {
        issues.push({
          code: "MOTOR_PERFORMANCE_INVALID",
          severity: "error",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.motorProfile.rpm",
          message: "Motor RPM must be > 0 and stall torque must be >= 0 Nm.",
        });
      }
      if (p.noLoadCurrentA < 0 || p.stallCurrentA < p.noLoadCurrentA) {
        issues.push({
          code: "MOTOR_CURRENT_CURVE_INVALID",
          severity: "error",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.motorProfile.stallCurrentA",
          message: "Motor stall current must be >= no-load current (>= 0 A).",
        });
      }
      break;
    }

    case "wheels": {
      const p = specifications.wheelProfile;
      if (!p) {
        issues.push(missingProfileIssue(identity.category, "wheelProfile"));
        break;
      }
      if (!(p.diameter > 0) || !(p.width > 0)) {
        issues.push({
          code: "WHEEL_DIMENSIONS_INVALID",
          severity: "error",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.wheelProfile.diameter",
          message: "Wheel diameter and width must be greater than 0 meters.",
        });
      }
      break;
    }

    case "batteries": {
      const p = specifications.batteryProfile;
      if (!p) {
        issues.push(missingProfileIssue(identity.category, "batteryProfile"));
        break;
      }
      if (!(p.voltage > 0) || !(p.capacityMah > 0) || p.cellCount <= 0) {
        issues.push({
          code: "BATTERY_PACK_RATINGS_INVALID",
          severity: "error",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.batteryProfile.voltage",
          message: "Battery voltage, capacity (mAh), and cell count must be > 0.",
        });
      }
      break;
    }

    case "motor-drivers": {
      const p = specifications.motorDriverProfile;
      if (!p) {
        issues.push(missingProfileIssue(identity.category, "motorDriverProfile"));
        break;
      }
      if (
        p.channelCount <= 0 ||
        !(p.continuousCurrentPerChannelA > 0) ||
        p.peakCurrentPerChannelA < p.continuousCurrentPerChannelA
      ) {
        issues.push({
          code: "DRIVER_CHANNEL_RATINGS_INVALID",
          severity: "error",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.motorDriverProfile",
          message:
            "Motor driver requires channelCount >= 1 and peak current >= continuous current > 0.",
        });
      }
      break;
    }

    case "communication-modules": {
      const p = specifications.communicationProfile;
      if (!p) {
        issues.push(
          missingProfileIssue(identity.category, "communicationProfile")
        );
        break;
      }
      if (!p.protocol.trim() || !(p.logicVoltageV > 0)) {
        issues.push({
          code: "COMM_PROTOCOL_INVALID",
          severity: "error",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.communicationProfile",
          message:
            "Communication module requires a protocol name and positive logic voltage.",
        });
      }
      break;
    }

    case "structural-components": {
      const p = specifications.structuralProfile;
      if (!p) {
        issues.push(missingProfileIssue(identity.category, "structuralProfile"));
        break;
      }
      if (!p.material.trim()) {
        issues.push({
          code: "STRUCTURAL_MATERIAL_REQUIRED",
          severity: "warning",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.structuralProfile.material",
          message: "Specify structural material (e.g. 6061 Aluminum, PLA, Carbon Fiber).",
        });
      }
      const d = specifications.dimensions;
      if (
        d.length < p.minDimensions.length ||
        d.length > p.maxDimensions.length ||
        d.width < p.minDimensions.width ||
        d.width > p.maxDimensions.width
      ) {
        issues.push({
          code: "STRUCTURAL_OUTSIDE_PARAMETRIC_RANGE",
          severity: "warning",
          domain: "category-profile",
          section: "specifications",
          fieldPath: "specifications.structuralProfile.minDimensions",
          message:
            "Default structural L/W dimensions fall outside declared minDimensions..maxDimensions bounds.",
        });
      }
      break;
    }
  }

  return issues;
}
