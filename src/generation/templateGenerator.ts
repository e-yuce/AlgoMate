import { DraftTone, GoalType, OutputLanguage, PostFormat } from "@/domain/types";
import { sanitizeStyleAnchors, sanitizeUntrustedText } from "./sanitize";
import {
  DraftGenerationRequest,
  DraftGeneratorPort,
  GeneratedDraftContent,
} from "./types";

function buildHashtags(topic: string, format: PostFormat, language: OutputLanguage): string[] {
  const cleanTopic = sanitizeUntrustedText(topic, 40)
    .toLocaleLowerCase(language === "tr" ? "tr-TR" : "en-US")
    .replace(/[^a-z0-9çğıöşü\s]/gi, "")
    .trim();

  const topicTag = cleanTopic
    ? `#${cleanTopic.split(/\s+/).slice(0, 2).join("")}`
    : language === "tr"
      ? "#içerikplanı"
      : "#contentplanning";

  if (language === "tr") {
    const base = [topicTag, "#içeriküretimi", "#instagramstratejisi"];
    if (format === "Carousel") base.push("#kaydetmelik", "#kontroldefteri");
    else if (format === "Reel") base.push("#reelsfikri", "#kısavideo");
    else base.push("#özetkart", "#pratikbilgi");
    return Array.from(new Set(base));
  }

  const base = [topicTag, "#creatorworkflow", "#contentplanning"];
  if (format === "Carousel") base.push("#instagramcarousel", "#saveworthy");
  else if (format === "Reel") base.push("#reelsstrategy", "#shortform");
  else base.push("#visualnotes", "#quickguide");
  return Array.from(new Set(base));
}

function buildToneHook(params: {
  baseHook: string;
  topic: string;
  tone: DraftTone;
  language: OutputLanguage;
  format: PostFormat;
}): string {
  const { baseHook, topic, tone, language, format } = params;

  if (language === "tr") {
    switch (tone) {
      case "friendly":
        return `Küçük ama hayat kurtaran bir not: ${baseHook}`;
      case "educational":
        return `${topic} için adım adım kontrol rehberi — ${baseHook}`;
      case "direct":
        return format === "Carousel"
          ? `Uzun anlatım yok, kaydır ve uygula: ${baseHook}`
          : `İlk 3 saniyede net özet: ${baseHook}`;
    }
  }

  switch (tone) {
    case "friendly":
      return `Quick note from my own routine: ${baseHook}`;
    case "educational":
      return `Step-by-step ${topic} breakdown — ${baseHook}`;
    case "direct":
      return format === "Carousel"
        ? `No fluff, just swipe and use: ${baseHook}`
        : `Straight to the point: ${baseHook}`;
  }
}

function buildToneCta(goal: GoalType, tone: DraftTone, language: OutputLanguage): string {
  if (language === "tr") {
    if (goal === "saves") {
      if (tone === "friendly") return "Bir sonraki oturumda elinin altında olsun diye şimdi kaydet.";
      if (tone === "educational") return "Tekrar döneceğin bir referans olarak bu gönderiyi kaydet.";
      return "Kaydet ve bir sonraki hazırlığında tek tek işaretle.";
    }
    if (goal === "comments") {
      if (tone === "friendly") return "Sende en çok hangi adım zorluyor? Yorumda konuşalım.";
      if (tone === "educational") return "Hangi maddede daha detaylı örnek istersin? Numarasını yoruma yaz.";
      return "Bugün uygulayacağın tek maddeyi yoruma yaz.";
    }
    if (tone === "friendly") return "Buna bugün ihtiyacı olan bir arkadaşına hemen gönder.";
    if (tone === "educational") return "Aynı süreçten geçen biriyle paylaşıp birlikte kontrol edin.";
    return "Aynı hedefe çalışan bir kişiye doğrudan gönder.";
  }

  if (goal === "saves") {
    if (tone === "friendly") return "Save this so it's right there before your next session.";
    if (tone === "educational") return "Bookmark this checklist as a reusable reference for next week.";
    return "Save this now and run through every item before you start.";
  }
  if (goal === "comments") {
    if (tone === "friendly") return "Which step trips you up the most? Let's compare notes in the comments.";
    if (tone === "educational") return "Comment the step number you want a deeper breakdown on next.";
    return "Drop the single item you're tackling today in the comments.";
  }
  if (tone === "friendly") return "Send this to a friend who could use a calmer routine today.";
  if (tone === "educational") return "Share this with someone working on the same workflow this week.";
  return "Forward this to one person who needs this checklist right now.";
}

function buildCaptionBody(params: {
  title: string;
  topic: string;
  format: PostFormat;
  tone: DraftTone;
  language: OutputLanguage;
  hook: string;
  cta: string;
  outlineLabels: string[];
  voiceAnchors: string[];
}): string {
  const { title, topic, format, tone, language, hook, cta, outlineLabels, voiceAnchors } = params;
  const compactOutline = outlineLabels.map((item, idx) => `${idx + 1}. ${item}`).join("\n");
  const anchorLine =
    voiceAnchors.length > 0
      ? language === "tr"
        ? `\n\n(Ses notu hatirlatmasi: ${voiceAnchors[0]})`
        : `\n\n(Voice anchor note: ${voiceAnchors[0]})`
      : "";

  if (language === "tr") {
    if (tone === "friendly") {
      return [
        hook,
        "",
        `"${title}" fikrini özellikle karmaşayı azaltıp 30 dakikada uygulanabilir tutmak için sadeleştirdim. ${topic} tarafında mükemmeliyetçilik yerine net bir akış çok daha iyi çalışıyor.`,
        "",
        format === "Carousel" ? "Slaytlarda neler var?" : "Akış özeti:",
        compactOutline,
        "",
        cta,
      ].join("\n") + anchorLine;
    }

    if (tone === "educational") {
      return [
        hook,
        "",
        `${topic} sürecinde tekrarlanabilir sonuç almanın yolu adımları görünür kılmaktır. Bu ${format.toLowerCase()} akışında her bölüm tek bir amaca odaklanır:`,
        "",
        compactOutline,
        "",
        cta,
      ].join("\n") + anchorLine;
    }

    // direct
    return [
      hook,
      "",
      `Başlık: ${title}`,
      `Format: ${format} · Odak: ${topic}`,
      "",
      compactOutline,
      "",
      cta,
    ].join("\n") + anchorLine;
  }

  // English
  if (tone === "friendly") {
    return [
      hook,
      "",
      `I put "${title}" together so it stays calm and doable in one sitting. With ${topic}, a simple repeatable checklist beats overthinking every time.`,
      "",
      format === "Carousel" ? "Inside the slides:" : "Quick walkthrough:",
      compactOutline,
      "",
      cta,
    ].join("\n") + anchorLine;
  }

  if (tone === "educational") {
    return [
      hook,
      "",
      `Consistent ${topic} results come from turning implicit habits into an explicit sequence. Each beat in this ${format.toLowerCase()} serves one job:`,
      "",
      compactOutline,
      "",
      cta,
    ].join("\n") + anchorLine;
  }

  // direct
  return [
    hook,
    "",
    `${title} (${format} · ${topic})`,
    "",
    compactOutline,
    "",
    cta,
  ].join("\n") + anchorLine;
}

/**
 * Deterministic offline template draft generator.
 * Always clearly labeled as Template Mode; zero external network calls or API keys required.
 */
export class TemplateDraftGenerator implements DraftGeneratorPort {
  readonly mode = "template" as const;
  readonly label = "Template Mode (Offline)";

  async generateDraft(request: DraftGenerationRequest): Promise<GeneratedDraftContent> {
    const safeTopic = sanitizeUntrustedText(request.topic, 80) || (request.language === "tr" ? "Genel" : "General");
    const safeTitle = sanitizeUntrustedText(request.title, 120);
    const safeAnchors = sanitizeStyleAnchors(request.voiceAnchors ?? [], 2);

    const hook = buildToneHook({
      baseHook: sanitizeUntrustedText(request.openingHookSeed, 240),
      topic: safeTopic,
      tone: request.tone,
      language: request.language,
      format: request.format,
    });

    const cta = buildToneCta(request.goal, request.tone, request.language);

    const outlineSteps = request.outlineSeed.map((step) => ({
      ...step,
      label: sanitizeUntrustedText(step.label, 80),
      purpose: sanitizeUntrustedText(step.purpose, 200),
    }));

    const caption = buildCaptionBody({
      title: safeTitle,
      topic: safeTopic,
      format: request.format,
      tone: request.tone,
      language: request.language,
      hook,
      cta,
      outlineLabels: outlineSteps.map((s) => `${s.label}: ${s.purpose}`),
      voiceAnchors: safeAnchors,
    });

    const hashtags = buildHashtags(safeTopic, request.format, request.language);

    return {
      title: safeTitle,
      hook,
      outlineSteps,
      caption,
      cta,
      hashtags,
      productionSteps: request.productionSeed.map((s) => ({ ...s })),
      generatorMode: "template",
      generatorLabel: this.label,
      usedFallback: false,
    };
  }
}

export const templateDraftGenerator = new TemplateDraftGenerator();
