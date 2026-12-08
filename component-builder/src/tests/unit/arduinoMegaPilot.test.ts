import { describe, expect, it } from "vitest";
import { toComponentPackageBundle } from "../../contracts";
import { createArduinoMega2560Project } from "../../domain/pilots";
import { validateComponentDocument } from "../../domain/validation";

describe("Pilot Component: Arduino Mega 2560 Rev3", () => {
  it("passes validation with zero errors and zero warnings", () => {
    const mega = createArduinoMega2560Project({
      nowIso: "2026-12-06T12:00:00.000Z",
    });

    const report = validateComponentDocument(mega, "2026-12-06T12:00:00.000Z");
    expect(report.valid).toBe(true);
    expect(report.errorCount).toBe(0);
    expect(report.warningCount).toBe(0);
  });

  it("contains accurate Mega 2560 dimensions, M3 mounting holes, connectors, and 77 pins", () => {
    const mega = createArduinoMega2560Project();

    expect(mega.identity.id).toBe("arduino-mega-2560");
    expect(mega.identity.legacyIds).toContain("elec-arduino-mega-2560");
    expect(mega.specifications.dimensions.length).toBeCloseTo(0.10152, 5);
    expect(mega.specifications.dimensions.width).toBeCloseTo(0.0533, 4);
    expect(mega.specifications.massKg).toBeCloseTo(0.037, 3);
    expect(mega.specifications.mountingHoles).toHaveLength(6);
    expect(mega.specifications.connectors).toHaveLength(8);
    expect(mega.specifications.pins).toHaveLength(77);

    const profile = mega.specifications.controllerProfile!;
    expect(profile.processor).toBe("ATmega2560");
    expect(profile.clockMHz).toBe(16);
    expect(profile.digitalPins).toBe(54);
    expect(profile.pwmChannels).toBe(15);
    expect(profile.analogInputs).toBe(16);

    const sdaPin = mega.specifications.pins.find((p) => p.pinId === "gpio-d20");
    expect(sdaPin?.signalTypes).toContain("i2c");
    const pwmPin = mega.specifications.pins.find((p) => p.pinId === "gpio-d44");
    expect(pwmPin?.pwmCapable).toBe(true);

    const bundle = toComponentPackageBundle(mega);
    expect(bundle.manifest.id).toBe("arduino-mega-2560");
    expect(bundle.specs.mountingHoles).toHaveLength(6);
    expect(bundle.specs.electricalSummary?.pins).toHaveLength(77);
    expect(bundle.specs.electricalSummary?.connectors).toHaveLength(8);
  });
});
