import { DRONE_ENGINEERING_KNOWLEDGE } from "../../engineering-guide/engineeringGuideApi";
import type {
  EngineeringConversationIntent,
  EngineeringConversationRequest,
  EngineeringConversationResponse,
  EngineeringConversationResponseProvider,
} from "../types/engineeringActions.types";

export interface LlmAdapterConfig {
  readonly enabled: boolean;
  readonly endpointUrl: string;
  readonly model: string;
  /** Session-only API key (never hardcoded, persisted to disk, or logged). */
  readonly apiKey?: string;
  readonly timeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
}

const DEFAULT_TIMEOUT_MS = 12_000;

const VALID_INTENTS: ReadonlySet<EngineeringConversationIntent> = new Set([
  "why-occurred",
  "robot-impact",
  "alternatives",
  "manual-fix",
  "request-fix",
  "summary",
  "drone-readiness",
  "drone-power-safety",
  "drone-flight-time",
  "drone-flight-crash",
  "drone-what-if",
  "unsupported",
]);

/**
 * Builds a compact, strictly grounded system prompt using ONLY verified
 * numbers from the active `EngineeringConversationRequest` context.
 */
export function buildGroundedDroneSystemPrompt(
  request: EngineeringConversationRequest
): string {
  const { context, finding } = request;
  const dp = context.report?.droneProfile;
  const causalGroups = context.report?.causalGroups ?? [];

  const lines: string[] = [
    "You are an embedded robotics and multirotor engineering assistant.",
    "RULES:",
    "1. Use ONLY the verified measurements and facts provided below.",
    "2. Never invent specs, voltages, currents, weights, thrust curves, or flight times.",
    "3. Respond with strict JSON matching: { \"intent\": string, \"text\": string, \"recommendedActionId\"?: string }.",
  ];

  if (finding) {
    lines.push(
      `ACTIVE FINDING: [${finding.kind.toUpperCase()}] ${finding.code} — ${finding.title}. ${finding.explanation}`
    );
  }

  if (dp) {
    lines.push("VERIFIED MULTIROTOR PHYSICS:");
    lines.push(`- Wheelbase: ${dp.wheelbaseM.toFixed(3)} m`);
    lines.push(`- AUW: ${(dp.mass.totalAuwKg * 1000).toFixed(0)} g (parts ${(dp.mass.partMassKg * 1000).toFixed(0)} g + est harness ${(dp.mass.estimatedHarnessAllowanceKg * 1000).toFixed(0)} g)`);
    lines.push(`- TWR: ${dp.propulsion.thrustToWeightRatio.toFixed(2)}:1 (${dp.propulsion.flightClass})`);
    lines.push(`- Hover throttle: ${dp.propulsion.estimatedHoverThrottlePct.toFixed(1)}%`);
    if (dp.flightTime) {
      lines.push(`- Est hover flight time: ${dp.flightTime.minMinutes.toFixed(1)}–${dp.flightTime.maxMinutes.toFixed(1)} min (${dp.flightTime.usableEnergyWh.toFixed(2)} Wh usable)`);
    }
    lines.push(`- CoM-to-CoT offset: ${(dp.comCotOffset.horizontalM * 1000).toFixed(1)} mm (${dp.comCotOffset.pctOfWheelbase.toFixed(1)}% of wheelbase)`);
    lines.push(`- Motors load: ${dp.electrical.motorTotalContA.toFixed(0)} A cont / ${dp.electrical.motorTotalBurstA.toFixed(0)} A burst`);
    if (dp.electrical.batteryContDischargeA !== null) {
      lines.push(`- Battery cont/peak: ${dp.electrical.batteryContDischargeA.toFixed(0)} A / ${dp.electrical.batteryPeakDischargeA?.toFixed(0) ?? "?"} A`);
    }
    if (dp.electrical.pdbContA !== null) {
      lines.push(`- PDB cont/peak: ${dp.electrical.pdbContA} A / ${dp.electrical.pdbPeakA ?? "?"} A`);
    }
    lines.push(`- Prop parity: ${dp.parity.status} (${dp.parity.cwCount} CW / ${dp.parity.ccwCount} CCW)`);
    lines.push(`- BEC contention: ${dp.electrical.becContentionDetected ? "YES" : "NO"} (BEC leads cut: ${dp.electrical.becCutCount})`);
    if (dp.electrical.unwiredMotorPartIds.length > 0) {
      lines.push(`- Unwired motors (0 thrust): ${dp.electrical.unwiredMotorPartIds.join(", ")}`);
    }
    if (dp.electrical.reversedPhaseMotorPartIds.length > 0) {
      lines.push(`- Reversed-phase motors (ACB): ${dp.electrical.reversedPhaseMotorPartIds.join(", ")}`);
    }
  }

  if (causalGroups.length > 0) {
    lines.push("CAUSAL ROOT-CAUSE GROUPS:");
    for (const g of causalGroups) {
      lines.push(`- [${g.severity.toUpperCase()}] ${g.title}: ${g.rootCause}`);
    }
  }

  if (context.availableActions.length > 0) {
    lines.push("AVAILABLE PREVIEWABLE ACTIONS:");
    for (const act of context.availableActions) {
      lines.push(`- ${act.actionId}: ${act.title}`);
    }
  }

  lines.push("REFERENCE KNOWLEDGE:");
  for (const entry of DRONE_ENGINEERING_KNOWLEDGE.slice(0, 4)) {
    lines.push(`- ${entry.title}: ${entry.summary}`);
  }

  return lines.join("\n");
}

function parseLlmResponseJson(
  rawText: string,
  fallback: EngineeringConversationResponse,
  allowedActionIds: ReadonlySet<string>
): EngineeringConversationResponse | null {
  try {
    const parsed = JSON.parse(rawText) as {
      intent?: unknown;
      text?: unknown;
      recommendedActionId?: unknown;
      openFixPreviewActionId?: unknown;
    };
    if (typeof parsed !== "object" || parsed === null || typeof parsed.text !== "string") {
      return null;
    }
    const text = parsed.text.trim();
    if (!text) return null;
    const intent =
      typeof parsed.intent === "string" &&
      VALID_INTENTS.has(parsed.intent as EngineeringConversationIntent)
        ? (parsed.intent as EngineeringConversationIntent)
        : fallback.intent;
    const recId =
      typeof parsed.recommendedActionId === "string" &&
      allowedActionIds.has(parsed.recommendedActionId)
        ? parsed.recommendedActionId
        : fallback.recommendedActionId;
    const openId =
      typeof parsed.openFixPreviewActionId === "string" &&
      allowedActionIds.has(parsed.openFixPreviewActionId)
        ? parsed.openFixPreviewActionId
        : undefined;
    return {
      intent,
      text,
      sections: fallback.sections,
      ...(recId ? { recommendedActionId: recId } : {}),
      ...(openId ? { openFixPreviewActionId: openId } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Browser-safe opt-in LLM adapter that delegates to a user-configured JSON endpoint
 * and falls back cleanly to the deterministic provider on timeout, abort, network
 * error, or invalid JSON response. Never logs or hardcodes API keys.
 */
export function createLlmConversationAdapter(params: {
  readonly config: LlmAdapterConfig;
  readonly fallbackProvider: EngineeringConversationResponseProvider;
}): EngineeringConversationResponseProvider {
  const { config, fallbackProvider } = params;
  const fetchFn = config.fetchImpl ?? (typeof fetch !== "undefined" ? fetch : undefined);

  return {
    id: `llm:${config.model || "custom"}`,
    kind: "llm",
    respond(request) {
      return fallbackProvider.respond(request);
    },
    async respondAsync(request, externalSignal) {
      const fallback = fallbackProvider.respond(request);
      if (
        !config.enabled ||
        !config.endpointUrl.trim() ||
        !fetchFn ||
        externalSignal?.aborted
      ) {
        return fallback;
      }

      const controller = new AbortController();
      const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const onExternalAbort = () => controller.abort();
      externalSignal?.addEventListener("abort", onExternalAbort, { once: true });

      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (config.apiKey?.trim()) {
          headers.Authorization = `Bearer ${config.apiKey.trim()}`;
        }

        const systemPrompt = buildGroundedDroneSystemPrompt(request);
        const res = await fetchFn(config.endpointUrl.trim(), {
          method: "POST",
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            model: config.model,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: request.question },
            ],
            response_format: { type: "json_object" },
          }),
        });

        if (!res.ok) {
          return fallback;
        }
        const payload = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
          text?: string;
          intent?: string;
          recommendedActionId?: string;
        };
        const rawContent =
          typeof payload.choices?.[0]?.message?.content === "string"
            ? payload.choices[0].message.content
            : JSON.stringify(payload);
        const allowedActionIds = new Set(
          request.context.availableActions.map((a) => a.actionId)
        );
        return parseLlmResponseJson(rawContent, fallback, allowedActionIds) ?? fallback;
      } catch {
        return fallback;
      } finally {
        clearTimeout(timer);
        externalSignal?.removeEventListener("abort", onExternalAbort);
      }
    },
  };
}
