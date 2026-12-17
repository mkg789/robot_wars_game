/**
 * Centralized, reusable, type-safe unit conversion functions for Robot Wars.
 * Canonical physical units:
 * - Length: meters (m)
 * - Mass: kilograms (kg)
 * - Three.js world unit: 1 meter
 *
 * All functions are pure, preserve raw precision, and do not round internally.
 */

export type DisplayLengthUnit = "cm" | "mm" | "m";

export function metersToCm(meters: number): number {
  return meters * 100;
}

export function cmToMeters(cm: number): number {
  return cm / 100;
}

export function metersToMm(meters: number): number {
  return meters * 1000;
}

export function mmToMeters(mm: number): number {
  return mm / 1000;
}

export function lengthToMeters(value: number, unit: DisplayLengthUnit): number {
  switch (unit) {
    case "cm":
      return cmToMeters(value);
    case "mm":
      return mmToMeters(value);
    case "m":
      return value;
  }
}

export function metersToLength(meters: number, unit: DisplayLengthUnit): number {
  switch (unit) {
    case "cm":
      return metersToCm(meters);
    case "mm":
      return metersToMm(meters);
    case "m":
      return meters;
  }
}

export function roundLengthForDisplay(
  value: number,
  unit: DisplayLengthUnit
): number {
  if (!Number.isFinite(value)) return 0;
  const decimals = unit === "mm" ? 2 : unit === "cm" ? 3 : 4;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function kgToGrams(kg: number): number {
  return kg * 1000;
}

export function gramsToKg(grams: number): number {
  return grams / 1000;
}
