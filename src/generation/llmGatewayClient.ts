import { sanitizeStyleAnchors, sanitizeUntrustedText } from "./sanitize";
import { templateDraftGenerator } from "./templateGenerator";
import {
  DraftGenerationRequest,
  DraftGeneratorPort,
  GeneratedDraftContent,
  validateGeneratedDraft,
} from "./types";

export interface LlmGatewayConfig {
  endpointUrl: string | null; // Must be a server-side proxy; NEVER pass provider API keys from browser
  timeoutMs?: number;
  maxPromptChars?: number;
}

/**
 * Server-proxied LLM draft generator implementing the same DraftGeneratorPort interface.
 * Guarantees:
 * - Zero API keys in frontend code (calls server proxy only when configured).
 * - Minimum data minimization (never sends optional user energy/mood check-in fields).
 * - Sanitizes untrusted post text before transport.
 * - Strict timeout + structured output validation.
 * - Automatic lossless fallback to TemplateDraftGenerator on any failure.
 */
export class ServerLlmGatewayGenerator implements DraftGeneratorPort {
  readonly mode = "llm" as const;
  readonly label = "Server AI Gateway (with Template fallback)";
  private readonly config: Required<LlmGatewayConfig>;

  constructor(config: LlmGatewayConfig) {
    this.config = {
      endpointUrl: config.endpointUrl,
      timeoutMs: config.timeoutMs ?? 8000,
      maxPromptChars: config.maxPromptChars ?? 2500,
    };
  }

  async generateDraft(request: DraftGenerationRequest): Promise<GeneratedDraftContent> {
    if (!this.config.endpointUrl) {
      const fallback = await templateDraftGenerator.generateDraft(request);
      return {
        ...fallback,
        usedFallback: true,
        fallbackNotice:
          "No server AI endpoint configured — generated locally in Template Mode.",
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      // Data-minimized payload: only verified structural brief + sanitized style anchors
      const minimalPayload = {
        title: sanitizeUntrustedText(request.title, 120),
        format: request.format,
        topic: sanitizeUntrustedText(request.topic, 80),
        goal: request.goal,
        timeBudgetMinutes: request.timeBudgetMinutes,
        language: request.language,
        tone: request.tone,
        outlineSteps: request.outlineSeed.map((s) => ({
          stepNumber: s.stepNumber,
          label: sanitizeUntrustedText(s.label, 80),
          purpose: sanitizeUntrustedText(s.purpose, 160),
          minutes: s.minutes,
        })),
        voiceAnchors: sanitizeStyleAnchors(request.voiceAnchors ?? [], 2),
      };

      const body = JSON.stringify(minimalPayload).slice(0, this.config.maxPromptChars);

      const response = await fetch(this.config.endpointUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Gateway returned HTTP ${response.status}`);
      }

      const json: unknown = await response.json();
      if (!validateGeneratedDraft(json)) {
        throw new Error("Gateway returned invalid structured draft schema.");
      }

      return {
        ...json,
        generatorMode: "llm",
        generatorLabel: "Server AI Model",
        usedFallback: false,
      };
    } catch {
      const fallback = await templateDraftGenerator.generateDraft(request);
      return {
        ...fallback,
        usedFallback: true,
        fallbackNotice:
          "AI gateway unavailable or returned invalid output — safely fell back to Template Mode.",
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createActiveDraftGenerator(): DraftGeneratorPort {
  const endpoint =
    typeof import.meta !== "undefined" && import.meta.env?.VITE_LLM_GATEWAY_URL
      ? String(import.meta.env.VITE_LLM_GATEWAY_URL)
      : null;

  if (endpoint) {
    return new ServerLlmGatewayGenerator({ endpointUrl: endpoint });
  }
  return templateDraftGenerator;
}
