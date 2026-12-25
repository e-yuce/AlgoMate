import {
  DraftTone,
  GoalType,
  OutlineStep,
  OutputLanguage,
  PostFormat,
  ProductionStep,
  TimeBudgetMinutes,
} from "@/domain/types";

export interface DraftGenerationRequest {
  title: string;
  format: PostFormat;
  topic: string;
  goal: GoalType;
  timeBudgetMinutes: TimeBudgetMinutes;
  language: OutputLanguage;
  tone: DraftTone;
  openingHookSeed: string;
  closingCtaSeed: string;
  outlineSeed: OutlineStep[];
  productionSeed: ProductionStep[];
  voiceAnchors?: string[];
  sanitizedTopicKeywords?: string[];
}

export interface GeneratedDraftContent {
  title: string;
  hook: string;
  outlineSteps: OutlineStep[];
  caption: string;
  cta: string;
  hashtags: string[];
  productionSteps: ProductionStep[];
  generatorMode: "template" | "llm";
  generatorLabel: string;
  usedFallback: boolean;
  fallbackNotice?: string;
}

export interface DraftGeneratorPort {
  readonly mode: "template" | "llm";
  readonly label: string;
  generateDraft(request: DraftGenerationRequest): Promise<GeneratedDraftContent>;
}

/**
 * Runtime validation ensuring structured output from any generator (template or future LLM)
 * meets required fields before reaching the UI.
 */
export function validateGeneratedDraft(candidate: unknown): candidate is GeneratedDraftContent {
  if (!candidate || typeof candidate !== "object") return false;
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.title !== "string" || obj.title.trim().length === 0) return false;
  if (typeof obj.hook !== "string" || obj.hook.trim().length === 0) return false;
  if (typeof obj.caption !== "string" || obj.caption.trim().length === 0) return false;
  if (typeof obj.cta !== "string" || obj.cta.trim().length === 0) return false;
  if (!Array.isArray(obj.outlineSteps) || obj.outlineSteps.length === 0) return false;
  if (!Array.isArray(obj.hashtags)) return false;
  if (!Array.isArray(obj.productionSteps) || obj.productionSteps.length === 0) return false;
  return true;
}
